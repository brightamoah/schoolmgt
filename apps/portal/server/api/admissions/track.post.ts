import { trackApplicationRequestSchema, trackedApplicationResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "Track an admission application",
  },
});

/** Public: an application seen through its private link. POST keeps the token out of URLs and logs. */
export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  await enforceRateLimit(event, "track-application");
  const input = await readValidatedBody(event, trackApplicationRequestSchema.parse);

  return admissionsRequest(
    event,
    tenant.id,
    {
      method: "POST",
      path: "track",
      body: { ...input, school_dates: await schoolDates(event, tenant.id) },
    },
    payload => trackedApplicationResponseSchema.parse(payload),
  );
});
