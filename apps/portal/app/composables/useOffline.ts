import type { AssessmentSummary, ClassRegister, DeviceKeyResponse, HeldReceipts, Learner, LearnerBalance, LearnerListItem, Permission } from "@athena/contracts";
import type { Packs } from "~/lib/device/answers";
import type { AssessmentChange, SavedAssessment } from "~/lib/device/assessmentChange";
import type { AdmissionChange, LearnerChange, LearnerConflict, LearnerFields, SavedLearner } from "~/lib/device/learnerChange";
import type { MarksChange, MarksConflict, SavedMarks } from "~/lib/device/marksChange";
import type { PaymentChange, SavedPayment } from "~/lib/device/paymentChange";
import type { SessionUser } from "~/lib/device/person";
import type { ChangeOutcome, ChangeQueue, QueuedChange, SendFailure, SendReport } from "~/lib/device/queue";
import type { RegisterChange, RegisterConflict, SavedRegister } from "~/lib/device/registerChange";
import type { DeviceStore } from "~/lib/device/store";
import type { DevicePerson, UnlockProblem, Vault } from "~/lib/device/vault";
import { addDays, balanceAfter, hasPermission, localDate, weekStart, withServerToastSchema } from "@athena/contracts";
import { createAnswers, isKept, learnerIdIn, markSheetId } from "~/lib/device/answers";
import { createAssessmentKind } from "~/lib/device/assessmentChange";
import { createAdmissionKind, createLearnerKind, withLearnerChange } from "~/lib/device/learnerChange";
import { createBrowserLocks } from "~/lib/device/locks";
import { createMarksKind } from "~/lib/device/marksChange";
import { openDeviceStore } from "~/lib/device/openStore";
import { createPaymentKind } from "~/lib/device/paymentChange";
import { SIGN_OUT_LATER } from "~/lib/device/person";
import { createChangeQueue } from "~/lib/device/queue";
import { createReceipts } from "~/lib/device/receipts";
import { createRegisterKind, registerTarget } from "~/lib/device/registerChange";
import { findPerson, listPeople, openSignedIn, openWithPin, removePin, renewContact, setPin } from "~/lib/device/vault";

export type RegisterQueued = QueuedChange<RegisterChange, RegisterConflict> & { kind: "register" };
export type MarksQueued = QueuedChange<MarksChange, MarksConflict> & { kind: "marks" };
export type AssessmentQueued = QueuedChange<AssessmentChange, never> & { kind: "assessment" };
export type AdmissionQueued = QueuedChange<AdmissionChange, never> & { kind: "admission" };
export type LearnerQueued = QueuedChange<LearnerChange, LearnerConflict> & { kind: "learner" };
export type PaymentQueued = QueuedChange<PaymentChange, never> & { kind: "payment" };
export type KnownChange
  = RegisterQueued | MarksQueued | AssessmentQueued | AdmissionQueued | LearnerQueued | PaymentQueued;

/** What a learner owes as far as this device knows, and when that was right. */
export type DeviceBalance = LearnerBalance & { as_of: string };

/** One device, so one state for the whole app. Only the browser ever changes it. */
const online = ref<boolean>(true);
const sending = ref<boolean>(false);
const changes = shallowRef<QueuedChange[]>([]);
/** The connection is there, but the server wants somebody to sign in first. */
const needsSignIn = ref<boolean>(false);
/** This person's data can only be opened with their PIN. */
const needsPin = ref<boolean>(false);
/** How many changes wait behind that PIN. They can be counted, not read. */
const lockedChanges = ref<number>(0);
const hasPin = ref<boolean>(false);
/** Opened with a PIN, without the server. */
const openedOffline = ref<boolean>(false);
/** False in browsers that refuse to store anything. */
const available = ref<boolean>(false);
/** Receipt numbers left on this device, for each school that sets some aside for it. */
const receiptsLeft = ref<Record<string, number>>({});

/** Payments sent since the app opened: the ID made here and the one the server gave. */
const sentPayments = shallowRef<Record<string, string>>({});

let storing: Promise<DeviceStore | null> | undefined;
let vault: Vault | null = null;
let queue: ChangeQueue | null = null;
let receipts: ReturnType<typeof createReceipts> | null = null;
let starting: Promise<void> | null = null;
let tabs: BroadcastChannel | undefined;

function getStore(): Promise<DeviceStore | null> {
  storing ??= crypto.subtle
    ? openDeviceStore().catch(() => null)
    : Promise.resolve(null);
  return storing;
}

const sheetPath = (assessmentId: string) => `/api/assessment/assessments/${assessmentId}/sheet`;

const RETRY_MS = 30_000;
const LONGEST_RETRY_MS = 300_000;
const PACK_AGE_MS = 15 * 60_000;
const CHECK_MS = 4000;
/** Classes, subjects and the timetable change less often than marks. */
const LISTS_AGE_MS = 2 * 60 * 60_000;
const packLoadedAt = new Map<string, number>();
const listsLoadedAt = new Map<string, number>();
let retry: ReturnType<typeof setTimeout> | undefined;
let wait = RETRY_MS;

type Person = Pick<SessionUser, "permissions"> | null | undefined;

function mayOne(user: Person, permissions: Permission[]) {
  return Boolean(user && permissions.some(permission => hasPermission(user.permissions, permission)));
}
const takesRegisters = (user: Person) => mayOne(user, ["attendance.take", "attendance.manage"]);
const entersMarks = (user: Person) => mayOne(user, ["assessment.enter", "assessment.manage"]);

const seesLearners = (user: Person) => mayOne(user, ["learners.view"]);
const receivesPayments = (user: Person) => mayOne(user, ["finance.collect"]);

/** Who gets offline use: more people follow with every module that works offline. */
export function canWorkOffline(user: Person): boolean {
  return takesRegisters(user) || entersMarks(user) || seesLearners(user) || receivesPayments(user);
}

/** The first page for somebody who opens the app without internet. */
export function offlineHome(user: Person): string {
  if (takesRegisters(user)) return "/attendance";
  if (entersMarks(user)) return "/assessment";
  return receivesPayments(user)
    ? "/fees/payments"
    : "/learners";
}

/**
 * Everything pages need to work without internet. They never touch the device's storage: `saveRegister`
 * and the other `save…` functions keep a change until the server has answered, and data loaded with `useCachedFetch` comes from the device by
 * itself when there is no connection (`plugins/device.client.ts`).
 */
export function useOffline() {
  // Also used where no component is being set up, such as plugins and guards.
  const nuxtApp = useNuxtApp();
  const { $i18n } = nuxtApp;
  const session = useUserSession().session as Ref<{ user?: SessionUser } | null>;

  const attention = computed<QueuedChange[]>(() => changes.value.filter(change => change.state !== "waiting"));
  const waiting = computed<QueuedChange[]>(() => changes.value.filter(change => change.state === "waiting"));

  function explain(error: unknown): SendFailure {
    const { status, data } = error as { status?: number; data?: { statusText?: string; data?: unknown } };
    if (!status) return { type: "offline" };
    const code = data?.statusText ?? "";
    if (status === 401 || code === "CHANGE_OF_SOMEONE_ELSE" || code === "TWO_FACTOR_SETUP_REQUIRED") return { type: "signIn" };
    const answer = withServerToastSchema.safeParse(data?.data);
    const problem = {
      code,
      title: answer.success
        ? answer.data.toast.title
        : $i18n.t("toasts.failed.server.title"),
      description: answer.success
        ? answer.data.toast.description
        : $i18n.t("toasts.failed.server.description"),
    };
    return status >= 500 || status === 429 || status === 408
      ? { type: "later", problem }
      : { type: "refused", problem };
  }

  async function readChanges() {
    changes.value = queue
      ? await queue.list()
      : [];
  }

  async function open(store: DeviceStore, opened: Vault) {
    vault = opened;
    const answers = createAnswers(store, opened);
    receipts = createReceipts({
      owner: opened.owner,
      storage: localStorage,
      locked: createBrowserLocks(),
      read: answers.findReceipts,
      write: answers.keepReceipts,
    });
    queue = createChangeQueue({
      store,
      vault: opened,
      locked: createBrowserLocks(),
      // Wi-Fi without internet counts as no connection too, or every save would wait for an answer.
      connected: () => navigator.onLine && online.value,
      explain,
      kinds: {
        register: createRegisterKind({
          save: async (body) => {
            const saved = await $fetch<SavedRegister>("/api/attendance/register", { method: "PUT", body, timeout: 20_000 });
            const { institution_id, class_group_id, date, session: part } = saved.data;
            const url = new URL("/api/attendance/register", location.origin);
            url.search = String(new URLSearchParams({
              institution_id,
              class_group_id,
              date,
              session: part,
            }));
            await keepAnswer(url, { data: saved.data });
            return saved;
          },
          load: async key => (await $fetch<{ data: ClassRegister }>("/api/attendance/register", {
            query: key,
            // Never what this device kept: it has to be how the register is now.
            headers: { "x-athena-live": "1" },
          })).data,
        }),
        assessment: createAssessmentKind(async (body) => {
          const saved = await $fetch<SavedAssessment>("/api/assessment/assessments", { method: "POST", body, timeout: 20_000 });
          await answers.addSheet(saved.data).catch(() => undefined);
          return saved;
        }),
        admission: createAdmissionKind(async (body) => {
          const saved = await $fetch<SavedLearner>("/api/learners", { method: "POST", body, timeout: 20_000 });
          await answers.putLearner(saved.data).catch(() => undefined);
          return saved;
        }),
        learner: createLearnerKind({
          save: async (id, body) => {
            const saved = await $fetch<SavedLearner>(`/api/learners/${id}`, { method: "PUT", body, timeout: 20_000 });
            await answers.putLearner(saved.data).catch(() => undefined);
            return saved;
          },
          load: async id => (await $fetch<{ data: Learner }>(`/api/learners/${id}`, {
            headers: { "x-athena-live": "1" },
          })).data,
        }),
        payment: createPaymentKind(async (body) => {
          const saved = await $fetch<SavedPayment>("/api/fees/payments", { method: "POST", body, timeout: 20_000 });
          sentPayments.value = { ...sentPayments.value, [String(body["request_id"])]: saved.data.id };
          const number = body["receipt_number"];
          if (typeof number === "string") {
            receipts?.settled(number);
            // The payer has the other number on paper, so this stays until somebody has read it.
            const answer = withServerToastSchema.safeParse(saved);
            if (number !== saved.data.receipt_number && answer.success) {
              const { title, description } = answer.data.toast;
              void nuxtApp.runWithContext(() => useToast().add({
                title,
                description,
                icon: "i-lucide-triangle-alert",
                color: "warning",
                duration: 0,
              }));
            }
          }
          return saved;
        }),
        marks: createMarksKind({
          save: async (id, body) => {
            const saved = await $fetch<SavedMarks>(sheetPath(id), { method: "PUT", body, timeout: 20_000 });
            // Whoever opens this sheet offline next has to start from this version.
            const url = new URL(sheetPath(id), location.origin);
            url.searchParams.set("institution_id", String(body["institution_id"]));
            await keepAnswer(url, { data: saved.data });
            return saved;
          },
          load: ({ assessment_id, institution_id }) => $fetch<SavedMarks>(sheetPath(assessment_id), {
            query: { institution_id },
            headers: { "x-athena-live": "1" },
          }),
        }),
      },
      changed: () => {
        void readChanges();
        tabs?.postMessage("changed");
      },
    });
    tabs?.close();
    tabs = new BroadcastChannel(`athena-device-${opened.owner}`);
    tabs.onmessage = () => void readChanges();
    hasPin.value = Boolean((await findPerson(store, opened.owner))?.byPin);
    needsPin.value = false;
    lockedChanges.value = 0;
    available.value = true;
    await answers.prune();
    await readChanges();
    await countReceipts();
  }

  /** Prepares this device for the signed-in person. */
  function start(user: SessionUser): Promise<void> {
    if (vault?.owner === user.id && !openedOffline.value) return Promise.resolve();
    starting ??= (async () => {
      const store = await getStore();
      if (!store) return;
      const { data } = await $fetch<DeviceKeyResponse>("/api/account/device-key");
      if (data.user_id !== user.id) return;
      const opened = await openSignedIn(store, {
        id: user.id,
        name: user.name,
        profile: user,
        serverKey: data.key,
        previousKey: data.previous_key,
      });
      if (!opened) {
        lockedChanges.value = (await store.list("changes", user.id)).length;
        needsPin.value = true;
        hasPin.value = true;
        available.value = true;
        return;
      }
      await open(store, opened);
      openedOffline.value = false;
      needsSignIn.value = false;
      void navigator.storage?.persist?.();
      // Both arrive inside the first page the server renders, so nothing here has asked for them yet.
      for (const path of ["/api/tenant/context", "/api/institutions"]) void $fetch(path).catch(() => undefined);
      void send();
    })().catch(() => {
      // No connection, or no session any more: the page works as it does without a device.
    }).finally(() => {
      starting = null;
    });
    return starting;
  }

  /** Forgets who is working here. What is stored stays, encrypted. */
  function lock() {
    clearTimeout(retry);
    tabs?.close();
    tabs = undefined;
    vault = null;
    queue = null;
    receipts = null;
    receiptsLeft.value = {};
    changes.value = [];
    hasPin.value = false;
    needsPin.value = false;
    lockedChanges.value = 0;
    openedOffline.value = false;
    needsSignIn.value = false;
    packLoadedAt.clear();
    listsLoadedAt.clear();
  }

  /** Opens this device with a PIN, when the server cannot say who somebody is. */
  async function unlock(id: string, pin: string): Promise<{ problem: UnlockProblem; waitUntil?: number } | null> {
    const store = await getStore();
    const signedIn = session.value?.user;
    // Never one person's data under another person's name.
    if (!store || (signedIn && signedIn.id !== id)) return { problem: "missing" };
    // One try at a time over all tabs, so the wait after wrong PINs cannot be avoided.
    const opened = await createBrowserLocks()(`athena-pin-${id}`, () => openWithPin<SessionUser>(store, id, pin));
    if (!opened.ok) return opened;
    await open(store, opened.vault);
    if (localStorage.getItem(SIGN_OUT_LATER) === id) localStorage.removeItem(SIGN_OUT_LATER);
    if (!signedIn) {
      openedOffline.value = true;
      session.value = { user: opened.profile };
    }
    else if (!openedOffline.value) {
      // The server's key had changed. From now on the new one opens this device, without the PIN.
      await $fetch<DeviceKeyResponse>("/api/account/device-key")
        .then(({ data }) => renewContact(store, opened.vault, {
          id,
          name: signedIn.name,
          profile: signedIn,
          serverKey: data.key,
        }))
        .catch(() => undefined);
      void send();
    }
    return null;
  }

  /** Whether the server can be reached right now. */
  async function checkConnection(): Promise<boolean> {
    if (!navigator.onLine) online.value = false;
    // The answer sets `online` (`plugins/device.client.ts`).
    else await $fetch("/api/health", { timeout: CHECK_MS, retry: false }).catch(() => undefined);
    return online.value;
  }

  /** After working offline: goes on with the real session when it is still there. */
  async function restoreSession(): Promise<boolean> {
    if (!openedOffline.value) return true;
    // Somebody signed out here without internet: their session ends before anything else happens.
    if (localStorage.getItem(SIGN_OUT_LATER)) {
      const ended = await $fetch("/api/auth/logout", { method: "POST" }).then(() => true, () => false);
      if (!ended) return false;
      localStorage.removeItem(SIGN_OUT_LATER);
    }
    const live = await $fetch<{ user?: SessionUser }>("/api/_auth/session").catch(() => null);
    if (!live) return false;
    if (live.user?.id !== vault?.owner) {
      needsSignIn.value = true;
      return false;
    }
    session.value = live;
    await start(live.user!);
    return true;
  }

  function sendLater() {
    clearTimeout(retry);
    if (!queue || (waiting.value.length === 0 && online.value)) return;
    retry = setTimeout(() => void send(), wait);
    wait = Math.min(wait * 2, LONGEST_RETRY_MS);
  }

  async function send(): Promise<SendReport | null> {
    if (!queue) return null;
    if (!online.value && !await checkConnection()) {
      sendLater();
      return null;
    }
    if (!await restoreSession()) {
      sendLater();
      return null;
    }
    await readChanges();
    if (waiting.value.length === 0) return null;
    sending.value = true;
    try {
      const report = await queue.send();
      noteReport(report);
      return report;
    }
    finally {
      sending.value = false;
      await readChanges();
      sendLater();
    }
  }

  function noteReport({ stopped, sent }: Pick<SendReport, "stopped"> & { sent?: Map<string, unknown> }) {
    needsSignIn.value = stopped === "signIn";
    if (!sent?.size) return;
    wait = RETRY_MS;
    // What is kept for later still shows how it was before.
    for (const institutionId of [
      ...packLoadedAt.keys(),
    ]) {
      packLoadedAt.delete(institutionId);
      void loadPack(institutionId);
    }
  }

  /**
   * Saves a change on this device and sends it at once when that is possible. Null when the device cannot
   * store anything: send it directly then.
   */
  async function save(kind: KnownChange["kind"], target: string, change: KnownChange["payload"]): Promise<ChangeOutcome | null> {
    if (starting) await starting;
    if (!queue) return null;
    // A copy without Vue's proxies, which cannot be stored.
    const payload = JSON.parse(JSON.stringify(change)) as typeof change;
    const outcome = await queue.submit(kind, target, payload);
    noteReport({
      stopped: outcome.stopped,
      sent: outcome.state === "sent"
        ? new Map([
            [target, outcome.result],
          ])
        : undefined,
    });
    await readChanges();
    // The connection may be back without anybody having noticed.
    if (outcome.state === "waiting" && !online.value && navigator.onLine) void send();
    else sendLater();
    return outcome;
  }

  /**
   * The change to show for a record. One that needs a person comes before those waiting behind it; a refused
   * one is shown with what was entered since.
   */
  function shownChange(kind: KnownChange["kind"], target: string): QueuedChange | null {
    const own = changes.value.filter(change => change.kind === kind && change.target === target);
    const blocking = own.find(change => change.state !== "waiting");
    if (!blocking) return own.at(-1) ?? null;
    return blocking.state === "refused"
      ? { ...blocking, payload: own.at(-1)!.payload }
      : blocking;
  }

  const saveRegister = (change: RegisterChange) => save("register", registerTarget(change), change);
  const saveMarks = (change: MarksChange) => save("marks", change.assessment_id, change);

  /** This person's own latest version of a register, while the server does not have it. */
  function queuedRegister(key: Parameters<typeof registerTarget>[0]): RegisterQueued | null {
    return shownChange("register", registerTarget(key)) as RegisterQueued | null;
  }

  /** The same for the marks of an assessment. */
  function queuedMarks(assessmentId: string): MarksQueued | null {
    return shownChange("marks", assessmentId) as MarksQueued | null;
  }

  /** Assessments this person added here and the server does not have yet, newest first. */
  const newAssessments = computed<AssessmentQueued[]>(() =>
    (changes.value.filter(change => change.kind === "assessment") as AssessmentQueued[]).toReversed());

  function queuedAssessment(assessmentId: string): AssessmentQueued | null {
    return newAssessments.value.find(change => change.target === assessmentId) ?? null;
  }

  /**
   * Adds an assessment, or corrects one the server does not have yet. Null when this device does not have its
   * class: send it directly then. "sending" when it is on its way, so it cannot change now.
   */
  async function saveAssessment(assessment: AssessmentSummary): Promise<ChangeOutcome | "sending" | null> {
    if (starting) await starting;
    const store = await getStore();
    if (!store || !vault || !queue) return null;
    const sheet = await createAnswers(store, vault).newSheet(assessment);
    const earlier = queuedAssessment(assessment.id);
    if (!earlier) {
      if (!sheet) return null;
      const outcome = await save("assessment", assessment.id, { assessment: sheet.assessment });
      // The form is still open and says why.
      if (outcome?.state === "refused") await discard(outcome.change.id);
      return outcome;
    }

    const change = await queue.replace(earlier.id, {
      assessment: {
        ...(sheet?.assessment ?? assessment),
      },
    });
    await readChanges();
    if (!change) return "sending";
    const report = await send();
    const kept = queuedAssessment(assessment.id);
    return kept
      ? { state: kept.state, change: kept }
      : { state: "sent", result: report?.sent.get(change.id) ?? null };
  }

  /** Learners admitted here that the server does not have yet, newest first. */
  const newLearners = computed<AdmissionQueued[]>(() =>
    (changes.value.filter(change => change.kind === "admission") as AdmissionQueued[]).toReversed());

  function queuedAdmission(learnerId: string): AdmissionQueued | null {
    return newLearners.value.find(change => change.target === learnerId) ?? null;
  }

  /** Changed details of a learner that the server does not have yet. */
  function queuedLearner(learnerId: string): LearnerQueued | null {
    return shownChange("learner", learnerId) as LearnerQueued | null;
  }

  /** A learner, or their line in a list, as this person last saved them here. */
  function withUnsent<T extends LearnerFields & { id: string } | LearnerListItem>(learner: T): T {
    const change = queuedLearner(learner.id);
    return change
      ? withLearnerChange(learner, change.payload)
      : learner;
  }

  /** Admits a learner, or corrects one the server does not have yet. Like `saveAssessment`. */
  async function saveAdmission(admission: AdmissionChange): Promise<ChangeOutcome | "sending" | null> {
    if (starting) await starting;
    if (!queue) return null;
    const { id } = admission.learner;
    const earlier = queuedAdmission(id);
    if (!earlier) {
      const outcome = await save("admission", id, admission);
      if (outcome?.state === "refused") await discard(outcome.change.id);
      return outcome;
    }
    const change = await queue.replace(earlier.id, JSON.parse(JSON.stringify(admission)));
    await readChanges();
    if (!change) return "sending";
    const report = await send();
    const kept = queuedAdmission(id);
    return kept
      ? { state: kept.state, change: kept }
      : { state: "sent", result: report?.sent.get(change.id) ?? null };
  }

  async function saveLearner(change: LearnerChange): Promise<ChangeOutcome | null> {
    const earlier = queuedLearner(change.learner_id);
    const outcome = await save("learner", change.learner_id, change);
    // The form is still open and says why. What waited before has to stay.
    if (outcome?.state === "refused" && !earlier) await discard(outcome.change.id);
    return outcome;
  }

  /** Payments received here that the server does not have yet, newest first. */
  const newPayments = computed<PaymentQueued[]>(() =>
    (changes.value.filter(change => change.kind === "payment") as PaymentQueued[]).toReversed());

  /** Keeps a payment until the server has it. Without internet its receipt gets a number set aside for this device. */
  async function savePayment({ payment, body }: PaymentChange, today: string): Promise<ChangeOutcome | null> {
    if (starting) await starting;
    if (!queue) return null;
    const number = online.value && navigator.onLine
      ? null
      : await receipts?.take(body.institution_id, today) ?? null;
    await countReceipts();
    const outcome = await save("payment", body.request_id, {
      payment: { ...payment, receipt_number: number ?? "" },
      body: number
        ? { ...body, receipt_number: number }
        : body,
    });
    if (outcome?.state === "refused") await discard(outcome.change.id);
    return outcome;
  }

  /** Learners and what they owe, as this device knows it, less the money that waits here. */
  async function balances(institutionId: string): Promise<DeviceBalance[]> {
    const store = await getStore();
    const pack = store && vault
      ? await createAnswers(store, vault).findPack("fees", institutionId).catch(() => undefined)
      : undefined;
    const waitingFor = new Map<string, number>();
    for (const { payload: { body } } of newPayments.value) {
      waitingFor.set(body.learner_id, (waitingFor.get(body.learner_id) ?? 0) + body.amount_minor);
    }
    return [
      ...newLearners.value.filter(({ payload }) => payload.learner.institution_id === institutionId).map(({ payload, madeAt }) => ({
        id: payload.learner.id,
        name: learnerFullName(payload.learner),
        admission_number: payload.learner.admission_number,
        class_name: payload.learner.current_enrolment?.class_name ?? null,
        owed_minor: 0,
        credit_minor: 0,
        as_of: madeAt,
      })),
      ...pack?.learners.map(learner => ({ ...learner, as_of: pack.as_of })) ?? [],
    ].map(learner => ({
      ...learner,
      ...balanceAfter(learner, waitingFor.get(learner.id) ?? 0),
    }));
  }

  async function countReceipts() {
    const own = receipts;
    receiptsLeft.value = own
      ? Object.fromEntries(await Promise.all(own.schools().map(async id => [id, await own.left(id)] as const)))
      : {};
  }

  /** Sets receipt numbers aside for this device, or adds to them. Needs a connection. */
  async function reserveReceipts(institutionId: string) {
    const own = receipts;
    if (!own) return null;
    const answer = await $fetch<{ data: HeldReceipts }>("/api/fees/receipts/reserve", {
      method: "POST",
      body: own.request(institutionId),
      timeout: 20_000,
    });
    await own.fill(answer.data);
    await countReceipts();
    return answer;
  }

  /** Gives unused numbers back. They are never used again, so the school can explain the gap. */
  async function releaseReceipts(institutionId: string) {
    const own = receipts;
    if (!own) return null;
    const answer = await $fetch<{ data: { released: number } }>("/api/fees/receipts/release", {
      method: "POST",
      body: own.request(institutionId),
      timeout: 20_000,
    });
    await own.stop(institutionId);
    await countReceipts();
    return answer;
  }

  async function discard(id: string) {
    await queue?.discard(id);
    await readChanges();
  }

  async function resolve(id: string, payload: unknown) {
    await queue?.resolve(id, payload);
    await send();
  }

  /** Loads what offline pages need onto the device: registers, marks and balances at most every quarter of an hour. */
  async function loadPack(institutionId: string, timezone?: string) {
    const store = await getStore();
    if (!store || !vault || !online.value || openedOffline.value) return;
    if (timezone) void loadLists(institutionId, timezone);
    if (Date.now() - (packLoadedAt.get(institutionId) ?? 0) < PACK_AGE_MS) return;
    packLoadedAt.set(institutionId, Date.now());
    const user = session.value?.user;
    const load = async <K extends keyof Packs>(module: K) => {
      const { data } = await $fetch<{ data: Packs[K] }>(`/api/${module}/offline`, {
        query: { institution_id: institutionId },
      });
      if (vault) await createAnswers(store, vault).keepPack(module, data);
    };
    if (receivesPayments(user) && receipts?.uses(institutionId)) void reserveReceipts(institutionId).catch(() => undefined);
    const loaded = await Promise.allSettled([
      ...(takesRegisters(user)
        ? [
            load("attendance"),
          ]
        : []),
      ...(entersMarks(user)
        ? [
            load("assessment"),
          ]
        : []),
      ...(receivesPayments(user)
        ? [
            loadPages("fees", institutionId),
          ]
        : []),
    ]);
    if (loaded.some(({ status }) => status === "rejected")) packLoadedAt.delete(institutionId);
  }

  /** Learners and balances come in parts, so a big school does not have to answer everything at once. */
  async function loadPages(module: "learners" | "fees", institutionId: string) {
    const owner = vault?.owner;
    const answers = createAnswers((await getStore())!, vault);
    const load = async (after?: string) => (await $fetch<{ data: Packs["learners"] | Packs["fees"] }>(`/api/${module}/offline`, {
      query: { institution_id: institutionId, after },
    })).data;
    const pack = await load();
    const learners: unknown[] = [...pack.learners];
    let { next } = pack;
    while (next) {
      const page = await load(next);
      learners.push(...page.learners);
      next = page.next;
    }
    // Somebody else may have signed in while it loaded.
    if (owner && vault?.owner === owner) await answers.keepPack(module, { ...pack, next: null, learners } as Packs[typeof module]);
  }

  /** Lists those pages ask for by themselves. Asking is enough: `plugins/device.client.ts` keeps the answers. */
  async function loadLists(institutionId: string, timezone: string) {
    if (Date.now() - (listsLoadedAt.get(institutionId) ?? 0) < LISTS_AGE_MS) return;
    listsLoadedAt.set(institutionId, Date.now());
    const user = session.value?.user;
    const week = weekStart(localDate(timezone));
    const requests: [path: string, query?: Record<string, string>][] = [
      ...(entersMarks(user)
        ? [
            ["/api/assessment/setup"] as [string],
          ]
        : []),
      ...(mayOne(user, ["academics.view"])
        ? [
            ["/api/academics/years"] as [string],
            ["/api/academics/classes"] as [string],
            ["/api/academics/courses"] as [string],
            ["/api/academics/levels"] as [string],
            [
              "/api/schedule/week",
              { date: week },
            ] as [string, Record<string, string>],
            [
              "/api/schedule/week",
              {
                date: addDays(week, 7),
              },
            ] as [string, Record<string, string>],
          ]
        : []),
      ...(seesLearners(user)
        ? [
            ["/api/learners/houses"] as [string],
          ]
        : []),
      ...(receivesPayments(user)
        ? [
            ["/api/fees/invoice-design"] as [string],
            // The newest ones, asked for like the Payments page does, so it finds this answer.
            [
              "/api/fees/payments",
              {
                page: "1",
                page_size: String(LIST_CHUNK),
              },
            ] as [string, Record<string, string>],
          ]
        : []),
    ];
    const loaded = await Promise.allSettled([
      ...requests.map(([path, query]) =>
        $fetch(path, {
          query: { institution_id: institutionId, ...query },
        })),
      ...(seesLearners(user)
        ? [
            loadPages("learners", institutionId),
          ]
        : []),
    ]);
    if (loaded.some(({ status }) => status === "rejected")) listsLoadedAt.delete(institutionId);
  }

  /** A record the server does not have yet, also when there is a connection: a new learner or mark sheet. */
  async function findUnsent(url: URL): Promise<unknown> {
    const admission = queuedAdmission(learnerIdIn(url) ?? "");
    if (admission) return { data: admission.payload.learner };
    const queued = queuedAssessment(markSheetId(url) ?? "");
    const store = queued && await getStore();
    const sheet = store && vault
      ? await createAnswers(store, vault).newSheet(queued.payload.assessment).catch(() => null)
      : null;
    return sheet
      ? { data: sheet }
      : undefined;
  }

  async function findAnswer(url: URL): Promise<unknown> {
    const store = isKept(url)
      ? await getStore()
      : null;
    return store
      ? createAnswers(store, vault).find(url).catch(() => undefined)
      : undefined;
  }

  async function keepAnswer(url: URL, answer: unknown) {
    const store = isKept(url)
      ? await getStore()
      : null;
    // Keeping it is extra: the page has its answer.
    if (store) await createAnswers(store, vault).keep(url, answer).catch(() => undefined);
  }

  async function people(): Promise<DevicePerson[]> {
    const store = await getStore();
    return store
      ? (await listPeople(store)).filter(person => person.byPin)
      : [];
  }

  /** False when this device is not open, so nothing was changed. */
  async function changePin(pin: string | null): Promise<boolean> {
    const store = await getStore();
    if (!store || !vault) return false;
    if (pin === null) await removePin(store, vault.owner);
    else await setPin(store, vault, pin);
    hasPin.value = pin !== null;
    return true;
  }

  /** The school blocked this account: nothing of it stays here, also not what was never sent. */
  async function removePerson(id: string) {
    const store = await getStore();
    await store?.forget(id);
    if (vault?.owner !== id) return;
    lock();
    available.value = false;
  }

  /** Removes everything of this person from this device. */
  async function forgetDevice() {
    const store = await getStore();
    const owner = vault?.owner ?? session.value?.user?.id;
    if (!store || !owner) return;
    const user = session.value?.user;
    // Without a connection the numbers stay listed as set aside for this device.
    if (online.value) await Promise.allSettled(receipts?.schools().map(releaseReceipts) ?? []);
    await store.forget(owner);
    lock();
    available.value = false;
    if (user && online.value) await start(user);
  }

  /** After signing out: without a PIN nothing here can be opened again, so only unsent changes stay. */
  async function leaveDevice() {
    const store = await getStore();
    if (store && vault && !hasPin.value) {
      const { owner } = vault;
      if (changes.value.length === 0) {
        await store.forget(owner);
      }
      else {
        const answers = await store.list("answers", owner);
        await store.write(answers.map(({ key }) => ({
          type: "remove",
          collection: "answers",
          owner,
          key,
        })));
      }
    }
    lock();
  }

  return {
    online,
    sending: readonly(sending),
    changes: computed<QueuedChange[]>(() => changes.value),
    waiting,
    attention,
    needsSignIn: readonly(needsSignIn),
    needsPin: readonly(needsPin),
    lockedChanges: readonly(lockedChanges),
    hasPin: readonly(hasPin),
    openedOffline: readonly(openedOffline),
    available: readonly(available),
    start,
    lock,
    unlock,
    send,
    checkConnection,
    saveRegister,
    queuedRegister,
    saveMarks,
    queuedMarks,
    saveAssessment,
    queuedAssessment,
    newAssessments,
    saveAdmission,
    queuedAdmission,
    newLearners,
    saveLearner,
    queuedLearner,
    withUnsent,
    savePayment,
    newPayments,
    sentPayments,
    balances,
    receiptsLeft: readonly(receiptsLeft),
    reserveReceipts,
    releaseReceipts,
    discard,
    resolve,
    loadPack,
    findUnsent,
    findAnswer,
    keepAnswer,
    people,
    changePin,
    removePerson,
    forgetDevice,
    leaveDevice,
  };
}
