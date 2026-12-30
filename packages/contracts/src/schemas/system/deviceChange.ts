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
