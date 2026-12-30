import { inflateRawSync } from "node:zlib";
import { normalizeHeader, type CsvTable } from "./csv";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_ENTRIES = 200;
const MAX_EXPANDED_BYTES = 25 * 1024 * 1024;
const MAX_ENTRY_BYTES = 16 * 1024 * 1024;
const MAX_ROWS = 25_000;
const MAX_COLUMNS = 100;
const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

type ZipEntry = {
  name: string;
  method: number;
  flags: number;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
};

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function findEndOfCentralDirectory(buffer: Buffer): number {
  const minimum = Math.max(0, buffer.length - 65_557);
  for (let offset = buffer.length - 22; offset >= minimum; offset -= 1) {
    if (buffer.readUInt32LE(offset) === EOCD) {
      const commentLength = buffer.readUInt16LE(offset + 20);
      if (offset + 22 + commentLength === buffer.length) return offset;
    }
  }
  throw new Error("Excel file is not a valid ZIP-based XLSX workbook.");
}

function readZipEntries(buffer: Buffer): Map<string, ZipEntry> {
  const end = findEndOfCentralDirectory(buffer);
  const disk = buffer.readUInt16LE(end + 4);
  const centralDisk = buffer.readUInt16LE(end + 6);
  const diskEntries = buffer.readUInt16LE(end + 8);
  const totalEntries = buffer.readUInt16LE(end + 10);
  const centralSize = buffer.readUInt32LE(end + 12);
  const centralOffset = buffer.readUInt32LE(end + 16);
  if (disk !== 0 || centralDisk !== 0 || diskEntries !== totalEntries || totalEntries < 1 || totalEntries > MAX_ENTRIES) {
    throw new Error("Excel workbook uses unsupported multi-disk or excessive ZIP entries.");
  }
  if (centralOffset + centralSize > end) throw new Error("Excel workbook has an invalid ZIP directory.");
  const entries = new Map<string, ZipEntry>();
  let cursor = centralOffset;
  let expandedTotal = 0;

  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > end || buffer.readUInt32LE(cursor) !== CENTRAL) throw new Error("Excel workbook has a malformed ZIP directory entry.");
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const crc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const startDisk = buffer.readUInt16LE(cursor + 34);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const next = cursor + 46 + nameLength + extraLength + commentLength;
    if (next > end) throw new Error("Excel workbook has a truncated ZIP entry.");
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    cursor = next;

    if (!name || name.includes("\\") || name.startsWith("/") || name.split("/").some((part) => part === ".." || part === ".")) {
      throw new Error("Excel workbook contains an unsafe ZIP path.");
    }
    if (startDisk !== 0 || compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error("ZIP64 and multi-disk Excel files are not supported.");
    }
    if ((flags & 0x0001) !== 0 || (flags & 0x0040) !== 0) throw new Error("Encrypted Excel workbooks are not supported.");
    if (method !== 0 && method !== 8) throw new Error("Excel workbook uses an unsupported ZIP compression method.");
    if (uncompressedSize > MAX_ENTRY_BYTES || compressedSize > buffer.length) throw new Error("Excel workbook contains an oversized ZIP entry.");
    if (compressedSize === 0 ? uncompressedSize > 0 : uncompressedSize / compressedSize > 100) {
      throw new Error("Excel workbook exceeds the safe ZIP expansion ratio.");
    }
    expandedTotal += uncompressedSize;
    if (expandedTotal > MAX_EXPANDED_BYTES) throw new Error("Excel workbook expands beyond the 25 MiB processing limit.");

    const lowerName = name.toLowerCase();
    if (
      lowerName.includes("vbaproject") || lowerName.includes("externallinks") ||
      lowerName.includes("/embeddings/") || lowerName.includes("connections.xml") ||
      lowerName.includes("querytables") || lowerName.includes("oleobjects") ||
      lowerName.includes("activex")
    ) {
      throw new Error("Macro-enabled, externally linked or embedded-content workbooks are not accepted.");
    }
    if (!name.endsWith("/") && entries.has(name)) throw new Error("Excel workbook contains duplicate ZIP paths.");
    if (!name.endsWith("/")) entries.set(name, { name, method, flags, crc, compressedSize, uncompressedSize, localOffset });
  }

  if (cursor !== centralOffset + centralSize) throw new Error("Excel workbook has inconsistent ZIP directory sizes.");
  return entries;
}

function extractEntry(buffer: Buffer, entry: ZipEntry): Buffer {
  const offset = entry.localOffset;
  if (offset + 30 > buffer.length || buffer.readUInt32LE(offset) !== LOCAL) {
    throw new Error("Excel workbook contains an invalid local ZIP header.");
  }
  const localFlags = buffer.readUInt16LE(offset + 6);
  const localMethod = buffer.readUInt16LE(offset + 8);
  const nameLength = buffer.readUInt16LE(offset + 26);
  const extraLength = buffer.readUInt16LE(offset + 28);
  const name = buffer.subarray(offset + 30, offset + 30 + nameLength).toString("utf8");
  if (name !== entry.name || localMethod !== entry.method || (localFlags & 0x0001) !== 0) {
    throw new Error("Excel workbook contains inconsistent ZIP entry headers.");
  }
  const dataOffset = offset + 30 + nameLength + extraLength;
  const dataEnd = dataOffset + entry.compressedSize;
  if (dataEnd > buffer.length) throw new Error("Excel workbook contains truncated compressed data.");
  const compressed = buffer.subarray(dataOffset, dataEnd);
  let result: Buffer;
  try {
    result = entry.method === 0
      ? Buffer.from(compressed)
      : inflateRawSync(compressed, { maxOutputLength: MAX_ENTRY_BYTES });
  } catch {
    throw new Error("Excel workbook contains invalid or oversized compressed data.");
  }
  if (result.length !== entry.uncompressedSize || crc32(result) !== entry.crc) {
    throw new Error("Excel workbook failed ZIP integrity checks.");
  }
  return result;
}

function readXml(buffer: Buffer, entries: Map<string, ZipEntry>, name: string): string {
  const entry = entries.get(name);
  if (!entry) throw new Error("Excel workbook is missing a required document.");
  let xml: string;
  try {
    xml = new TextDecoder("utf-8", { fatal: true }).decode(extractEntry(buffer, entry));
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Excel workbook")) throw error;
    throw new Error("Excel workbook contains invalid UTF-8 XML.");
  }
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xml)) {
    throw new Error("Excel workbook contains unsupported XML declarations.");
  }
  return xml;
}

function decodeXml(value: string): string {
  const decoded = value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_entity, code: string) => {
    const lower = code.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    const number = lower.startsWith("#x") ? Number.parseInt(lower.slice(2), 16) : Number.parseInt(lower.slice(1), 10);
    if (!Number.isInteger(number) || number < 1 || number > 0x10ffff || (number >= 0xd800 && number <= 0xdfff)) {
      throw new Error("Excel workbook contains an invalid XML character reference.");
    }
    return String.fromCodePoint(number);
  });
  if (/&[^;\s]+;/.test(decoded)) throw new Error("Excel workbook contains an unknown XML entity.");
  return decoded;
}

function attribute(attributes: string, name: string): string | null {
  const match = attributes.match(new RegExp("(?:^|\\s)" + name + '="([^"]*)"'));
  return match ? decodeXml(match[1]) : null;
}

function textNodes(xml: string): string {
  return [...xml.matchAll(/<(?:[A-Za-z_][\w.-]*:)?t\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?t>/gi)]
    .map((match) => decodeXml(match[1])).join("");
}

function columnIndex(reference: string): number {
  const letters = /^([A-Z]+)\d+$/i.exec(reference)?.[1]?.toUpperCase();
  if (!letters) throw new Error("Excel workbook contains an invalid cell reference.");
  let index = 0;
  for (const char of letters) index = index * 26 + char.charCodeAt(0) - 64;
  return index - 1;
}

function sharedStrings(xml: string): string[] {
  return [...xml.matchAll(/<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/gi)]
    .map((match) => textNodes(match[1].replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/gi, "")));
}

function parseWorksheet(xml: string, strings: string[]): string[][] {
  if (/<(?:[A-Za-z_][\w.-]*:)?f\b[^>]*>/i.test(xml)) {
    throw new Error("Excel formulas are not accepted in import workbooks.");
  }
  if (/<(?:[A-Za-z_][\w.-]*:)?hyperlink\b/i.test(xml)) {
    throw new Error("Excel hyperlinks are not accepted in import workbooks.");
  }
  const rows: string[][] = [];
  for (const rowMatch of xml.matchAll(/<(?:\w+:)?row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/gi)) {
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/gi)) {
      const reference = attribute(cellMatch[1], "r");
      if (!reference) throw new Error("Excel workbook contains a cell without a reference.");
      const index = columnIndex(reference);
      if (index >= MAX_COLUMNS) throw new Error("Excel workbook contains more than 100 columns.");
      const type = attribute(cellMatch[1], "t");
      const body = cellMatch[2] ?? "";
      const value = /<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/i.exec(body)?.[1] ?? "";
      let cell = decodeXml(value);
      if (type === "s") {
        const stringIndex = Number(cell);
        if (!Number.isInteger(stringIndex) || stringIndex < 0 || stringIndex >= strings.length) {
          throw new Error("Excel workbook contains an invalid shared-string reference.");
        }
        cell = strings[stringIndex];
      } else if (type === "inlineStr") {
        cell = textNodes(body);
      } else if (type === "b") {
        cell = cell === "1" ? "true" : "false";
      } else if (type === "e") {
        throw new Error("Excel workbook contains an error cell.");
      }
      cells[index] = cell;
    }
    if (cells.some((cell) => cell !== undefined && cell.trim() !== "")) {
      rows.push(Array.from({ length: cells.length }, (_, index) => cells[index] ?? ""));
      if (rows.length > MAX_ROWS + 1) throw new Error("Excel workbook contains more than 25,000 data rows.");
    }
  }
  return rows;
}

export function parseXlsx(input: Uint8Array): CsvTable {
  if (input.byteLength < 22 || input.byteLength > MAX_FILE_BYTES) {
    throw new Error("Excel workbook must be between 22 bytes and 10 MiB.");
  }
  const buffer = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (buffer.readUInt32LE(0) !== LOCAL) throw new Error("Excel file signature is invalid; upload a real .xlsx workbook.");
  const entries = readZipEntries(buffer);
  const workbook = readXml(buffer, entries, "xl/workbook.xml");
  const relationships = readXml(buffer, entries, "xl/_rels/workbook.xml.rels");
  const contentTypes = readXml(buffer, entries, "[Content_Types].xml");
  if (/macroEnabled|vbaProject/i.test(contentTypes) || /<externalReferences\b/i.test(workbook)) {
    throw new Error("Macro-enabled or externally linked workbooks are not accepted.");
  }

  for (const [name] of entries) {
    if (name.endsWith(".rels")) {
      const rels = readXml(buffer, entries, name);
      if (/TargetMode\s*=\s*["']External["']/i.test(rels) || /Target\s*=\s*["'][a-z][a-z0-9+.-]*:/i.test(rels)) {
        throw new Error("Excel workbook contains an external relationship.");
      }
    }
    if (name.startsWith("xl/worksheets/") && name.endsWith(".xml")) {
      const sheetXml = readXml(buffer, entries, name);
      if (/<(?:[A-Za-z_][\w.-]*:)?f\b[^>]*>/i.test(sheetXml)) {
        throw new Error("Excel formulas are not accepted in import workbooks.");
      }
    }
  }

  const relTargets = new Map<string, string>();
  for (const match of relationships.matchAll(/<(?:\w+:)?Relationship\b([^>]*)\/?\s*>/gi)) {
    const id = attribute(match[1], "Id");
    const target = attribute(match[1], "Target");
    const mode = attribute(match[1], "TargetMode");
    if (!id || !target || mode?.toLowerCase() === "external" || target.includes("..") || target.includes("\\")) {
      throw new Error("Excel workbook contains an invalid worksheet relationship.");
    }
    const normalized = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
    relTargets.set(id, normalized);
  }

  const sheetMatches = [...workbook.matchAll(/<(?:\w+:)?sheet\b([^>]*)\/?\s*>/gi)];
  const visibleSheet = sheetMatches.find((match) => !["hidden", "veryHidden"].includes((attribute(match[1], "state") ?? "").toLowerCase()));
  const relationshipId = visibleSheet ? attribute(visibleSheet[1], "r:id") : null;
  const sheetPath = relationshipId ? relTargets.get(relationshipId) : null;
  if (!sheetPath || !entries.has(sheetPath)) throw new Error("Excel workbook has no visible worksheet to import.");

  const strings = entries.has("xl/sharedStrings.xml")
    ? sharedStrings(readXml(buffer, entries, "xl/sharedStrings.xml"))
    : [];
  const rows = parseWorksheet(readXml(buffer, entries, sheetPath), strings);
  if (rows.length < 2) throw new Error("Excel workbook must contain a header and at least one data row.");
  const headers = rows[0].map((header) => header.trim());
  if (headers.some((header) => !header)) throw new Error("Every Excel column must have a header.");
  const normalized = headers.map(normalizeHeader);
  if (new Set(normalized).size !== normalized.length) throw new Error("Excel workbook contains duplicate column headers.");
  return { headers, rows: rows.slice(1), delimiter: "xlsx" };
}
