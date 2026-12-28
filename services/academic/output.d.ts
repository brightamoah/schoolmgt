/** The built service. A pattern, so `worker.ts` can be checked before the service is built. */
declare module "*/.output/server/index.mjs" {
  const app: {
    fetch: (request: Request, env: unknown, ctx: ExecutionContext) => Response | Promise<Response>;
  };
  export default app;
}
