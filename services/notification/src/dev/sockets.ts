/**
 * Development only: `worker-mailer` opens its connection with `cloudflare:sockets`, which Node does not have.
 * This offers the same connection over Node's own sockets, so `pnpm dev` can send real email.
 */
import type { Socket as NodeSocket } from "node:net";
import { Buffer } from "node:buffer";
import { registerHooks } from "node:module";
import { connect as connectPlain } from "node:net";
import { resolve } from "node:path";
import { connect as connectSecure } from "node:tls";
import { pathToFileURL } from "node:url";

type Address = { hostname: string; port: number };
type Options = { secureTransport?: "on" | "off" | "starttls" };

/** The part of Cloudflare's `Socket` that the mail library uses. */
function toWorkerSocket(socket: NodeSocket, hostname: string, ready: "connect" | "secureConnect") {
  const opened = new Promise<void>((resolve, reject) => {
    socket.once(ready, () => resolve());
    socket.once("error", reject);
    socket.once("close", () => reject(new Error("The mail server closed the connection.")));
  });
  // Whoever waits for it still gets the error; this only stops Node from ending when nobody does.
  opened.catch(() => {});
  socket.on("error", () => {});

  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      let done = false;
      function finish(error?: Error) {
        if (done) return;
        done = true;
        if (error) controller.error(error);
        else controller.close();
      }
      socket.on("data", (part: Buffer) => {
        if (!done) controller.enqueue(new Uint8Array(part));
      });
      socket.on("error", finish);
      socket.on("close", () => finish());
    },
  });
  const writable = new WritableStream<Uint8Array>({
    async write(part) {
      // So a refused certificate is named, instead of "write EPIPE".
      await opened;
      await new Promise<void>((resolve, reject) => {
        socket.write(Buffer.from(part), error => error
          ? reject(error)
          : resolve());
      });
    },
  });

  return {
    readable,
    writable,
    opened,
    async close(): Promise<void> {
      socket.destroy();
    },
    startTls() {
      // What follows is encrypted, so the plain connection may no longer read it.
      socket.removeAllListeners("data");
      return toWorkerSocket(connectSecure({ socket, servername: hostname }), hostname, "secureConnect");
    },
  };
}

export function connect({ hostname, port }: Address, { secureTransport }: Options = {}) {
  return secureTransport === "on"
    ? toWorkerSocket(connectSecure({ host: hostname, port, servername: hostname }), hostname, "secureConnect")
    : toWorkerSocket(connectPlain({ host: hostname, port }), hostname, "connect");
}

const SHARED = "__athenaMailConnect";

// The mail library also calls this method, which Workers have and Node does not yet.
if (!("toBase64" in Uint8Array.prototype)) {
  // eslint-disable-next-line no-extend-native -- development only, and only while Node lacks it
  Object.defineProperty(Uint8Array.prototype, "toBase64", {
    configurable: true,
    writable: true,
    value(this: Uint8Array) {
      return Buffer.from(this.buffer, this.byteOffset, this.byteLength).toString("base64");
    },
  });
}

/** Makes `import "cloudflare:sockets"` work in this process. */
export function offerSockets(): void {
  const shared = globalThis as Record<string, unknown>;
  const installed = SHARED in shared;
  shared[SHARED] = connect;
  if (installed) return;
  // The library is loaded with `require`, which only accepts a file name, so this one is made up.
  const url = pathToFileURL(resolve("cloudflare-sockets.cjs")).href;
  registerHooks({
    resolve: (specifier, context, next) => specifier === "cloudflare:sockets"
      ? { url, format: "commonjs", shortCircuit: true }
      : next(specifier, context),
    load: (wanted, context, next) => wanted === url
      ? { format: "commonjs", source: `exports.connect = (...args) => globalThis.${SHARED}(...args);`, shortCircuit: true }
      : next(wanted, context),
  });
}
