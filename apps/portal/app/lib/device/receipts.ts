import type { HeldReceipts } from "@athena/contracts";
import type { RunLocked } from "./locks";
import { receiptFits } from "@athena/contracts";
import { uuidv7 } from "@athena/domain-kit";

const KEY = "athena-receipts";

/**
 * What has to outlive the encrypted data: which device this is, who uses receipt numbers here, and which numbers
 * were already written on a receipt. Without that last list, a number could be given out twice after somebody
 * signed out or discarded a payment.
 */
interface Notes {
  device_id: string;
  people: Record<string, { schools: string[]; spent: string[] }>;
}

export interface NoteStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function readNotes(storage: NoteStorage): Notes | null {
  try {
    const kept = JSON.parse(storage.getItem(KEY) ?? "") as Notes;
    return kept.device_id && kept.people
      ? kept
      : null;
  }
  catch {
    // Nothing there yet.
    return null;
  }
}

/** Which device this is, for the school. Made the first time somebody asks. */
export function deviceId(storage: NoteStorage): string {
  const notes = readNotes(storage) ?? {
    device_id: uuidv7(),
    people: {},
  };
  storage.setItem(KEY, JSON.stringify(notes));
  return notes.device_id;
}

/** The receipt numbers set aside for one person on this device. */
export function createReceipts({ owner, storage, locked, read, write }: {
  owner: string;
  storage: NoteStorage;
  locked: RunLocked;
  read: (institutionId: string) => Promise<HeldReceipts | undefined>;
  write: (held: HeldReceipts) => Promise<void>;
}) {
  const alone = <T>(work: () => Promise<T>) => locked(`athena-receipts-${owner}`, work);

  const notes = (): Notes => readNotes(storage) ?? {
    device_id: uuidv7(),
    people: {},
  };
  const own = () => notes().people[owner] ?? { schools: [], spent: [] };

  function change(edit: (mine: Notes["people"][string]) => Notes["people"][string]) {
    const all = notes();
    all.people[owner] = edit(all.people[owner] ?? { schools: [], spent: [] });
    storage.setItem(KEY, JSON.stringify(all));
    return all;
  }

  const uses = (institutionId: string) => own().schools.includes(institutionId);

  /** The next number for a receipt, or null when there is none: the server gives one later. */
  function take(institutionId: string, today: string): Promise<string | null> {
    return alone(async () => {
      const held = uses(institutionId)
        ? await read(institutionId)
        : undefined;
      const { spent } = own();
      const next = held?.numbers.find(item => !spent.includes(item.number) && receiptFits(held.validity, item.reserved_on, today));
      if (!held || !next) return null;
      // Noted first: a number lost in between is a gap that can be explained, one used twice is not.
      change(mine => ({
        ...mine,
        spent: [...mine.spent, next.number],
      }));
      await write({
        ...held,
        numbers: held.numbers.filter(item => item !== next),
      });
      return next.number;
    });
  }

  /** What to ask the server with. Only written down when somebody turns this on. */
  function request(institutionId: string) {
    const all = change(mine => mine);
    return { institution_id: institutionId, device_id: all.device_id, in_use: own().spent };
  }

  /** Keeps what the server answered, without numbers used since it was asked. */
  function fill(held: HeldReceipts): Promise<void> {
    return alone(async () => {
      change(mine => ({
        ...mine,
        schools: [
          ...new Set([...mine.schools, held.institution_id]),
        ],
      }));
      const { spent } = own();
      await write({
        ...held,
        numbers: held.numbers.filter(item => !spent.includes(item.number)),
      });
    });
  }

  function stop(institutionId: string): Promise<void> {
    return alone(async () => {
      change(mine => ({
        ...mine,
        schools: mine.schools.filter(id => id !== institutionId),
      }));
      await write({ institution_id: institutionId, validity: "always", numbers: [] });
    });
  }

  /** The school has the payment, so it knows by itself that this number is used. */
  function settled(number: string) {
    if (own().spent.includes(number)) {
      change(mine => ({
        ...mine,
        spent: mine.spent.filter(item => item !== number),
      }));
    }
  }

  return {
    uses,
    schools: () => own().schools,
    left: async (institutionId: string) => (await read(institutionId))?.numbers.length ?? 0,
    take,
    request,
    fill,
    stop,
    settled,
  };
}
