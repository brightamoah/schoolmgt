import { describe, expect, it } from "vitest";
import {
  chunkTexts,
  placeholdersOf,
  protectForDeepL,
  resolveDeepLEndpoint,
  restoreFromDeepL,
  toDeepLSourceLang,
  toDeepLTargetLang,
} from "../src/utils/deeplFormat";

describe("deepL endpoint", () => {
  it("uses the free endpoint for :fx keys", () => {
    expect(resolveDeepLEndpoint("abc:fx")).toBe("https://api-free.deepl.com");
    expect(resolveDeepLEndpoint("abc")).toBe("https://api.deepl.com");
  });

  it("honours an override without a trailing slash", () => {
    expect(resolveDeepLEndpoint("abc:fx", "https://proxy.example/")).toBe("https://proxy.example");
  });
});

describe("deepL language codes", () => {
  it("maps source and target locales", () => {
    expect(toDeepLSourceLang("en")).toBe("EN");
    expect(toDeepLSourceLang("en-GB")).toBe("EN");
    expect(toDeepLTargetLang("fr")).toBe("FR");
    expect(toDeepLTargetLang("es")).toBe("ES");
    expect(toDeepLTargetLang("en")).toBe("EN-GB");
    expect(toDeepLTargetLang("pt")).toBe("PT-PT");
    expect(toDeepLTargetLang("pt-br")).toBe("PT-BR");
  });
});

describe("deepL placeholder protection", () => {
  it("wraps placeholders and sync tokens in ignored tags and escapes markup", () => {
    expect(protectForDeepL("Hi {name} & <b> __ATHENA_PH_0__"))
      .toBe("Hi <x>{name}</x> &amp; &lt;b&gt; <x>__ATHENA_PH_0__</x>");
  });

  it("round-trips text", () => {
    const text = "Welcome to {tenant} — Terms & <Conditions>";
    expect(restoreFromDeepL(protectForDeepL(text))).toBe(text);
  });

  it("lists placeholders in a stable order", () => {
    expect(placeholdersOf("{b} then {a}")).toEqual(["{a}", "{b}"]);
    expect(placeholdersOf("{a} puis {b}")).toEqual(placeholdersOf("{b} then {a}"));
  });
});

describe("deepL batching", () => {
  it("splits by text count and character budget", () => {
    expect(chunkTexts(["a", "b", "c"], 2, 100)).toEqual([
      ["a", "b"],
      ["c"],
    ]);
    expect(chunkTexts(["aaaa", "bbbb", "c"], 10, 6)).toEqual([
      ["aaaa"],
      ["bbbb", "c"],
    ]);
  });
});
