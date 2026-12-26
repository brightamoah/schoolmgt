import { defineMiddleware } from "nitro";
import { inUseBy, isForeignKeyViolation, recordInUse } from "../utils/errors";

/**
 * A delete the database refuses because other records point to it answers 409 and says which kind,
 * instead of a server error. Routes that check this themselves can list every kind.
 */
export default defineMiddleware(async (event, next) => {
  if (event.req.method !== "DELETE") return next();

  try {
    return await next();
  }
  catch (error) {
    if (!isForeignKeyViolation(error)) throw error;
    throw recordInUse([
      inUseBy(error),
    ]);
  }
});
