import { respondApplicationRequestSchema, trackedApplicationResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "Respond to an admission offer",
  },
});

/** Public: the family accepts or declines an offer, or withdraws. */
export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  await enforceRateLimit(event, "respond-application");
  const input = await readValidatedBody(event, respondApplicationRequestSchema.parse);

  return admissionsRequest(
    event,
    tenant.id,
    {
      method: "POST",
      path: "track/respond",
      body: { ...input, school_dates: await schoolDates(event, tenant.id) },
    },
    payload => trackedApplicationResponseSchema.parse(payload),
  );
});
