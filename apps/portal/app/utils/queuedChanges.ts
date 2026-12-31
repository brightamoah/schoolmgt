import type { KnownChange } from "~/composables/useOffline";
import type { SentEntry } from "~/lib/device/answers";
import type { QueuedChange } from "~/lib/device/queue";

type Translate = (key: string, values?: Record<string, unknown>) => string;

/** What a change on this device is about: "Basic 4 Gold · 26/12/2026". */
export function changeName(item: QueuedChange, t: Translate, locale: string): string {
  const change = item as KnownChange;
  switch (change.kind) {
    case "marks": {
      const { title, class_name, course_name } = change.payload;
      return [title, class_name, course_name].join(" · ");
    }
    case "assessment": {
      const { title, class_name, course_name } = change.payload.assessment;
      return [title, class_name, course_name].join(" · ");
    }
    case "admission": {
      const { learner } = change.payload;
      return [
        learnerFullName(learner),
        learner.current_enrolment?.class_name,
      ].filter(Boolean).join(" · ");
    }
    case "learner":
    case "guardian":
      return change.payload.name;
    case "request":
      return [change.payload.name, change.payload.detail].filter(Boolean).join(" · ");
    case "payment": {
      const { payment } = change.payload;
      return [
        payment.learner.name,
        formatMoney(payment.amount_minor, payment.currency, locale),
      ].join(" · ");
    }
    default: {
      const { class_name, date, session } = change.payload;
      return [
        class_name,
        formatDay(date, locale),
        ...(session === "daily"
          ? []
          : [
              t(`attendance.sessions.${session}`),
            ]),
      ].join(" · ");
    }
  }
}

/** Text for the kind of a change, also of one that was sent. */
export function changeLabelKey({ kind, action }: Pick<SentEntry, "kind" | "action">): string {
  return action
    ? `offline.requests.${action}`
    : `offline.changes.${kind}`;
}

/** The school a change belongs to. */
export function changeSchool(item: QueuedChange): string | null {
  const change = item as KnownChange;
  switch (change.kind) {
    case "assessment": return change.payload.assessment.institution_id;
    case "admission": return change.payload.learner.institution_id;
    case "payment": return change.payload.body.institution_id;
    default: return change.payload.institution_id;
  }
}
