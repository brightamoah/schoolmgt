/**
 * A hidden page to lay a document out on, so the result is the same on a phone, in dark mode and at any
 * zoom. It uses the app's own styles with the rules for paper (`@media print`) switched on.
 */
export type Stage = {
  /** Places a copy of `source` on paper `width` pixels wide, and returns the copy once it is ready. */
  place: (source: HTMLElement, width: number, minHeight?: number) => Promise<HTMLElement>;
  close: () => void;
};

const DESKTOP_WIDTH = 1280;

function usePaperRules(rules: CSSRuleList) {
  for (const rule of rules) {
    if ("media" in rule) {
      const { media } = rule as CSSMediaRule;
      if (/\bprint\b/.test(media.mediaText)) media.mediaText = "all";
    }
    const nested = (rule as CSSGroupingRule).cssRules;
    if (nested?.length) usePaperRules(nested);
  }
}

export async function openStage(): Promise<Stage> {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-20000px;top:0;width:${DESKTOP_WIDTH}px;height:1000px;border:0;visibility:hidden`;
  document.body.append(frame);
  const page = frame.contentDocument!;
  // Without a doctype, the browser lays tables out the old way, with text of another size.
  page.open();
  page.write("<!doctype html><title>PDF</title>");
  page.close();
  const root = page.documentElement;
  root.lang = document.documentElement.lang;
  root.style.cssText = document.documentElement.style.cssText;
  root.className = [...document.documentElement.classList].filter(name => name !== "dark").concat("light").join(" ");

  const loading: Promise<unknown>[] = [];
  for (const node of document.querySelectorAll<HTMLElement>("link[rel=stylesheet], style")) {
    const copy = page.importNode(node, true);
    if (copy.tagName === "LINK") {
      loading.push(new Promise(resolve => ["load", "error"].forEach(type => copy.addEventListener(type, resolve))));
    }
    page.head.append(copy);
  }
  await Promise.all(loading);
  for (const sheet of page.styleSheets) usePaperRules(sheet.cssRules);
  const still = page.createElement("style");
  still.textContent = "*,*::before,*::after{animation:none!important;transition:none!important}body{margin:0}"
    // The fonts in the file have only the usual figures.
    + "*{font-variant-numeric:normal!important;font-feature-settings:normal!important}";
  page.head.append(still);

  return {
    async place(source, width, minHeight) {
      const paper = page.createElement("div");
      // The transform keeps documents that are `fixed` or `absolute` on paper inside this box.
      paper.style.cssText = `position:relative;transform:translate(0);width:${width}px;visibility:visible`;
      const parent = page.createElement("div");
      parent.className = source.parentElement?.className ?? "";
      const copy = page.importNode(source, true);
      if (minHeight) copy.style.minHeight = `${minHeight}px`;
      parent.append(copy);
      paper.append(parent);
      page.body.replaceChildren(paper);
      for (const image of copy.querySelectorAll("img")) image.loading = "eager";
      await Promise.all([
        ...[
          ...copy.querySelectorAll("img"),
        ].map(image => image.decode().catch(() => undefined)),
        ...["400", "500", "600", "700"].map(weight => page.fonts.load(`${weight} 16px Inter`).catch(() => undefined)),
      ]);
      await page.fonts.ready;
      return copy;
    },
    close: () => frame.remove(),
  };
}
