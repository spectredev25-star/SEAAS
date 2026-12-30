export type ImageDescriptor = { mime: string; extension: "jpg" | "png" | "webp" };

export const MAX_STUDENT_PHOTO_BYTES = 5 * 1024 * 1024;

export function inspectImage(bytes: Uint8Array): ImageDescriptor | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg" };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return { mime: "image/png", extension: "png" };
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return { mime: "image/webp", extension: "webp" };
  }
  return null;
}

export function validateImagePayload(bytes: Uint8Array, declaredMime: string): ImageDescriptor | null {
  if (bytes.byteLength < 1 || bytes.byteLength > MAX_STUDENT_PHOTO_BYTES) return null;
  const image = inspectImage(bytes);
  if (!image || (declaredMime && declaredMime !== image.mime)) return null;
  return image;
}
