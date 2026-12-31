import { describe, expect, it } from "vitest";
import { parseImportFile } from "./parse-file";

describe("import file validation", () => {
  it("rejects unsupported extensions and excessive file sizes", async () => {
    const unsupported = new File(["data"], "students.xls", { type: "application/vnd.ms-excel" });
    await expect(parseImportFile(unsupported)).rejects.toThrow(/CSV and Excel/i);
    const large = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "students.csv", { type: "text/csv" });
    await expect(parseImportFile(large)).rejects.toThrow(/10 MiB/i);
  });

  it("rejects mismatched MIME types and invalid UTF-8 CSV files", async () => {
    const mismatch = new File(["a,b\n1,2"], "students.csv", { type: "application/pdf" });
    await expect(parseImportFile(mismatch)).rejects.toThrow(/MIME type/i);
    const invalidUtf8 = new File([new Uint8Array([0xff, 0xfe, 0xfd])], "students.csv", { type: "text/csv" });
    await expect(parseImportFile(invalidUtf8)).rejects.toThrow(/UTF-8/i);
  });

  it("parses UTF-8 CSV and computes a SHA-256 checksum", async () => {
    const file = new File(["Matric No,First Name\nSEAAS/27/001,Ada"], "students.csv", { type: "text/csv" });
    const parsed = await parseImportFile(file);
    expect(parsed.table.headers).toEqual(["Matric No", "First Name"]);
    expect(parsed.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(parsed.safeFilename).toBe("students.csv");
  });
});
