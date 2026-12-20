import type { H3Event } from "h3";
import { CLIENT_IP_HEADER, CLIENT_USER_AGENT_HEADER } from "@athena/platform";
import { getRequestHeader } from "h3";

/**
 * Client metadata forwarded by the portal. Safe to trust because /internal/** requests are
 * authenticated by the internal-auth middleware.
 */
export function getClientContext(event: H3Event) {
  return {
    ip: getRequestHeader(event, CLIENT_IP_HEADER)?.slice(0, 64),
    userAgent: getRequestHeader(event, CLIENT_USER_AGENT_HEADER)?.slice(0, 512),
  };
}
