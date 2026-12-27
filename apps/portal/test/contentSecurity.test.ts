import { describe, expect, it } from "vitest";
import { addNonce, contentSecurityPolicy, createNonce } from "../server/utils/contentSecurity";

describe("content security policy", () => {
  it("allows scripts by nonce only, and eval in development only", () => {
    const live = contentSecurityPolicy("abc");
    expect(live).toContain("script-src 'self' 'nonce-abc'");
    expect(live).toContain("frame-ancestors 'none'");
    expect(live).not.toContain("unsafe-eval");
    expect(/script-src[^;]*unsafe-inline/.test(live)).toBe(false);
    expect(contentSecurityPolicy("abc", { dev: true })).toContain("'unsafe-eval'");
  });

  it("marks the page's own scripts, never what people typed", () => {
    const page = {
      head: ["<script src=\"/a.js\"></script>"],
      bodyPrepend: [],
      body: ["<script>bad()</script>"],
      bodyAppend: ["<script>1</script>"],
    };
    addNonce(page, "abc");
    expect(page.head[0]).toBe("<script nonce=\"abc\" src=\"/a.js\"></script>");
    expect(page.bodyAppend[0]).toBe("<script nonce=\"abc\">1</script>");
    expect(page.body[0]).toBe("<script>bad()</script>");
  });

  it("never repeats a nonce", () => {
    expect(createNonce()).not.toBe(createNonce());
  });
});
