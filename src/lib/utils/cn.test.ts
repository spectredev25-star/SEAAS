import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("joins truthy class names and ignores empty values", () => {
    expect(cn("layout", false, undefined, "active", null)).toBe("layout active");
  });
});
