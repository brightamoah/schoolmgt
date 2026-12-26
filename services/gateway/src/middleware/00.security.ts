import { securityHeaders } from "@athena/platform";
import { defineMiddleware } from "nitro";

/** `headers` go on normal answers and `errHeaders` on errors, so both are set. */
export default defineMiddleware((event) => {
  for (const [name, value] of Object.entries(securityHeaders())) {
    event.res.headers.set(name, value);
    event.res.errHeaders.set(name, value);
  }
});
