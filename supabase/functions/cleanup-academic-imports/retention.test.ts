import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { constantTimeEquals, importStoragePath, retentionCutoff } from "./retention.ts";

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
  );
});

Deno.test("retention cutoff rejects unsafe policy values", () => {
  assertThrows(() => retentionCutoff(new Date(), 0));
  assertThrows(() => retentionCutoff(new Date(), 3651));
  assertThrows(() => retentionCutoff(new Date(), 1.5));
});

Deno.test("storage paths are derived from validated identifiers and filename", () => {
  assertEquals(
    importStoragePath(batch),
    "20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001/90000000-0000-4000-8000-000000000001/students-2027.csv",
  );
  assertThrows(() => importStoragePath({ ...batch, source_filename: "../private.csv" }));
  assertThrows(() => importStoragePath({ ...batch, institution_id: "not-a-uuid" }));
});

Deno.test("cron secret comparison accepts only exact values", () => {
  assertEquals(constantTimeEquals("secret-value", "secret-value"), true);
  assertEquals(constantTimeEquals("secret-value", "secret-valuF"), false);
  assertEquals(constantTimeEquals("short", "longer-secret"), false);
});
