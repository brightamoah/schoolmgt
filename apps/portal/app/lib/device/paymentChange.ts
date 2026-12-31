import type { DeviceChange, Payment, RecordPaymentRequest } from "@athena/contracts";
import type { ChangeKind } from "./queue";
import { admissionRecord } from "./learnerChange";

/** Money received on this device. The request's ID makes sure it is recorded once, however often it is sent. */
export interface PaymentChange {
  /** As the list and the receipt show it until the server answers. Without a number of its own, `receipt_number` is empty. */
  payment: Payment;
  body: Omit<RecordPaymentRequest, "change">;
}

export type SavedPayment = { data: Payment };

/** Two payments are never one, and nobody else can change one that only exists here. */
export function createPaymentKind(
  save: (body: Record<string, unknown>) => Promise<SavedPayment>,
): ChangeKind<PaymentChange, SavedPayment, never> {
  return {
    send: ({ body }, change: DeviceChange) => save({ ...body, change }),
    combine: () => null,
    reconcile: async () => null,
    follow: payload => ({ payload }),
    needs: ({ body }) => admissionRecord(body.learner_id),
  };
}

/** Something to tell two receipts without a number apart, such as "A3F29C". Never looks like a real number. */
export const temporaryReference = (requestId: string) => requestId.replaceAll("-", "").slice(-6).toUpperCase();
