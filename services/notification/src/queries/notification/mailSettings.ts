import type { DbClient, MailSenderOverrides } from "@athena/database";
import { mailSettings } from "@athena/database";
import { eq } from "drizzle-orm";

type UpsertMailSettingsInput = {
  id: string;
  tenantId: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  passwordCiphertext: string;
  passwordKeyVersion: number;
  fromName: string;
  fromEmail: string;
  replyTo: string | null;
};

export async function findMailSettingsByTenant(db: DbClient, tenantId: string) {
  const settings = await db.query.mailSettings.findFirst({
    where: { tenantId },
  });

  return settings ?? null;
}

/** One row per tenant; concurrent saves resolve on the unique tenant index. */
export async function upsertMailSettings(db: DbClient, input: UpsertMailSettingsInput) {
  const { id, tenantId, ...values } = input;

  const [saved] = await db
    .insert(mailSettings)
    .values({
      id,
      tenantId,
      provider: "smtp",
      status: "active",
      ...values,
    })
    .onConflictDoUpdate({
      target: mailSettings.tenantId,
      set: {
        ...values,
        status: "active",
        updatedAt: new Date(),
      },
    })
    .returning();

  return saved ?? null;
}

/** Null when the school has no mail server of its own. */
export async function updateMailSenders(db: DbClient, tenantId: string, senders: MailSenderOverrides) {
  const [saved] = await db
    .update(mailSettings)
    .set({ senders })
    .where(eq(mailSettings.tenantId, tenantId))
    .returning();
  return saved ?? null;
}
