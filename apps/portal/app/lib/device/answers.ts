import type {
  AssessmentPack,
  AssessmentSummary,
  AttendancePack,
  FeesPack,
  HeldReceipts,
  Institution,
  Learner,
  LearnersPack,
  MarkSheet,
} from "@athena/contracts";
import type { DeviceStore } from "./store";
import type { Sealed, Vault } from "./vault";
import {
  assessmentsFromPack,
  dayFromPack,
  learnerListFromPack,
  localDate,
  newSheetFromPack,
  registerFromPack,
  registerSessionSchema,
  rosterFromPack,
  sheetFromPack,
} from "@athena/contracts";
import { OFFLINE_LIMIT_DAYS } from "./vault";

/** The school's name and colours, which everybody may see before signing in. */
const PUBLIC_PATH = "/api/tenant/context";
const PUBLIC_OWNER = "public";
/**
 * Answers kept for when there is no connection. Only add data its reader may have on a device: never
 * salaries, health, support plans or safeguarding.
 */
const KEPT_PATHS = new Set([
  PUBLIC_PATH,
  "/api/institutions",
  "/api/attendance/day",
  "/api/attendance/register",
  "/api/academics/years",
  "/api/academics/classes",
  "/api/academics/courses",
  "/api/academics/levels",
  "/api/assessment/setup",
  "/api/assessment/assessments",
  "/api/schedule/week",
  "/api/learners/houses",
  "/api/fees/invoice-design",
  "/api/fees/payments",
]);
const LEARNER = /^\/api\/learners\/([\da-f]{8}-[\da-f-]{27})$/;
const ACCOUNT = /^\/api\/fees\/accounts\/[\da-f-]{36}$/;
/** Only ever answered from the pack, so a device holds no other learners, and no health notes. */
const isLearners = (path: string) => path === "/api/learners" || path === "/api/learners/roster" || LEARNER.test(path);

/** The learner a request is about. */
export const learnerIdIn = (url: URL) => LEARNER.exec(url.pathname)?.[1];
const MARK_SHEET = /^\/api\/assessment\/assessments\/([\w-]+)\/sheet$/;

/** The assessment whose mark sheet is asked for. */
export const markSheetId = (url: URL) => MARK_SHEET.exec(url.pathname)?.[1];

export function isKept(url: URL) {
  return KEPT_PATHS.has(url.pathname)
    || MARK_SHEET.test(url.pathname) || ACCOUNT.test(url.pathname) || isLearners(url.pathname);
}

function keyOf(url: URL) {
  url.searchParams.sort();
  return `${url.pathname}?${url.searchParams}`;
}
/** What one module loads ahead of time, for a school. */
export interface Packs {
  attendance: AttendancePack;
  assessment: AssessmentPack;
  learners: LearnersPack;
  fees: FeesPack;
}
const packKey = (module: keyof Packs, institutionId: string) => `${module}-pack:${institutionId}`;

/** The school in the key of an answer or a pack. */
const SCHOOL_IN_KEY = /(?:[?&]institution_id=|-pack:|^receipts:)([\w-]+)/;
const receiptsKey = (institutionId: string) => `receipts:${institutionId}`;

type Kept = { savedAt: number; value: unknown };

/** What was loaded from the server, for one person. Without a vault only the public part can be used. */
export function createAnswers(store: DeviceStore, vault: Vault | null) {
  async function put(key: string, value: unknown, savedAt = Date.now()) {
    const owner = key.startsWith(PUBLIC_PATH)
      ? PUBLIC_OWNER
      : vault?.owner;
    if (!owner) return;
    await store.write([
      {
        type: "put",
        collection: "answers",
        entry: {
          owner,
          key,
          value: {
            savedAt,
            value: owner === PUBLIC_OWNER
              ? value
              : await vault!.seal(value, `answers:${key}`),
          } satisfies Kept,
        },
      },
    ]);
  }

  async function get<T>(key: string): Promise<T | undefined> {
    return (await getKept<T>(key))?.value;
  }

  async function getKept<T>(key: string): Promise<{ savedAt: number; value: T } | undefined> {
    const isPublic = key.startsWith(PUBLIC_PATH);
    if (!isPublic && !vault) return undefined;
    const kept = await store.read("answers", isPublic
      ? PUBLIC_OWNER
      : vault!.owner, key) as Kept | undefined;
    if (!kept) return undefined;
    return {
      savedAt: kept.savedAt,
      value: isPublic
        ? kept.value as T
        : await vault!.open<T>(kept.value as Sealed, `answers:${key}`),
    };
  }

  /** Marks: the pack or the answer somebody opened themselves, whichever is newer. */
  async function findMarks(url: URL): Promise<unknown> {
    const query = Object.fromEntries(url.searchParams);
    const [pack, opened] = await Promise.all([
      getKept<AssessmentPack>(packKey("assessment", query["institution_id"] ?? "")),
      getKept<unknown>(keyOf(url)),
    ]);
    if (!pack || (opened && opened.savedAt >= pack.savedAt)) return opened?.value;
    const sheetId = markSheetId(url);
    const data = sheetId
      ? sheetFromPack(pack.value, sheetId)
      : assessmentsFromPack(pack.value, {
          academic_period_id: query["academic_period_id"] ?? "",
          class_group_id: query["class_group_id"],
          course_id: query["course_id"],
        });
    // Somebody who sees every class but teaches none has an empty pack: the list they opened says more.
    return data && (sheetId || !opened || pack.value.sheets.length > 0)
      ? { data }
      : opened?.value;
  }

  /** An assessment made here is at the server now: the pack should know it until it is loaded again. */
  async function addSheet(assessment: AssessmentSummary) {
    const key = packKey("assessment", assessment.institution_id);
    const pack = await getKept<AssessmentPack>(key);
    if (!pack || pack.value.sheets.some(sheet => sheet.assessment.id === assessment.id)) return;
    await put(key, {
      ...pack.value,
      sheets: [
        { assessment, version: 1, marks: [] },
        ...pack.value.sheets,
      ],
    } satisfies AssessmentPack, pack.savedAt);
  }

  /** The empty sheet of an assessment made here; null when its class or term is not on this device. */
  async function newSheet(assessment: AssessmentSummary): Promise<MarkSheet | null> {
    const pack = await get<AssessmentPack>(packKey("assessment", assessment.institution_id));
    return pack
      ? newSheetFromPack(pack, assessment)
      : null;
  }

  /** The pack a learner is in. Their own address does not name the school. */
  async function packWith(learnerId: string): Promise<LearnersPack | undefined> {
    if (!vault) return undefined;
    const prefix = packKey("learners", "");
    for (const { key } of await store.list("answers", vault.owner)) {
      const pack = key.startsWith(prefix)
        ? await get<LearnersPack>(key)
        : undefined;
      if (pack?.learners.some(learner => learner.id === learnerId)) return pack;
    }
    return undefined;
  }

  async function findLearners(url: URL): Promise<unknown> {
    const learnerId = learnerIdIn(url);
    if (learnerId) {
      const found = (await packWith(learnerId))?.learners.find(learner => learner.id === learnerId);
      return found && { data: found };
    }
    const query = Object.fromEntries(url.searchParams);
    const pack = await get<LearnersPack>(packKey("learners", query["institution_id"] ?? ""));
    if (!pack) return undefined;
    if (url.pathname === "/api/learners") return learnerListFromPack(pack, query) ?? undefined;
    const roster = rosterFromPack(pack, query["class_group_id"] ?? "");
    return roster
      ? { data: roster }
      : undefined;
  }

  /** The server just answered with this learner: the pack should know them before it is loaded again. */
  async function putLearner({ health: _health, ...learner }: Learner) {
    const key = packKey("learners", learner.institution_id);
    const pack = await getKept<LearnersPack>(key);
    if (!pack) return;
    const others = pack.value.learners.filter(item => item.id !== learner.id);
    const known = others.length < pack.value.learners.length;
    const stays = learner.status === "active" || learner.status === "suspended";
    if (!known && !pack.value.every_learner) return;
    await put(key, {
      ...pack.value,
      learners: stays
        ? [...others, learner]
        : others,
    } satisfies LearnersPack, pack.savedAt);
  }

  /** An answer for `url` from this device, in the shape the server uses. */
  async function find(url: URL): Promise<unknown> {
    if (isLearners(url.pathname)) return findLearners(url);
    if (url.pathname.startsWith("/api/assessment/assessments")) return findMarks(url);
    const query = Object.fromEntries(url.searchParams);
    if (url.pathname.startsWith("/api/attendance/") && query["institution_id"]) {
      const [kept, opened] = await Promise.all([
        getKept<AttendancePack>(packKey("attendance", query["institution_id"])),
        getKept<unknown>(keyOf(url)),
      ]);
      // What somebody opened or saved after the pack was loaded is newer.
      if (kept && opened && opened.savedAt >= kept.savedAt) return opened.value;
      const pack = kept?.value;
      const schools = await get<{ data: Institution[] }>("/api/institutions?");
      const today = localDate(schools?.data.find(school => school.id === query["institution_id"])?.timezone ?? "UTC");
      const date = query["date"] ?? today;
      if (pack && url.pathname.endsWith("/day")) {
        const data = dayFromPack(pack, date, today);
        // Somebody without classes of their own gets the list they opened before.
        if (data && data.classes.length > 0) return { data };
      }
      if (pack && url.pathname.endsWith("/register") && query["class_group_id"]) {
        const session = registerSessionSchema.catch("daily").parse(query["session"]);
        const data = registerFromPack(pack, { class_group_id: query["class_group_id"], date, session }, today);
        if (data) return { data };
      }
    }
    return get(keyOf(url));
  }

  /** Removes what is too old to be trusted. */
  async function prune() {
    if (!vault) return;
    const oldest = Date.now() - OFFLINE_LIMIT_DAYS * 86_400_000;
    const old = (await store.list("answers", vault.owner)).filter(entry => (entry.value as Kept).savedAt < oldest);
    await store.write(old.map(({ owner, key }) => ({
      type: "remove",
      collection: "answers",
      owner,
      key,
    })));
  }

  /** Removes what belongs to a school this person can no longer see. Changes waiting to be sent stay. */
  async function keepOnlySchools(ids: string[]) {
    if (!vault) return;
    const kept = await store.list("answers", vault.owner);
    const left = kept.filter(({ key }) => {
      const school = SCHOOL_IN_KEY.exec(key)?.[1];
      return school !== undefined && !ids.includes(school);
    });
    if (left.length === 0) return;
    // A mark sheet does not name its school, so all of them go; the others are loaded again.
    const sheets = kept.filter(({ key }) => MARK_SHEET.test(key.split("?")[0]!));
    await store.write([
      ...left,
      ...sheets,
    ].map(({ owner, key }) => ({
      type: "remove",
      collection: "answers",
      owner,
      key,
    })));
  }

  return {
    keep: async (url: URL, answer: unknown) => {
      if (isLearners(url.pathname)) {
        if (learnerIdIn(url)) await putLearner((answer as { data: Learner }).data);
        return;
      }
      await put(keyOf(url), answer);
      if (url.pathname === "/api/institutions") {
        await keepOnlySchools((answer as { data: Institution[] }).data.map(school => school.id));
      }
    },
    keepPack: <K extends keyof Packs>(module: K, pack: Packs[K]) => put(packKey(module, pack.institution_id), pack),
    findPack: <K extends keyof Packs>(module: K, institutionId: string) => get<Packs[K]>(packKey(module, institutionId)),
    findReceipts: (institutionId: string) => get<HeldReceipts>(receiptsKey(institutionId)),
    keepReceipts: (held: HeldReceipts) => put(receiptsKey(held.institution_id), held),
    putLearner,
    addSheet,
    find,
    newSheet,
    prune,
  };
}
