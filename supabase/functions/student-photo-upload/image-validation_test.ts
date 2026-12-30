import { inspectImage, MAX_STUDENT_PHOTO_BYTES, validateImagePayload } from "./image-validation.ts";

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("accepts JPEG, PNG and WebP signatures", () => {
  const jpeg = validateImagePayload(new Uint8Array([0xff, 0xd8, 0xff, 0x00]), "image/jpeg");
  const png = validateImagePayload(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png");
  const webp = validateImagePayload(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]), "image/webp");
  assert(jpeg?.extension === "jpg", "JPEG signature was not recognised");
  assert(png?.extension === "png", "PNG signature was not recognised");
  assert(webp?.extension === "webp", "WebP signature was not recognised");
});

Deno.test("rejects spoofed MIME declarations and non-image payloads", () => {
  assert(validateImagePayload(new Uint8Array([0xff, 0xd8, 0xff]), "image/png") === null, "Mismatched MIME was accepted");
  assert(validateImagePayload(new TextEncoder().encode("not an image"), "image/jpeg") === null, "Text payload was accepted");
  assert(inspectImage(new Uint8Array([0x89, 0x50, 0x4e])) === null, "Truncated PNG signature was accepted");
});

Deno.test("enforces the 5 MiB byte limit, including the exact boundary", () => {
  const maximum = new Uint8Array(MAX_STUDENT_PHOTO_BYTES);
  maximum.set([0xff, 0xd8, 0xff]);
  assert(validateImagePayload(maximum, "image/jpeg")?.mime === "image/jpeg", "Exact 5 MiB boundary was rejected");
  const oversized = new Uint8Array(MAX_STUDENT_PHOTO_BYTES + 1);
  oversized.set([0xff, 0xd8, 0xff]);
  assert(validateImagePayload(oversized, "image/jpeg") === null, "Oversized payload was accepted");
  assert(validateImagePayload(new Uint8Array(), "image/jpeg") === null, "Empty payload was accepted");
});
