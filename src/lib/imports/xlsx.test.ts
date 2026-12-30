import { describe, expect, it } from "vitest";
import { parseXlsx } from "./xlsx";

const VALID_XLSX = "UEsDBBQAAAAIAENvnl29XP2Q8gAAABwCAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbK2RvU7DMBDHX8XyWsVOOyCEknQodASG8gCHc0ms+Es+t4Sx0kLAyqwMJ3s/8fvZFfbyRp2wkjau5qvRckZOuVb7fqavxz2xS3fNtXhPSCxbHVU8yGlcCclqQEtkPABXVY6Hy2kfIy9DKBG6FFuyvJGKu8SulSkuYM31T12cDSJPUz5+oyNaIiz3dk4s2oOIRitIGVdnlz7jVJcCCInFw8NOtAqG7i8SpiVnwGX3FN+h6hbZM8Q0yPY7JKTkW8+jq/ej+L3kitb+q7TCluvjjZHBIWI0NKAmKwRyxQWtFv9zV/MJJex/udFvvo/95DLdzcfUEsDBBQAAAAIAENvnl0cSfe+pAAAABYBAAALAAAAX3JlbHMvLnJlbHONz8EOwiAMBuBXIb07pgdjzNguxmRXMx8AWcfIBiWAOt9ejs548Nj0/7+mVbPYmT0wRENOwLYogaFT1BunBVy78+YATV1dcJYpJ+JofGS54qKAMSV/5DyqEa2MBXl0eTNQsDLlMWjupZqkRr4ryz0PnwasTdb2AkLbb4F1L4//2DQMRuGJ1N2iSz9OfCWyLIPGJGCZ+ZPCdCOaiowCryu+erB+A1BLAwQUAAAACABDb55dy+zJSK8AAAAMAQAADwAAAHhsL3dvcmtib29rLnhtbI2Pzw6CMAzGX2XpXYYejCGAF2PCWX2AyYosspW0Q318F5C7p/79fu1XHj9+UC9kcRQq2GY5KAwtWRceFdyu580BjnX5Jn7eiZ4qbQepoI9xLLSWtkdvJKMRQ5p0xN7EVPJDy8horPSI0Q96l+d77Y0LsBAK/odBXedaPFE7eQxxgTAOJqZfpXejQF3OF+QXVTAeK7jEySaBgJq7jU3GQHHhUsKN3YKuS70K9eqt/gJQSwMEFAAAAAgAQ2+eXfCmYoGmAAAAFwEAABoAAAB4bC9fcmVscy93b3JrYm9vay54bWwucmVsc43PSwrCMBAA0KuE2dtpXYhI025E6FbqAUI6TUqbD0n83d7gQiy4cDXM7w1Ttw+zsBuFODnLoSpKYGSlGyarOFz602YPbVOfaREpT0Q9+cjyio0cdEr+gBilJiNi4TzZ3BldMCLlNCj0Qs5CEW7Lcofh24C1ybqBQ+iGClj/9PSP7cZxknR08mrIph8n8O7CHDVRyqgIihKHTyniO1RFVgGbGlcfNi9QSwMEFAAAAAgAQ2+eXbxbNUvQAAAAigEAABgAAAB4bC93b3Jrc2hlZXRzL3NoZWV0MS54bWx1kMFuwjAMhl8lyn047YGhKQ3qNLiNS9kDRKlHI5qkcqyxxycgVG0SvcW//fmTo7e/YRQ/SNmn2MhqpaTA6FLv46mRX8f9y0Zujb4kOucBkUUZj7mRA/P0BpDdgMHmVZowls53omC5lHSCPBHa/g6FEWql1hCsj9Loe/Zh2RpN6SKoaEvqbo+2koIb6ePoI3ZMJffZaDaflsk7cUga2Gi4heAe0PsStPeUWRxswP8UFO3srmd3vbCm27VtB/UrKFU90y9xbW+feeHP/TB/rLkCUEsBAhQDFAAAAAgAQ2+eXb1c/ZDyAAAAHAIAABMAAAAAAAAAAAAAAIABAAAAAFtDb250ZW50X1R5cGVzXS54bWxQSwECFAMUAAAACABDb55dHEn3vqQAAAAWAQAACwAAAAAAAAAAAAAAgAEjAQAAX3JlbHMvLnJlbHNQSwECFAMUAAAACABDb55dy+zJSK8AAAAMAQAADwAAAAAAAAAAAAAAgAHwAQAAeGwvd29ya2Jvb2sueG1sUEsBAhQDFAAAAAgAQ2+eXfCmYoGmAAAAFwEAABoAAAAAAAAAAAAAAIABzAIAAHhsL19yZWxzL3dvcmtib29rLnhtbC5yZWxzUEsBAhQDFAAAAAgAQ2+eXbxbNUvQAAAAigEAABgAAAAAAAAAAAAAAIABqgMAAHhsL3dvcmtzaGVldHMvc2hlZXQxLnhtbFBLBQYAAAAABQAFAEUBAACwBAAAAAA=";

function bytes(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

describe("bounded XLSX parser", () => {
  it("rejects a non-ZIP file signature", () => {
    expect(() => parseXlsx(new Uint8Array([1, 2, 3, 4]))).toThrow(/signature/i);
  });

  it("rejects truncated or malformed ZIP workbooks", () => {
    expect(() => parseXlsx(bytes("UEsDBBQAAAAA"))).toThrow(/ZIP|Excel/i);
  });

  it("rejects oversized input before decompression", () => {
    expect(() => parseXlsx(new Uint8Array(10 * 1024 * 1024 + 1))).toThrow(/10 MiB/i);
  });

  it("parses a valid minimal workbook", () => {
    const parsed = parseXlsx(bytes(VALID_XLSX));
    expect(parsed.headers).toEqual(["Matric No", "First Name"]);
    expect(parsed.rows).toEqual([["SEAAS/27/001", "Ada"]]);
    expect(parsed.delimiter).toBe("xlsx");
  });
});
