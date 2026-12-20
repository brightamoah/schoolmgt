declare module "h3" {
  interface H3EventContext {
    cloudflare?: {
      env?: {
        HYPERDRIVE?: {
          connectionString?: string;
        };
      };
    };
  }
}

export {};
