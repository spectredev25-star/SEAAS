import "server-only";

export function getCanonicalAppOrigin(requestOrigin = "http://localhost:3000"): string | null {
  const configured = process.env.APP_URL;
  if (!configured) {
    return process.env.NODE_ENV === "production" ? null : new URL(requestOrigin).origin;
  }

  try {
    const url = new URL(configured);
    if (url.username || url.password) return null;
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}
