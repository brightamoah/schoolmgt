import {
  formatMoney,
  okResponseSchema,
  prepareRemindersResponseSchema,
  remindFeesRequestSchema,
  remindFeesResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Send fee payment reminders",
  },
});

/** Emails whoever pays for the learners behind these invoices, once per learner, about the whole balance. */
export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, remindFeesRequestSchema.parse);
  const { tenantId, institution, context } = await requireBilling(event, "finance.manage", input.institution_id);

  const { data: { reminders, skipped } } = await billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "reminders/prepare",
      body: {
        ...input,
        ...context,
      },
    },
    payload => prepareRemindersResponseSchema.parse(payload),
  );
  const notices = reminders.flatMap(reminder => reminder.recipients.map(recipient => ({
    learnerId: reminder.learner_id,
    to: recipient.email,
    name: recipient.name,
    subject: `Fees for ${reminder.learner_name}`,
    heading: "Fee reminder",
    message: `${reminder.learner_name} has ${formatMoney(reminder.balance_minor, reminder.currency)} to pay at ${institution.name}. ${
      reminder.due_on < context.today
        ? `It was due on ${formatDay(reminder.due_on, "en")}.`
        : `It is due on ${formatDay(reminder.due_on, "en")}.`}\n\nIf you have already paid, please ignore this message.`,
    actionLabel: "See the fees",
    path: `/family?learner=${reminder.learner_id}`,
  })));
  const accepted = await sendNotices(event, institution.name, notices);
  const reached = new Set(notices.filter((_, index) => accepted[index]).map(notice => notice.learnerId));
  const told = reminders.filter(reminder => reached.has(reminder.learner_id));
  if (told.length > 0) {
    await billingRequest(
      event,
      tenantId,
      {
        method: "POST",
        path: "reminders",
        body: {
          institution_id: institution.id,
          actor_user_id: context.actor_user_id,
          sent: told.map(({ learner_id, balance_minor }) => ({ learner_id, balance_minor })),
        },
      },
      payload => okResponseSchema.parse(payload),
    );
  }

  const data = { sent: told.length, skipped, failed: reminders.length - told.length };
  setToast(event, data.failed > 0
    ? "failed"
    : data.sent === 0
      ? "nobody"
      : "sent", {
    params: data,
    kind: data.failed > 0 || data.sent === 0
      ? "warning"
      : "success",
  });
  return remindFeesResponseSchema.parse({ data });
});
