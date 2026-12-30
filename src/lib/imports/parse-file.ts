import "server-only";

import { createHash } from "node:crypto";
import { parseCsv, type CsvTable } from "./csv";
import { parseXlsx } from "./xlsx";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const CSV_MIME_TYPES = new Set(["", "text/csv", "application/csv", "application/vnd.ms-excel", "application/octet-stream"]);
const XLSX_MIME_TYPES = new Set(["", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/octet-stream"]);

export type ParsedImportFile = {
  table: CsvTable;
  sha256: string;
  safeFilename: string;
  contentType: string;
};

export async function parseImportFile(file: File): Promise<ParsedImportFile> {
  if (!(file instanceof File) || file.size < 1 || file.size > MAX_FILE_BYTES) {
    throw new Error("Import file must be between 1 byte and 10 MiB.");
  }
  const extension = file.name.toLowerCase().split(".").pop();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const safeFilename = file.name.replace(/[\u0000-\u001f\u007f/\\]/g, "_").slice(0, 255) || "import-file";
  if (extension === "csv") {
    if (!CSV_MIME_TYPES.has(file.type.toLowerCase())) throw new Error("CSV MIME type does not match the .csv extension.");
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new Error("CSV must use valid UTF-8 encoding.");
    }
    const table = parseCsv(text);
    return { table, sha256, safeFilename, contentType: "text/csv" };
  }
  if (extension === "xlsx") {
    if (!XLSX_MIME_TYPES.has(file.type.toLowerCase())) throw new Error("Excel MIME type does not match the .xlsx extension.");
    const table = parseXlsx(bytes);
    return {
      table, sha256, safeFilename,
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }
  throw new Error("Only CSV and Excel .xlsx files are accepted.");
}
