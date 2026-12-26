import type { LogoLinkQuery, TenantSummary } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { useRuntimeConfig } from "nuxt/server";

/** A link works in its own window and the next one, so for 6 to 12 hours. */
export const LOGO_LINK_WINDOW_MS = 6 * 60 * 60 * 1000;

const encoder = new TextEncoder();

function signingKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(`athena-logo-link:${useRuntimeConfig().appSecret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function message(tenantId: string, window: number) {
  return encoder.encode(`${tenantId}:${window}`);
}

function currentWindow(): number {
  return Math.floor(Date.now() / LOGO_LINK_WINDOW_MS);
}

/**
 * The address a page uses for the school's logo. The sign-in page needs the logo before anyone is
 * signed in, so the page itself carries a signature that is tied to the school and expires.
 */
export async function createLogoLink(tenant: TenantSummary): Promise<string | null> {
  if (!tenant.logo_ref) return null;

  const window = currentWindow();
  const signature = await crypto.subtle.sign("HMAC", await signingKey(), message(tenant.id, window));
  const query = new URLSearchParams({
    v: tenant.logo_ref.split("/").at(-1)!.slice(0, 8),
    w: String(window),
    s: Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join(""),
  });
  return `/api/branding/logo?${query}`;
}

/** Signed-in members of this school, or anyone holding an unexpired link made for this school. */
export async function canViewLogo(event: RequestEvent, tenant: TenantSummary, query: LogoLinkQuery): Promise<boolean> {
  const session = await getUserSession(event);
  if (session.user?.tenantId === tenant.id) return true;

  if (query.w === undefined || !query.s) return false;
  const age = currentWindow() - query.w;
  if (age !== 0 && age !== 1) return false;

  const signature = Uint8Array.from(query.s.match(/../g) ?? [], pair => Number.parseInt(pair, 16));
  return crypto.subtle.verify("HMAC", await signingKey(), signature, message(tenant.id, query.w));
}
