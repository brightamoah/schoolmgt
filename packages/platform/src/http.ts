/** Headers applied to every JSON response by service middleware. */
export function securityHeaders(): Record<string, string> {
  return {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
    "cross-origin-resource-policy": "same-origin",
  };
}

export function serviceMetadata(name: string, version = "0.1.0") {
  return {
    service: name,
    version,
    architecture: "athena",
  };
}
