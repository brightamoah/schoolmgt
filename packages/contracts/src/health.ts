import type { HealthResponse } from "./schemas/system/health";

export type { HealthResponse };

export function createHealthResponse(service: string, version = "0.1.0"): HealthResponse {
  return {
    status: "ok",
    service,
    version,
    timestamp: new Date().toISOString(),
  };
}
