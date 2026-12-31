import { z } from "zod";
import { uuidV7Schema } from "../common";

/**
 * Sent with a change that was first saved on a device. It may arrive late and more than once: the
 * service stores `id` in the same transaction as the change, so it counts once.
 */
export const deviceChangeSchema = z.object({
  id: uuidV7Schema,
  /** Refused when somebody else is signed in by the time it is sent. */
  made_by: uuidV7Schema,
  made_at: z.iso.datetime({ offset: true }),
});
export type DeviceChange = z.infer<typeof deviceChangeSchema>;

/** For a request that also works without a device: saved directly, there is no `change`. */
export const optionalChangeField = {
  change: deviceChangeSchema.optional(),
};
/** The same between services, with who really sends it. */
export const actorChangeFields = { ...optionalChangeField, actor_user_id: uuidV7Schema };

const changeQueryFields = {
  change_id: uuidV7Schema.optional(),
  made_by: uuidV7Schema.optional(),
  made_at: z.iso.datetime({ offset: true }).optional(),
};
type ChangeQuery = { change_id?: string | undefined; made_by?: string | undefined; made_at?: string | undefined };

/** A change in the query string, for requests without a JSON body. */
function changeFromQuery({ change_id: id, made_by, made_at }: ChangeQuery): DeviceChange | undefined {
  return id && made_by && made_at
    ? { id, made_by, made_at }
    : undefined;
}
export const changeQuerySchema = z.object(changeQueryFields).transform(changeFromQuery);
export const changeWithActorQuerySchema = z
  .object({ ...changeQueryFields, tenant_id: uuidV7Schema, actor_user_id: uuidV7Schema })
  .transform(({ tenant_id, actor_user_id, ...query }) => ({
    tenant_id,
    actor_user_id,
    change: changeFromQuery(query),
  }));
export function changeToQuery(change: DeviceChange | undefined): Record<string, string> {
  return change
    ? { change_id: change.id, made_by: change.made_by, made_at: change.made_at }
    : {};
}

/** Opens what this person keeps on their devices while they are signed in. */
export const deviceKeyResponseSchema = z.object({
  data: z.object({
    user_id: uuidV7Schema,
    /** 32 bytes, base64. */
    key: z.string().length(44),
    /** The key from before the server's secret was changed, while both are set. */
    previous_key: z.string().length(44).nullable(),
  }),
});
export type DeviceKeyResponse = z.infer<typeof deviceKeyResponseSchema>;
