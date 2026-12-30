import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("renders an accessible native button by default", () => {
    const markup = renderToStaticMarkup(<Button>Continue</Button>);
    expect(markup).toContain("<button");
    expect(markup).toContain("Continue");
  });
  it("renders internal navigation as a link", () => {
    const markup = renderToStaticMarkup(<Button href="/overview">Overview</Button>);
    expect(markup).toContain('href="/overview"');
    expect(markup).toContain("Overview");
  });
  it("protects external links from opener access", () => {
    const markup = renderToStaticMarkup(<Button href="https://example.com" external>External</Button>);
    expect(markup).toContain('rel="noopener noreferrer"');
    expect(markup).toContain('target="_blank"');
  });
});
