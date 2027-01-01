import { Buffer } from "node:buffer";
import { realpathSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { id, madeUp } from "./madeUp.mjs";

/**
 * Stand-ins for the tenant, identity, academic and notification services, in memory. They keep the two promises
 * the real ones make to a device: a change counts once, however often it arrives, and an old version is refused.
 */
const nuxt = realpathSync(fileURLToPath(new URL("../../node_modules/nuxt/package.json", import.meta.url)));
const { createJiti } = createRequire(nuxt)("jiti");
const contracts = await createJiti(import.meta.url).import(fileURLToPath(new URL("../../../../packages/contracts/src/index.ts", import.meta.url)));

export const SCHOOL = id(90);
const TENANT = id(80);
export const LEARNER = id(1);
export const GUARDIAN = id(21);
const DAY_MS = 86_400_000;
const today = new Date().toISOString().slice(0, 10);
const day = distance => new Date(Date.parse(today) + distance * DAY_MS).toISOString().slice(0, 10);

const user = {
  id: id(99),
  email: "staff@akoma.localhost",
  name: "Yaa Asantewaa",
  role: "institution_admin",
  permissions: contracts.permissionSchema.options,
  tenant_id: TENANT,
};

function learner(n, first_name, last_name) {
  const place = {
    academic_year_id: id(700),
    class_group_id: id(700),
    class_name: "Basic 4 Gold",
    education_level_id: id(700),
    level_name: "Basic 4",
  };
  return {
    ...madeUp(contracts.learnerSchema),
    id: id(n),
    institution_id: SCHOOL,
    admission_number: `ALC-26-000${n}`,
    first_name,
    last_name,
    middle_name: null,
    preferred_name: null,
    status: "active",
    left_on: null,
    photo_version: null,
    version: 1,
    health: { medical_notes: "Asthma", special_needs: null },
    current_enrolment: {
      id: id(200 + n),
      ...place,
    },
    enrolments: [],
    guardians: [
      {
        ...madeUp(contracts.learnerSchema.shape.guardians)[0],
        guardian: {
          ...madeUp(contracts.learnerSchema.shape.guardians)[0].guardian,
          id: id(20 + n),
          title: null,
          email: null,
          alt_phone: null,
          first_name: "Akua",
          last_name,
          occupation: "Trader",
          address: "Accra",
        },
      },
    ],
  };
}

export function createServices() {
  const learners = new Map([
    learner(1, "Ama", "Mensah"),
    learner(2, "Kofi", "Boateng"),
  ].map(item => [item.id, item]));
  const attendance = {
    institution_id: SCHOOL,
    sessions: ["daily"],
    edit_window_days: 3,
    can_manage: false,
    year: {
      id: id(700),
      name: "2026/2027",
      status: "active",
    },
    days: Array.from({ length: 15 }, (_, index) => ({
      date: day(index - 7),
      closure: null,
      period: null,
    })),
    classes: [
      {
        class_group_id: id(700),
        name: "Basic 4 Gold",
        code: "B4G",
        level_name: "Basic 4",
        learners: [
          ...learners.values(),
        ].map(item => ({
          learner_id: item.id,
          admission_number: item.admission_number,
          first_name: item.first_name,
          middle_name: null,
          last_name: item.last_name,
          preferred_name: null,
          sex: null,
          learner_status: "active",
          enrolled_on: "2026-09-01",
          left_on: null,
        })),
      },
    ],
    registers: [],
    absences: [],
  };
  const applied = new Set();
  const step = {
    approver: "manager",
    position_id: null,
    role_id: null,
    system_role: null,
    user_id: null,
    min_amount_minor: null,
    label: null,
  };
  const requestType = {
    id: id(43),
    institution_id: SCHOOL,
    name: "Transport",
    description: "Buses and drivers",
    asks_amount: true,
    active: true,
    steps: [
      step,
      {
        ...step,
        approver: "position",
        position_id: id(40),
        label: "Head teacher",
        min_amount_minor: 50_000,
      },
    ],
  };
  /** What a test looks at and changes. */
  const control = {
    /** Changes that were carried out, in order. */
    received: [],
    repeated: 0,
    reports: [],
    unknown: new Set(),
    learners,
    loseNextAnswer: false,
    refuseNext: null,
    cleared: false,
    layout: null,
    requests: [],
    /** What the school has switched on. */
    modules: [...contracts.moduleKeySchema.options],
    healthApproved: false,
  };

  const error = (status, statusText) => ({
    status,
    body: {
      error: true,
      status,
      statusText,
      message: statusText,
      data: {},
    },
  });
  const ok = body => ({ status: 200, body });

  /** Carries out a change once. */
  function change(name, input, work) {
    if (control.refuseNext) {
      const code = control.refuseNext;
      control.refuseNext = null;
      return error(409, code);
    }
    const key = input.change?.id ?? input.change_id;
    const again = key !== undefined && applied.has(key);
    if (again) {
      control.repeated++;
    }
    else {
      const problem = work();
      if (problem) return problem;
      if (key) applied.add(key);
      control.received.push(name);
    }
    return { again };
  }

  function answerRegister(input) {
    const key = { class_group_id: input.class_group_id, date: input.date ?? today, session: "daily" };
    return contracts.registerFromPack(attendance, key, today);
  }

  function saveRegister(input) {
    const result = change("register", input, () => {
      let register = attendance.registers.find(item => item.class_group_id === input.class_group_id && item.date === input.date);
      if ((register?.version ?? 0) !== input.version) return error(409, "REGISTER_CHANGED");
      if (!register) {
        register = {
          class_group_id: input.class_group_id,
          date: input.date,
          session: "daily",
          register_id: id(70),
          version: 0,
          taken_by: user.id,
        };
        attendance.registers.push(register);
      }
      Object.assign(register, {
        version: register.version + 1,
        status: input.submit
          ? "submitted"
          : "draft",
        submitted_by: null,
        submitted_at: null,
        updated_at: new Date().toISOString(),
        marks: input.marks.map(mark => ({
          reason: null,
          minutes_late: null,
          note: null,
          ...mark,
        })),
      });
      return null;
    });
    return result.body
      ? result
      : ok({
          data: answerRegister(input),
          notices: [],
          repeated: result.again,
        });
  }

  function changeLearner(path, method, input, bytes) {
    const [, learnerId, rest = ""] = /learners\/([\da-f-]{36})\/?(.*)$/.exec(path);
    const item = learners.get(learnerId);
    if (!item) return error(404, "LEARNER_NOT_FOUND");
    const kind = rest.split("/")[0] || "details";
    const result = change(`${method} ${kind}`, input, () => {
      if (kind === "status") item.status = input.status;
      if (kind === "enrolments") item.current_enrolment = { ...item.current_enrolment, class_group_id: input.class_group_id, class_name: "Social Studies" };
      if (kind === "photo") item.photo_version = String(bytes);
      if (kind === "details") {
        if (input.version !== item.version) return error(409, "LEARNER_CHANGED");
        const { change: _change, actor_user_id: _actor, tenant_id: _tenant, ...fields } = input;
        Object.assign(item, fields, { version: item.version + 1 });
      }
      if (kind === "guardians" && method === "POST") {
        item.guardians.push({
          ...item.guardians[0],
          ...input,
          is_primary: false,
          guardian: {
            ...item.guardians[0].guardian,
            ...input.guardian,
            id: id(300 + item.guardians.length),
          },
        });
      }
      if (kind === "guardians" && method === "PUT") {
        const link = item.guardians.find(entry => rest.endsWith(entry.guardian.id));
        const now = contracts.guardianDetails(link);
        if (input.base && contracts.GUARDIAN_DETAILS.some(field => (input.base[field] ?? null) !== (now[field] ?? null))) {
          return error(409, "GUARDIAN_CHANGED");
        }
        const { guardian, base: _base, change: _change, actor_user_id: _actor, tenant_id: _tenant, ...flags } = input;
        Object.assign(link, flags);
        Object.assign(link.guardian, guardian);
      }
      if (kind === "guardians" && method === "DELETE") {
        item.guardians = item.guardians.filter(entry => !rest.endsWith(entry.guardian.id));
      }
      return null;
    });
    if (result.body) return result;
    return ok(kind === "photo"
      ? {
          data: { photo_version: item.photo_version },
        }
      : { data: item, repeated: result.again });
  }

  const schoolData = {
    "/institutions": () => ({
      data: [
        {
          ...madeUp(contracts.institutionSchema),
          id: SCHOOL,
          name: "Akoma Basic",
          code: "AKB",
          country_code: "GH",
          locale: "en",
          status: "active",
          campuses: [],
          modules: control.modules,
          blocked_modules: [],
        },
      ],
    }),
    "/academic/years": () => ({
      data: madeUp(contracts.academicYearListResponseSchema).data.slice(0, 1).map(year => ({
        ...year,
        name: "2026/2027",
        status: "active",
        starts_on: "2026-09-01",
        ends_on: "2027-07-31",
      })),
    }),
    "/academic/classes": () => ({
      data: madeUp(contracts.classGroupListResponseSchema).data.map(item => ({
        ...item,
        academic_year_id: id(700),
        status: "active",
      })),
    }),
    "/academic/levels": () => madeUp(contracts.educationLevelListResponseSchema),
    "/academic/courses": () => madeUp(contracts.courseListResponseSchema),
    "/academic/programmes": () => madeUp(contracts.programmeListResponseSchema),
    "/academic/organisation/positions": () => ({ data: [] }),
    "/student/houses": () => madeUp(contracts.houseListResponseSchema),
    "/student/offline": query => ({
      data: {
        institution_id: SCHOOL,
        every_learner: true,
        next: null,
        classes: [],
        learners: [
          ...learners.values(),
        ].map(({ health, ...item }) => (query.health === "true"
          ? { ...item, health }
          : item)),
      },
    }),
    "/schedule/day": () => madeUp(contracts.schoolDayResponseSchema),
    "/schedule/week": () => madeUp(contracts.scheduleWeekResponseSchema),
    "/communication/announcements": () => ({ data: [] }),
    "/assessment/setup": () => madeUp(contracts.assessmentSetupResponseSchema),
    "/assessment/offline": () => ({
      data: {
        institution_id: SCHOOL,
        academic_period_id: null,
        learners: [],
        classes: [],
        sheets: [],
      },
    }),
    "/billing/overview": () => madeUp(contracts.billingOverviewResponseSchema),
    "/billing/summary": () => madeUp(contracts.billingSummaryResponseSchema),
    "/billing/fees": () => madeUp(contracts.feeStructureListResponseSchema),
    "/billing/offline": () => ({
      data: {
        institution_id: SCHOOL,
        currency: "GHS",
        as_of: new Date().toISOString(),
        next: null,
        learners: [],
      },
    }),
    "/account/profile": () => ({
      data: {
        ...madeUp(contracts.accountProfileSchema),
        id: user.id,
        name: user.name,
        role: user.role,
        dashboard_layout: control.layout,
      },
    }),
    "/requests": () => ({ data: control.requests }),
    "/requests/setup": () => ({
      data: {
        types: [requestType],
        choices: {
          positions: [
            {
              id: id(40),
              title: "Head teacher",
            },
          ],
          roles: [
            {
              id: id(41),
              name: "Buyer",
            },
          ],
          people: [
            {
              id: id(42),
              name: "Kofi Boateng",
            },
          ],
        },
      },
    }),
    "/people/birthdays": query => ({
      data: [
        {
          kind: "staff",
          id: user.id,
          name: user.name,
          date: query.from,
        },
      ],
    }),
    "/student/learners/birthdays": query => ({
      data: [
        {
          kind: "learner",
          id: LEARNER,
          name: "Ama Mensah",
          date: query.to,
          turns: 10,
          class_name: "Basic 4 Gold",
          photo_version: null,
        },
      ],
    }),
    "/people/devices": () => madeUp(contracts.memberDeviceListResponseSchema),
    "/people/devices/refused": () => madeUp(contracts.refusedChangeListResponseSchema),
    "/attendance/offline": () => ({ data: attendance }),
    "/attendance/day": query => ({
      data: contracts.dayFromPack(attendance, query.date ?? today, today),
    }),
    "/attendance/register": query => ({
      data: answerRegister(query),
    }),
    "/family/learners": () => ({ data: [] }),
    "/student/family/learners": () => ({ data: [] }),
  };

  function identity(path, method, input) {
    const expires_at = new Date(Date.now() + DAY_MS).toISOString();
    if (path.includes("/tenants/resolve")) {
      return ok({
        data: {
          id: TENANT,
          slug: "akoma",
          name: "Akoma Learning Centre",
          host: "akoma.localhost",
        },
      });
    }
    if (path.endsWith("/auth/login")) {
      return ok({
        user,
        session_id: id(60),
        expires_at,
      });
    }
    if (path.endsWith("/auth/logout")) return ok({ data: null });
    if (path.includes("/auth/session/")) {
      return ok({
        data: {
          id: id(60),
          tenant_id: TENANT,
          user_id: user.id,
          role: user.role,
          permissions: user.permissions,
          institution_ids: null,
          expires_at,
        },
      });
    }
    if (path.endsWith("/account/device")) {
      if (input.wiped === true) control.cleared = false;
      return ok({
        data: { cleared: control.cleared, health_approved: control.healthApproved },
      });
    }
    if (path.endsWith("/devices/check")) {
      return ok({
        data: {
          cleared: control.cleared
            ? input.user_ids
            : [],
        },
      });
    }
    if (/\/account\/refused(?:-settled)?$/.test(path)) {
      control.reports.push(path.endsWith("settled")
        ? input.outcome
        : input.code);
      return ok({ ok: true });
    }
    return null;
  }

  function answer(path, method, input, bytes) {
    const known = identity(path, method, input);
    if (known) return known;
    if (path.endsWith("/account/dashboard")) {
      control.layout = input.layout;
      return ok({ ok: true });
    }
    if (path.endsWith("/internal/v1/requests") && method === "POST") {
      const result = change("request", input, () => {
        control.requests.push({
          ...input,
          type_name: "Transport",
          status: "pending",
          requester_id: user.id,
          requester_name: user.name,
          created_at: new Date().toISOString(),
          steps: [
            {
              sequence: 1,
              approver: "manager",
              label: null,
              system_role: null,
              status: "open",
              approvers: ["Kofi Boateng"],
              decided_by: null,
              decided_at: null,
              comment: null,
            },
          ],
          can_decide: false,
          can_withdraw: true,
        });
        return null;
      });
      return result.body
        ? result
        : ok({
            data: control.requests.at(-1),
            notices: [],
            repeated: result.again,
          });
    }
    if (path.endsWith("/modules") && method === "PUT") {
      control.modules = input.modules;
      return ok({ data: schoolData["/institutions"]().data[0] });
    }
    if (path.endsWith("/attendance/register") && method !== "GET") return saveRegister(input);
    if (/\/student\/learners\/[\da-f-]{36}/.test(path)) {
      if (method !== "GET") return changeLearner(path, method, input, bytes);
      const item = learners.get(path.split("/").at(-1));
      return item
        ? ok({ data: item })
        : null;
    }
    if (path.endsWith("/communication/announcements") && method === "POST") {
      const result = change("announcement", input, () => null);
      return result.body
        ? result
        : ok({
            data: {
              ...madeUp(contracts.announcementSchema),
              ...input,
              institution_id: SCHOOL,
            },
            repeated: result.again,
          });
    }
    const found = method === "GET"
      ? schoolData[path.replace("/internal/v1", "")]
      : undefined;
    return found
      ? ok(found(input))
      : null;
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://services");
    const parts = [];
    for await (const part of request) parts.push(part);
    const raw = Buffer.concat(parts);
    const isJson = request.headers["content-type"]?.includes("json");
    const input = {
      ...Object.fromEntries(url.searchParams),
      ...(isJson && raw.length > 0
        ? JSON.parse(raw.toString())
        : {}),
    };
    const before = control.received.length;
    const found = answer(url.pathname, request.method, input, raw.length);
    if (!found) control.unknown.add(`${request.method} ${url.pathname}`);
    const { status, body } = found ?? error(404, "NOT_FOUND");
    // The change was saved, but nobody hears about it.
    if (control.loseNextAnswer && control.received.length > before) {
      control.loseNextAnswer = false;
      response.destroy();
      return;
    }
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  });
  return { server, control };
}
