import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { parseXlsx } from "./xlsx";

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(files: Record<string, string | Uint8Array>): Uint8Array {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let localOffset = 0;
  for (const [name, source] of Object.entries(files)) {
    const filename = Buffer.from(name, "utf8");
    const content = typeof source === "string" ? Buffer.from(source, "utf8") : Buffer.from(source);
    const compressed = deflateRawSync(content);
    const crc = crc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(filename.length, 26);
    localParts.push(local, filename, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(filename.length, 28);
    central.writeUInt32LE(localOffset, 42);
    centralParts.push(central, filename);
    localOffset += local.length + filename.length + compressed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(localOffset, 16);
  return new Uint8Array(Buffer.concat([...localParts, centralDirectory, end]));
}

const contentTypes = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>';
const rootRelationships = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId0" Target="xl/workbook.xml"/></Relationships>';
const workbook = '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Students" sheetId="1" r:id="rId1"/></sheets></workbook>';
const workbookRelationships = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>';
const worksheet = '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Matric No</t></is></c><c r="B1" t="inlineStr"><is><t>First Name</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>SEAAS/27/001</t></is></c><c r="B2" t="inlineStr"><is><t>Ada</t></is></c></row></sheetData></worksheet>';

function workbookFiles(sheet = worksheet, extra: Record<string, string | Uint8Array> = {}) {
  return {
    "[Content_Types].xml": contentTypes,
    "_rels/.rels": rootRelationships,
    "xl/workbook.xml": workbook,
    "xl/_rels/workbook.xml.rels": workbookRelationships,
    "xl/worksheets/sheet1.xml": sheet,
    ...extra,
  };
}

describe("bounded XLSX parser", () => {
  it("rejects a non-ZIP file signature", () => {
    const invalid = new Uint8Array(22);
    invalid[0] = 1;
    expect(() => parseXlsx(invalid)).toThrow(/signature/i);
  });

  it("rejects truncated or malformed ZIP workbooks", () => {
    expect(() => parseXlsx(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toThrow(/ZIP|Excel/i);
  });

  it("rejects oversized input before decompression", () => {
    expect(() => parseXlsx(new Uint8Array(10 * 1024 * 1024 + 1))).toThrow(/10 MiB/i);
  });

  it("parses a valid minimal workbook", () => {
    const parsed = parseXlsx(makeZip(workbookFiles()));
    expect(parsed.headers).toEqual(["Matric No", "First Name"]);
    expect(parsed.rows).toEqual([["SEAAS/27/001", "Ada"]]);
    expect(parsed.delimiter).toBe("xlsx");
  });

  it("rejects formulas, macros, external relationships and ZIP expansion bombs", () => {
    const formula = worksheet.replace("<is><t>Ada</t></is>", "<f>1+1</f><v>2</v>");
    expect(() => parseXlsx(makeZip(workbookFiles(formula)))).toThrow(/formulas/i);
    expect(() => parseXlsx(makeZip(workbookFiles(worksheet, { "xl/vbaProject.bin": new Uint8Array([1]) })))).toThrow(/Macro-enabled/i);
    const externalRels = workbookRelationships.replace('Target="worksheets/sheet1.xml"', 'TargetMode="External" Target="https://example.invalid/sheet.xml"');
    expect(() => parseXlsx(makeZip({ ...workbookFiles(), "xl/_rels/workbook.xml.rels": externalRels }))).toThrow(/external/i);
    expect(() => parseXlsx(makeZip(workbookFiles(worksheet, { "xl/large.bin": "A".repeat(200_000) })))).toThrow(/expansion ratio/i);
  });
});
