const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type RetainedImportBatch = {
  id: string;
  institution_id: string;
  department_id: string;
  source_filename: string;
};

export function retentionCutoff(now: Date, retentionDays: number): string {
  if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
    throw new Error("Retention days must be an integer between 1 and 3650.");
  }
  if (!Number.isFinite(now.getTime())) throw new Error("A valid current date is required.");
  return new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
}

export function importStoragePath(batch: RetainedImportBatch): string {
  if (![batch.id, batch.institution_id, batch.department_id].every((value) => UUID.test(value))) {
    throw new Error("Import storage identifiers are invalid.");
  }
  if (
    !batch.source_filename ||
    batch.source_filename.length > 255 ||
    batch.source_filename === "." ||
    batch.source_filename === ".." ||
    /[\\/\u0000-\u001f]/.test(batch.source_filename)
  ) {
    throw new Error("Import filename is invalid.");
  }
  return batch.institution_id + "/" + batch.department_id + "/" + batch.id + "/" + batch.source_filename;
}

export function constantTimeEquals(actual: string, expected: string): boolean {
  const length = Math.max(actual.length, expected.length);
  let difference = actual.length ^ expected.length;
  for (let index = 0; index < length; index += 1) {
    difference |= (actual.charCodeAt(index) || 0) ^ (expected.charCodeAt(index) || 0);
  }
  return difference === 0;
}
