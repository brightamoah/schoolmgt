import process from "node:process";

/**
 * Loaded before the built portal: gives it what Cloudflare would. The services are the stand-ins, and nothing
 * is limited, because one browser signs in more often than a person would.
 */
const limiter = {
  limit: async () => ({ success: true }),
};
const service = {
  fetch: (url, init) => {
    const { pathname, search } = new URL(url);
    return fetch(`${process.env.OFFLINE_TEST_SERVICES}${pathname}${search}`, init);
  },
};
const value = {
  AUTH_RATE_LIMITER: limiter,
  BULK_RATE_LIMITER: limiter,
  DRAFT_RATE_LIMITER: limiter,
  ...Object.fromEntries([
    "TENANT",
    "IDENTITY",
    "ACADEMIC",
    "NOTIFICATION",
    "AUDIT",
  ].map(name => [name, service])),
};
// Every request object finds the bindings, as it would on Workers.
// eslint-disable-next-line no-extend-native
Object.defineProperty(Object.prototype, "cloudflareEnv", {
  value,
  writable: true,
  configurable: true,
  enumerable: false,
});
