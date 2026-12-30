import type { DeviceChange } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { createError, useRuntimeConfig } from "nuxt/server";

/** A shared computer may still hold somebody else's changes: they are never saved under this person's name. */
export function assertOwnChange(change: DeviceChange | undefined, userId: string): void {
  if (!change || change.made_by === userId) return;
  throw createError({
    status: 409,
    statusText: "CHANGE_OF_SOMEONE_ELSE",
    message: "Someone else made this change on this device. They have to sign in to send it.",
  });
}

/** A change the device had already sent was recorded the first time, so it is not recorded again. */
export function markRepeated(event: RequestEvent): void {
  event.context.auditSkip = true;
}

/**
 * The key that opens what one person keeps on their devices, so a signed-in person never has to type their
 * PIN. It is calculated, never stored: nobody gets it without a live session.
 */
export async function deviceKeys(tenantId: string, userId: string): Promise<{ key: string; previous_key: string | null }> {
  const { appSecret, previousAppSecret } = useRuntimeConfig();
  return {
    key: await deviceKey(appSecret, tenantId, userId),
    previous_key: previousAppSecret
      ? await deviceKey(previousAppSecret, tenantId, userId)
      : null,
  };
}

async function deviceKey(appSecret: string, tenantId: string, userId: string): Promise<string> {
  const encoder = new TextEncoder();
  const secret = await crypto.subtle.importKey(
    "raw",
    encoder.encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const key = await crypto.subtle.sign("HMAC", secret, encoder.encode(`athena-device-key:v1:${tenantId}:${userId}`));
  return btoa(String.fromCharCode(...new Uint8Array(key)));
}
