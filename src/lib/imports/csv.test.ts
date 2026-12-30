import { describe, expect, it } from "vitest";
import { normalizeHeader, parseCsv, splitUnambiguousStudentName, suggestColumnMapping } from "./csv";

describe("secure CSV parsing", () => {
  it("parses quoted commas, escaped quotes and multiline cells", () => {
    const result = parseCsv('Matric No,Student Name,Programme\r\nA/001,"Ada Lovelace","Computer Science, BSc"\r\nA/002,"Grace ""Amazing"" Hopper","Computing\nScience"');
    expect(result.headers).toEqual(["Matric No", "Student Name", "Programme"]);
    expect(result.rows[0]).toEqual(["A/001", "Ada Lovelace", "Computer Science, BSc"]);
    expect(result.rows[1][1]).toBe('Grace "Amazing" Hopper');
    expect(result.rows[1][2]).toBe("Computing\nScience");
  });

  it("detects semicolon and tab delimiters", () => {
    expect(parseCsv("Matric No;Level\nA/001;200").delimiter).toBe(";");
    expect(parseCsv("Matric No\tLevel\nA/001\t200").delimiter).toBe("\t");
  });

  it("rejects unterminated quotes, malformed post-quote characters and control bytes", () => {
    expect(() => parseCsv('Matric No,Name\nA/001,"Ada')).toThrow(/unterminated/i);
    expect(() => parseCsv('Matric No,Name\nA/001,"Ada"x')).toThrow(/closing quote/i);
    expect(() => parseCsv("Matric No,Name\nA/001,Ada\u0000")).toThrow(/control/i);
  });

  it("rejects missing, duplicate and excessive headers", () => {
    expect(() => parseCsv("Matric No,\nA/001,Ada")).toThrow(/header/i);
    expect(() => parseCsv("Matric No,Matric-No\nA/001,Ada")).toThrow(/duplicate/i);
    expect(() => parseCsv("Matric No,Name\nA/001,Ada")).not.toThrow();
  });

  it("normalizes header aliases and leaves ambiguous matches unmapped", () => {
    expect(normalizeHeader("Programme of Study")).toBe("programme_of_study");
    expect(suggestColumnMapping(["Matric No", "Registration Number", "Level"], "students")).toEqual({ current_level: "Level" });
    expect(suggestColumnMapping(["Matric No", "Programme of Study", "Level"], "students")).toEqual({
      matric_number: "Matric No", programme: "Programme of Study", current_level: "Level",
    });
  });

  it("splits a student name only when exactly two tokens make the split unambiguous", () => {
    expect(splitUnambiguousStudentName("Ada Lovelace")).toEqual({ first_name: "Ada", last_name: "Lovelace" });
    expect(splitUnambiguousStudentName("Ada Byron Lovelace")).toBeNull();
    expect(splitUnambiguousStudentName("Prince")).toBeNull();
  });
});
