import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getCanonicalAppOrigin } from "./origin";

const originalAppUrl = process.env.APP_URL;
afterEach(() => {
  vi.unstubAllEnvs();
  if (originalAppUrl === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = originalAppUrl;
});

describe("getCanonicalAppOrigin", () => {
  it("requires an explicit canonical origin in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.APP_URL;
    expect(getCanonicalAppOrigin("https://untrusted.example")).toBeNull();
  });

  it("uses the configured HTTPS origin in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.APP_URL = "https://seaas.example.test";
    expect(getCanonicalAppOrigin("https://attacker.example")).toBe("https://seaas.example.test");
  });

  it("rejects paths, query strings and fragments in APP_URL", () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const value of [
      "https://seaas.example.test/app",
      "https://seaas.example.test?next=/app",
      "https://seaas.example.test#fragment",
    ]) {
      process.env.APP_URL = value;
      expect(getCanonicalAppOrigin()).toBeNull();
    }
  });

  it("rejects credentials and insecure production origins", () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const value of [
      "https://user:password@seaas.example.test",
      "http://seaas.example.test",
      "https://localhost:3000",
    ]) {
      process.env.APP_URL = value;
      expect(getCanonicalAppOrigin()).toBeNull();
    }
  });

  it("uses the request origin only outside production when APP_URL is absent", () => {
    vi.stubEnv("NODE_ENV", "development");
    delete process.env.APP_URL;
    expect(getCanonicalAppOrigin("http://localhost:3000")).toBe("http://localhost:3000");
  });
});
