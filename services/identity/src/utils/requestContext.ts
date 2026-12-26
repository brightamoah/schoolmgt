import type { H3Event } from "nitro/h3";
import { CLIENT_IP_HEADER, CLIENT_USER_AGENT_HEADER } from "@athena/platform";

/**
 * Client metadata forwarded by the portal. Safe to trust because /internal/** requests are
 * authenticated by the internal-auth middleware.
 */
export function getClientContext(event: H3Event) {
  return {
    ip: event.req.headers.get(CLIENT_IP_HEADER)?.slice(0, 64),
    userAgent: event.req.headers.get(CLIENT_USER_AGENT_HEADER)?.slice(0, 512),
  };
}
