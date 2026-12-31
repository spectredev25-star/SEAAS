import type { Json } from "@/lib/supabase/database.types";

export type ImportErrorRow = {
  row_number: number;
  row_status: string;
  raw_data: Json;
  validation_errors: Json;
};

export function escapeCsvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function buildImportErrorCsv(headers: string[], rows: ImportErrorRow[]): string {
  const columns = ["Row Number", "Status", ...headers, "Validation Errors"];
  const lines = [columns.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    const data = row.raw_data && typeof row.raw_data === "object" && !Array.isArray(row.raw_data)
      ? row.raw_data as Record<string, Json | undefined> : {};
    const errors = Array.isArray(row.validation_errors)
      ? row.validation_errors.map((item) => String(item)).join(" | ")
      : String(row.validation_errors ?? "");
    lines.push([
      escapeCsvCell(row.row_number),
      escapeCsvCell(row.row_status),
      ...headers.map((header) => escapeCsvCell(data[header])),
      escapeCsvCell(errors),
    ].join(","));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
