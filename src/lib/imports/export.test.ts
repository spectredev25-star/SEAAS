import { describe, expect, it } from "vitest";
import { buildImportErrorCsv, escapeCsvCell } from "./export";

describe("import error CSV export", () => {
  it("quotes cells and escapes embedded quotes", () => {
    expect(escapeCsvCell('Ada "A"')).toBe('"Ada ""A"""');
  });

  it("neutralizes spreadsheet formula injection including leading control whitespace", () => {
    expect(escapeCsvCell("=HYPERLINK(1)")).toBe('"\'=HYPERLINK(1)"');
    expect(escapeCsvCell("\t+SUM(1,2)")).toBe('"\'\\t+SUM(1,2)"');
    expect(escapeCsvCell("@cmd")).toBe('"\'@cmd"');
    expect(escapeCsvCell("-1+2")).toBe('"\'-1+2"');
  });

  it("exports validation messages and source columns as UTF-8 CSV", () => {
    const csv = buildImportErrorCsv(["Matric No", "First Name"], [{
      row_number: 4,
      row_status: "invalid",
      raw_data: { "Matric No": "SEAAS/27/004", "First Name": "=1+1" },
      validation_errors: ["Unknown programme"],
    }]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Row Number","Status","Matric No","First Name","Validation Errors"');
    expect(csv).toContain('"\'=1+1"');
    expect(csv).toContain('"Unknown programme"');
  });
});
