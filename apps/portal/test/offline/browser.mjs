import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

export const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function browserPath() {
  const found = [
    process.env.BROWSER_PATH,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find(path => path && existsSync(path));
  if (!found) throw new Error("No Edge or Chrome found. Set BROWSER_PATH to one.");
  return found;
}

/** A real browser without a window, driven over its debugging connection. */
export async function openBrowser(origin, port) {
  const folder = mkdtempSync(join(tmpdir(), "athena-offline-"));
  const program = spawn(browserPath(), [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${folder}`,
    "--no-first-run",
    "--window-size=1280,900",
    "about:blank",
  ], { stdio: "ignore" });

  let target;
  for (let tries = 0; tries < 80 && !target; tries++) {
    await pause(250);
    target = await fetch(`http://127.0.0.1:${port}/json`)
      .then(answer => answer.json())
      .then(list => list.find(item => item.type === "page"), () => undefined);
  }
  if (!target) throw new Error("The browser did not start");

  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => {
    socket.onopen = resolve;
  });
  const waiting = new Map();
  const problems = new Set();
  const said = new Set();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    }
    else if (message.method === "Runtime.exceptionThrown") {
      const { exception, text } = message.params.exceptionDetails;
      problems.add((exception?.description ?? text).slice(0, 300));
    }
    else if (message.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(message.params.type)) {
      said.add(message.params.args.map(item => item.value ?? item.description).join(" ").slice(0, 300));
    }
  };
  const command = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++last;
    waiting.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await command("Runtime.enable");
  await command("Page.enable");
  await command("Network.enable");

  /** Runs code in the page. */
  async function run(code) {
    const answer = await command("Runtime.evaluate", {
      expression: `(async()=>{${code}})()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (answer.exceptionDetails) {
      throw new Error(answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text);
    }
    return answer.result.value;
  }
  const text = () => run("return document.body.innerText");
  /** Waits until the page says something. */
  async function sees(words, seconds = 10) {
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) {
      if ((await text().catch(() => "")).includes(words)) return true;
      await pause(150);
    }
    return false;
  }
  async function open(path) {
    await command("Page.navigate", { url: origin + path });
    await pause(300);
  }
  /** The last visible one with this label, so a dialog's button comes before the page's. */
  async function click(label, seconds = 8) {
    const wanted = JSON.stringify(label);
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) {
      const clicked = await run(`
        const found = [...document.querySelectorAll("button, a, label, [data-slot=label], [role=menuitem], [role=option], [role=tab]")]
          .filter(item => item.offsetParent && !item.disabled
            && ((item.innerText || item.textContent).trim() === ${wanted} || item.getAttribute("aria-label") === ${wanted}));
        const item = found.at(-1);
        if (!item) return false;
        // As with a real press, the field somebody was typing in is left first.
        document.activeElement?.blur?.();
        await new Promise(next => setTimeout(next, 30));
        item.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerType: "mouse" }));
        item.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, pointerType: "mouse" }));
        item.click();
        return true;`).catch(() => false);
      if (clicked) {
        await pause(350);
        return;
      }
      await pause(150);
    }
    throw new Error(`Nothing to click called "${label}"`);
  }
  /** Types into the field with this label in the open dialog or page. */
  async function fill(label, value) {
    const found = await run(`
      const label = [...document.querySelectorAll("label")].filter(item => item.offsetParent)
        .findLast(item => item.innerText.replace("*", "").trim() === ${JSON.stringify(label)});
      const field = label && document.getElementById(label.htmlFor);
      if (!field) return false;
      field.focus();
      field.select?.();
      return true;`);
    if (!found) throw new Error(`No field called "${label}"`);
    await command("Input.insertText", { text: value });
    await pause(150);
  }
  /** Types a PIN into the boxes that start at `index`. */
  async function typePin(pin, index = 0) {
    const focus = () => run(`
      const box = [...document.querySelectorAll("input")].filter((item) => {
        const { width } = item.getBoundingClientRect();
        return width > 20 && width < 60;
      })[${index}];
      box?.focus();
      return Boolean(box);`);
    for (let tries = 0; !await focus(); tries++) {
      if (tries === 40) throw new Error("No boxes for a PIN");
      await pause(150);
    }
    for (const digit of pin) {
      await command("Input.insertText", { text: digit });
      await pause(50);
    }
  }
  async function picture(file) {
    const { data } = await command("Page.captureScreenshot", { format: "png" });
    writeFileSync(file, Buffer.from(data, "base64"));
  }
  async function close() {
    const ended = new Promise(resolve => program.once("exit", resolve));
    await command("Browser.close").catch(() => undefined);
    await Promise.race([
      ended,
      pause(3000),
    ]);
    program.kill();
    await pause(300);
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
    }
    catch {
      // Windows may hold a file a little longer; the system clears its own folder.
    }
  }
  return {
    problems,
    said,
    run,
    text,
    sees,
    open,
    click,
    fill,
    typePin,
    picture,
    close,
    command,
  };
}
