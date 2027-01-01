import type { DeviceChange } from "@athena/contracts";
import type { ChangeKind } from "./queue";
import { admissionRecord } from "./learnerChange";

/** Changes that are sent as they were made: nothing of them can be put together with somebody else's. */
export const REQUEST_ACTIONS = [
  "learner_class",
  "learner_status",
  "guardian_add",
  "guardian_remove",
  "learner_photo",
  "announcement",
  "invoice",
  "results",
  "staff_request",
] as const;
export type RequestAction = (typeof REQUEST_ACTIONS)[number];

export interface RequestChange {
  action: RequestAction;
  institution_id: string;
  /** What it is about, for lists: the learner, the title of an announcement. */
  name: string;
  /** What changes, in the words the person saw: the new class or status, an amount. */
  detail?: string;
  /** The page where people see it, without the language. */
  open: string;
  learner_id?: string;
  /** Other records (`kind:target`) the school needs first. */
  needs?: string[];
  method: "POST" | "PUT" | "DELETE";
  path: string;
  body?: Record<string, unknown>;
  /** A picture that is sent instead of a body, as base64. */
  file?: { type: string; data: string };
}

export async function fileToKeep(blob: Blob): Promise<NonNullable<RequestChange["file"]>> {
  let binary = "";
  for (const byte of new Uint8Array(await blob.arrayBuffer())) binary += String.fromCharCode(byte);
  return {
    type: blob.type,
    data: btoa(binary),
  };
}

export function keptFile({ type, data }: NonNullable<RequestChange["file"]>): Blob {
  return new Blob([
    Uint8Array.from(atob(data), character => character.charCodeAt(0)),
  ], { type });
}

export interface RequestToSend {
  method: RequestChange["method"];
  path: string;
  change: DeviceChange;
  body?: Record<string, unknown>;
  file?: Blob;
}

export function createRequestKind(
  save: (request: RequestToSend) => Promise<unknown>,
): ChangeKind<RequestChange, unknown, never> {
  return {
    send: ({ method, path, body, file }, change) => save({
      method,
      path,
      change,
      ...(body && { body }),
      ...(file && {
        file: keptFile(file),
      }),
    }),
    // The same record again is a newer version of it: a page never offers a second change of another kind.
    combine: (_earlier, later) => later,
    reconcile: async () => null,
    follow: payload => ({ payload }),
    needs: ({ learner_id, needs = [] }) => [
      ...needs,
      ...(learner_id
        ? [
            admissionRecord(learner_id),
          ]
        : []),
    ],
  };
}
