import { constantTimeEquals, importStoragePath, retentionCutoff } from "./retention.ts";

function assertEquals<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) throw new Error(message + " Expected " + String(expected) + ", received " + String(actual) + ".");
}

function assertThrows(operation: () => unknown, message: string): void {
  let threw = false;
  try { operation(); } catch { threw = true; }
  if (!threw) throw new Error(message);
}

const batch = {
  id: "90000000-0000-4000-8000-000000000001",
  institution_id: "20000000-0000-4000-8000-000000000001",
  department_id: "30000000-0000-4000-8000-000000000001",
  source_filename: "students-2027.csv",
};

Deno.test("retention cutoff is exact and configurable", () => {
  assertEquals(
    retentionCutoff(new Date("2026-12-30T00:00:00.000Z"), 30),
    "2026-11-30T00:00:00.000Z",
    "Retention cutoff was calculated incorrectly.",
  );
});

Deno.test("retention cutoff rejects unsafe policy values", () => {
  assertThrows(() => retentionCutoff(new Date(), 0), "Zero-day retention was accepted.");
  assertThrows(() => retentionCutoff(new Date(), 3651), "Excessive retention was accepted.");
  assertThrows(() => retentionCutoff(new Date(), 1.5), "Fractional retention was accepted.");
});

Deno.test("storage paths are derived from validated identifiers and filename", () => {
  assertEquals(
    importStoragePath(batch),
    "20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001/90000000-0000-4000-8000-000000000001/students-2027.csv",
    "Storage path was not constructed as expected.",
  );
  assertThrows(() => importStoragePath({ ...batch, source_filename: "../private.csv" }), "Path traversal filename was accepted.");
  assertThrows(() => importStoragePath({ ...batch, institution_id: "not-a-uuid" }), "Invalid institution ID was accepted.");
});

Deno.test("cron secret comparison accepts only exact values", () => {
  assertEquals(constantTimeEquals("secret-value", "secret-value"), true, "Matching cron secret was rejected.");
  assertEquals(constantTimeEquals("secret-value", "secret-valuF"), false, "Mismatched cron secret was accepted.");
  assertEquals(constantTimeEquals("short", "longer-secret"), false, "Different-length cron secret was accepted.");
});
