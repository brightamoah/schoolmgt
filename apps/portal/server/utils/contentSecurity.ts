/** The parts of a rendered page that Nuxt writes itself. `body` holds what people typed, so it gets no nonce. */
type PageParts = Record<"head" | "bodyPrepend" | "bodyAppend", string[]>;

const TURNSTILE = "https://challenges.cloudflare.com";

export function createNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

/**
 * Which code and connections a page may use. A script needs our address or this page's nonce, so text that
 * slips into a page can never run. `'self'` stays beside the nonce because Cloudflare adds its own check from
 * `/cdn-cgi/`. Styles are inline in Nuxt UI (`style="…"`), which a nonce cannot cover.
 */
export function contentSecurityPolicy(nonce: string, { dev = false } = {}): string {
  return Object.entries({
    "default-src": "'self'",
    "script-src": `'self' 'nonce-${nonce}' ${TURNSTILE}${dev
      // Without it Zod's compiled schemas fill the development console with reports.
      ? " 'unsafe-eval'"
      : ""}`,
    "style-src": "'self' 'unsafe-inline'",
    "img-src": "'self' data: blob:",
    "font-src": "'self' data:",
    "connect-src": `'self' https://api.iconify.design${dev
      ? " ws: http://localhost:*"
      : ""}`,
    "worker-src": "'self' blob:",
    "frame-src": `'self' ${TURNSTILE}`,
    "object-src": "'none'",
    "base-uri": "'self'",
    "form-action": "'self'",
    "frame-ancestors": "'none'",
  }).map(([name, value]) => `${name} ${value}`).join("; ");
}

/** Marks the page's own scripts with the nonce. */
export function addNonce(page: PageParts, nonce: string): void {
  for (const part of ["head", "bodyPrepend", "bodyAppend"] as const) {
    page[part] = page[part].map(html => html.replace(/<script(?=[\s>])/g, `<script nonce="${nonce}"`));
  }
}
