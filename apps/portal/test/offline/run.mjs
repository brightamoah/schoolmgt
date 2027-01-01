import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openBrowser, pause } from "./browser.mjs";
import { build, SERVER } from "./build.mjs";
import { createServices, GUARDIAN, LEARNER, SCHOOL } from "./services.mjs";

/**
 * Tries the offline journeys in a real browser: `pnpm test:offline`. It uses a production build, because that is
 * the only one whose files are kept on the device, with made-up data and no database. See
 * `docs/testing/test-strategy.md`.
 */
const HERE = dirname(fileURLToPath(import.meta.url));
const PICTURES = join(HERE, "../../.data/offline-test/pictures");
const PORTS = {
  site: 4300,
  portal: 4301,
  services: 4302,
  browser: 4303,
};
const ORIGIN = `http://offline-test.localhost:${PORTS.site}`;
const PIN = "482915";
const verbose = process.argv.includes("--verbose");
const only = process.argv.find(item => item.startsWith("--only="))?.slice(7);

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
}

/** Stands between the browser and the portal, so the connection can be cut. */
function createConnection() {
  const connection = {
    cut: false,
    busy: 0,
    lastUsed: 0,
    answered: new Set(),
  };
  const open = new Set();
  connection.server = createServer((request, response) => {
    if (connection.cut) {
      request.socket.destroy();
      return;
    }
    connection.busy++;
    response.on("close", () => {
      connection.busy--;
      connection.answered.add(request.url.split("?")[0]);
      connection.lastUsed = Date.now();
    });
    const onward = httpRequest({
      host: "127.0.0.1",
      port: PORTS.portal,
      path: request.url,
      method: request.method,
      headers: request.headers,
    }, (answer) => {
      response.writeHead(answer.statusCode, answer.headers);
      answer.pipe(response);
    });
    onward.on("error", () => request.socket.destroy());
    request.pipe(onward);
  });
  connection.server.on("connection", (socket) => {
    open.add(socket);
    socket.on("close", () => open.delete(socket));
  });
  connection.drop = () => {
    connection.cut = true;
    for (const socket of open) socket.destroy();
  };
  connection.restore = () => {
    connection.cut = false;
  };
  /** These were answered, and nothing else was asked for a moment. */
  connection.isReady = paths => paths.every(path => connection.answered.has(path))
    && connection.busy === 0 && Date.now() - connection.lastUsed > 600;
  return connection;
}

function startPortal() {
  // Not a secret: it only protects this test's own made-up session.
  const word = "offline-test-only-".repeat(3);
  const services = `http://127.0.0.1:${PORTS.services}`;
  return spawn(process.execPath, ["--import", pathToFileURL(join(HERE, "bindings.mjs")).href, SERVER], {
    stdio: [
      "ignore",
      "ignore",
      verbose
        ? "inherit"
        : "ignore",
    ],
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: String(PORTS.portal),
      OFFLINE_TEST_SERVICES: services,
      NUXT_SESSION_COOKIE_SECURE: "false",
      NUXT_APP_SECRET: word,
      NUXT_INTERNAL_SERVICE_TOKEN: word,
      ...Object.fromEntries([
        "TENANT",
        "IDENTITY",
        "ACADEMIC",
        "NOTIFICATION",
        "TRANSLATION",
      ]
        .map(name => [`NUXT_${name}_SERVICE_URL`, services])),
    },
  });
}

async function until(test, what, seconds = 12) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    if (await test()) return;
    await pause(150);
  }
  throw new Error(`Never happened: ${what}`);
}
function expect(condition, what) {
  if (!condition) throw new Error(`Not true: ${what}`);
}

function createJourneys({ browser, control, connection }) {
  const { sees, click, fill, run, typePin } = browser;
  const open = async (path) => {
    connection.answered.clear();
    connection.lastUsed = Date.now();
    await browser.open(path);
    if (connection.cut) return;
    const downloads = path.startsWith("/auth/")
      ? []
      : ["/api/learners/offline", "/api/attendance/offline"];
    await until(() => connection.isReady(downloads), "the page loads and the device gets its data", 25);
  };
  const profile = `/learners/${LEARNER}`;
  const see = async (words, seconds) => expect(await sees(words, seconds), `the page says "${words}"`);
  const arrived = (name, times = 1) => until(
    () => control.received.filter(item => item === name).length === times,
    `"${name}" arrives ${times} time(s); arrived: ${control.received.join(", ") || "nothing"}`,
  );
  const reconnect = async () => {
    connection.restore();
    await run("window.dispatchEvent(new Event('online'))");
  };
  const count = store => run(`
    const names = (await indexedDB.databases()).map(item => item.name);
    let total = 0;
    for (const name of names) {
      const database = await new Promise((resolve) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
      });
      if (database.objectStoreNames.contains(${JSON.stringify(store)})) {
        total += await new Promise((resolve) => {
          const request = database.transaction(${JSON.stringify(store)}).objectStore(${JSON.stringify(store)}).count();
          request.onsuccess = () => resolve(request.result);
        });
      }
      database.close();
    }
    return total;`);

  return {
    see,
    arrived,
    reconnect,
    count,
    profile,
    open,
    click,
    fill,
    run,
    typePin,
    sees,
    control,
    connection,
    browser,
  };
}

const journeys = [
  [
    "prepares the device and sets a PIN",
    async ({ open, see, run, click, typePin }) => {
      await open("/auth/login");
      await see("Sign in");
      const status = await run(`return (await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "staff@akoma.localhost", password: "offline-test-only" }),
    })).status`);
      expect(status === 200, `signing in works, got ${status}`);
      await open("/settings/offline");
      await click("Set a PIN");
      await pause(400);
      await typePin(PIN);
      await typePin(PIN, PIN.length);
      await click("Save PIN");
      await see("A PIN is set");
      await until(() => run("return !!(await caches.match('/offline-ready'))"), "the app's files are on the device", 25);
    },
  ],

  [
    "sends a register once, also when the answer is lost",
    async ({ open, see, click, connection, control, reconnect, arrived }) => {
      await open("/attendance");
      await see("Basic 4 Gold");
      connection.drop();
      await click("Take register");
      await click("All present");
      await click("Submit register");
      await click("Submit register");
      await see("Saved on this device");
      control.loseNextAnswer = true;
      await reconnect();
      await arrived("register");
      // It asks again by itself after a while; this is the same as the connection returning once more.
      await pause(1000);
      await see("Saved on this device");
      await reconnect();
      await until(() => control.repeated > 0, "the device asks again after the lost answer");
      expect(control.received.filter(item => item === "register").length === 1, "the register counts once");
    },
  ],

  [
    "changes a guardian without internet",
    async ({ open, see, click, fill, connection, control, reconnect, arrived, profile }) => {
      await open(`${profile}?tab=guardians`);
      await see("Akua Mensah");
      connection.drop();
      await click("Edit guardian");
      await fill("Occupation", "Teacher");
      await click("Save changes");
      await click("Save changes");
      await see("Not at the school yet");
      expect(control.received.every(item => !item.includes("guardians")), "nothing is sent yet");
      await reconnect();
      await arrived("PUT guardians");
      const { guardian } = control.learners.get(LEARNER).guardians[0];
      expect(guardian.occupation === "Teacher", "the school has the new occupation");
    },
  ],

  [
    "lets a person choose when a colleague changed the same detail",
    async ({ open, see, click, fill, connection, control, reconnect, arrived, profile }) => {
      await open(`${profile}?tab=guardians`);
      await see("Akua Mensah");
      connection.drop();
      await click("Edit guardian");
      await fill("Occupation", "Nurse");
      await click("Save changes");
      await click("Save changes");
      await see("Not at the school yet");
      const link = control.learners.get(LEARNER).guardians.find(item => item.guardian.id === GUARDIAN);
      link.guardian.occupation = "Baker";
      link.guardian.address = "Kumasi";
      await reconnect();
      await see("Someone else changed the same details of this guardian.");
      expect(link.guardian.occupation === "Baker", "nothing is overwritten silently");
      await click("Choose");
      await click("Yours");
      await click("Save choices");
      await arrived("PUT guardians", 2);
      expect(link.guardian.occupation === "Nurse" && link.guardian.address === "Kumasi", "both people's work is kept");
    },
  ],

  [
    "keeps a new announcement, and says why the school refused it",
    async ({ open, see, click, fill, connection, control, reconnect, arrived }) => {
      await open("/announcements");
      await see("No announcements");
      connection.drop();
      await click("New announcement");
      await fill("Title", "Sports day");
      await fill("Message", "Bring water.");
      await click("Publish");
      await see("Not at the school yet");
      control.refuseNext = "CLASS_ARCHIVED";
      await reconnect();
      await see("Not accepted");
      await until(() => control.reports.includes("CLASS_ARCHIVED"), "the school hears that a change was refused");
      await click("Edit announcement");
      await click("Publish");
      await arrived("announcement");
      await until(() => control.reports.includes("sent"), "the school hears that it was settled");
    },
  ],

  [
    "sends a request that was written without internet",
    async ({ open, see, click, fill, connection, control, reconnect, arrived }) => {
      await open("/requests");
      await see("You have not asked for anything yet");
      connection.drop();
      await click("New request");
      await fill("What do you ask for?", "Bus for the museum trip");
      await fill("Amount", "650");
      await click("Send");
      await see("Not at the school yet");
      control.loseNextAnswer = true;
      await reconnect();
      await arrived("request");
      await pause(1000);
      await reconnect();
      await until(() => control.repeated > 1, "the device asks again after the lost answer");
      expect(control.requests.length === 1, "the request is there once");
      await see("Bus for the museum trip");
    },
  ],
  [
    "opens again with the PIN, without internet",
    async ({ open, see, sees, connection, typePin, reconnect, profile }) => {
      await open(profile);
      await see("Ama Mensah");
      connection.drop();
      await open("/learners");
      await see("Open without internet", 15);
      await typePin(PIN);
      await see("Kofi Boateng", 15);
      await open(profile);
      if (await sees("Open without internet", 3)) await typePin(PIN);
      await see("Ama Mensah", 15);
      expect(!(await sees("Asthma", 1)), "health notes are not on a device nobody approved");
      await reconnect();
    },
  ],

  [
    "keeps health notes only while an administrator allows it",
    async ({ open, see, sees, control, connection, typePin, profile }) => {
      for (const allowed of [true, false]) {
        control.healthApproved = allowed;
        connection.restore();
        await open("/dashboard");
        connection.drop();
        await open(profile);
        await see("Open without internet");
        await typePin(PIN);
        await see("Ama Mensah");
        expect(await sees("Asthma", 2) === allowed, `health notes are ${allowed
          ? ""
          : "not "}on the device`);
      }
    },
  ],

  [
    "closes a part of the system the school switched off",
    async ({ open, see, sees, run, control }) => {
      const switchTo = async (modules) => {
        const status = await run(`return (await fetch("/api/admin/institutions/${SCHOOL}/modules", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ modules: ${JSON.stringify(modules)} }),
        })).status`);
        expect(status === 200, `modules can be changed, got ${status}`);
      };
      const all = control.modules;
      await open("/attendance");
      await see("Basic 4 Gold");
      await switchTo(all.filter(key => key !== "attendance"));
      const answers = await run(`return Promise.all([
        "/api/attendance/register?institution_id=${SCHOOL}&class_group_id=${SCHOOL}&date=2027-01-11",
        "/api/learners/${LEARNER}/attendance",
        "/api/learners/${LEARNER}",
      ].map(async url => (await fetch(url, { headers: { "x-athena-live": "1" } })).status))`);
      expect(answers[0] === 403 && answers[1] === 403, `attendance is closed, also below a learner: ${answers}`);
      expect(answers[2] === 200, "the learner can still be opened");
      await open("/attendance");
      await see("Attendance is switched off");
      expect(!(await sees("Absence requests", 1)), "the menu no longer shows it");
      await switchTo(all);
      await open("/attendance");
      await see("Basic 4 Gold");
    },
  ],
  [
    "removes everything when an administrator clears the device",
    async ({ open, see, control, count, browser }) => {
      await open("/dashboard");
      await until(async () => await count("people") > 0, "somebody's data is on the device");
      control.cleared = true;
      // Clearing ends the session there too.
      await browser.command("Network.clearBrowserCookies");
      await open("/auth/login");
      await see("Sign in");
      await until(async () => await count("people") === 0, "the device is empty");
    },
  ],
];

async function main() {
  const started = Date.now();
  process.env.NODE_ENV = "production";
  console.log("Building the portal, unless nothing changed…");
  const built = await build();
  console.log(built
    ? `Built in ${Math.round((Date.now() - started) / 1000)} s`
    : "The last build is up to date");
  mkdirSync(PICTURES, { recursive: true });

  const { server, control } = createServices();
  const connection = createConnection();
  let portal;
  let browser;
  let failed = 0;
  try {
    await listen(server, PORTS.services);
    await listen(connection.server, PORTS.site);
    portal = startPortal();
    await until(() => fetch(`http://127.0.0.1:${PORTS.portal}/api/health`).then(answer => answer.ok, () => false), "the portal starts", 30);
    browser = await openBrowser(ORIGIN, PORTS.browser);
    const tools = createJourneys({ browser, control, connection });
    for (const [index, [name, journey]] of journeys.entries()) {
      // The first one signs in, which every other one needs.
      if (only && index > 0 && !name.includes(only)) continue;
      const from = Date.now();
      try {
        connection.restore();
        await journey(tools);
        console.log(`PASS  ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`);
      }
      catch (problem) {
        failed++;
        const picture = join(PICTURES, `${index + 1}.png`);
        await browser.picture(picture).catch(() => undefined);
        console.log(`FAIL  ${name}\n      ${problem.message}\n      Picture: ${picture}`);
        if (index === 0) break;
      }
    }
    for (const problem of browser.problems) console.log(`Page error: ${problem}`);
    if (verbose) {
      for (const line of browser.said) console.log(`Console: ${line}`);
    }
    if (browser.problems.size > 0) failed++;
    if (verbose && control.unknown.size > 0) console.log(`Not answered by the stand-ins: ${[...control.unknown].join(", ")}`);
  }
  finally {
    await browser?.close();
    portal?.kill();
    server.close();
    connection.server.close();
  }
  console.log(failed > 0
    ? `${failed} failed`
    : `All passed in ${Math.round((Date.now() - started) / 1000)} s`);
  process.exit(failed > 0
    ? 1
    : 0);
}

await main();
