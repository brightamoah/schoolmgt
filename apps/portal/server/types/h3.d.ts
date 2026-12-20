import type { TenantSummary } from "@athena/contracts";

declare module "h3" {
  interface H3EventContext {
    tenant?: TenantSummary;
  }
}

export {};
