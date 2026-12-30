import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StatusIndicator } from "./status-indicator";

describe("StatusIndicator", () => {
  it("renders the supplied status label", () => {
    const markup = renderToStaticMarkup(<StatusIndicator label="In development" tone="progress" />);
    expect(markup).toContain("In development");
    expect(markup).toContain("bg-orange-400");
  });
});
