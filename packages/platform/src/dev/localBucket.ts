/**
 * Development only: the private file bucket for services that `pnpm dev` runs in Node. Files are kept in
 * the service's own `.wrangler/state`, exactly where `wrangler dev` keeps them.
 *
 * Wrangler takes many seconds to load and freezes the thread that loads it. It therefore gets its own
 * thread, started by the first file that is read or saved, so pages never wait for it.
 */
import { Worker } from "node:worker_threads";

type StoredFile = { httpMetadata?: { contentType?: string }; arrayBuffer: () => Promise<ArrayBuffer> };
type PutOptions = { httpMetadata?: { contentType?: string } };
type FileData = { bytes: ArrayBuffer; httpMetadata?: { contentType?: string } } | null;
type Reply = { id: number; result?: FileData; error?: string };

/** Runs in the thread. Plain JavaScript, because it is not part of the service's bundle. */
const THREAD_CODE = `
  const { parentPort } = require("node:worker_threads");
  const ready = import("wrangler").then(({ getPlatformProxy }) => getPlatformProxy());
  ready.catch(() => {});
  const actions = {
    async get(files, key) {
      const file = await files.get(key);
      return file ? { bytes: await file.arrayBuffer(), httpMetadata: file.httpMetadata } : null;
    },
    async put(files, key, bytes, options) { await files.put(key, bytes, options); },
    async delete(files, key) { await files.delete(key); },
  };
  parentPort.on("message", async ({ id, action, args }) => {
    try {
      const proxy = await ready;
      if (action === "close") { await proxy.dispose(); process.exit(0); }
      parentPort.postMessage({ id, result: await actions[action](proxy.env.FILES, ...args) });
    }
    catch (error) {
      if (action === "close") process.exit(0);
      parentPort.postMessage({ id, error: String(error && error.message || error) });
    }
  });
`;

export function createLocalBucket() {
  let thread: Worker | undefined;
  let lastId = 0;
  const waiting = new Map<number, { resolve: (value: FileData) => void; reject: (error: Error) => void }>();

  /** Fails what is still waiting; the next file starts a new thread. */
  function stopped(from: Worker, error: Error) {
    if (thread !== from) return;
    thread = undefined;
    for (const { reject } of waiting.values()) reject(error);
    waiting.clear();
  }

  function startThread(): Worker {
    const started = new Worker(THREAD_CODE, { eval: true });
    started.on("message", ({ id, result, error }: Reply) => {
      const request = waiting.get(id);
      waiting.delete(id);
      if (error === undefined) request?.resolve(result ?? null);
      else request?.reject(new Error(`Local file storage: ${error}`));
    });
    started.on("error", error => stopped(started, error instanceof Error
      ? error
      : new Error(String(error))));
    started.on("exit", () => stopped(started, new Error("Local file storage stopped.")));
    // Never keeps the service running on its own.
    started.unref();
    return started;
  }

  function run(action: "get" | "put" | "delete", ...args: unknown[]): Promise<FileData> {
    thread ??= startThread();
    const id = ++lastId;
    const answer = new Promise<FileData>((resolve, reject) => waiting.set(id, { resolve, reject }));
    thread.postMessage({ id, action, args });
    return answer;
  }

  return {
    /** The part of Cloudflare's `R2Bucket` that the services use. Extend both sides when that grows. */
    bucket: {
      async get(key: string): Promise<StoredFile | null> {
        const file = await run("get", key);
        return file && {
          ...(file.httpMetadata
            ? { httpMetadata: file.httpMetadata }
            : {}),
          arrayBuffer: async () => file.bytes,
        };
      },
      async put(key: string, bytes: Uint8Array, options?: PutOptions): Promise<void> {
        await run("put", key, bytes, options);
      },
      async delete(key: string): Promise<void> {
        await run("delete", key);
      },
    },
    close(): void {
      thread?.postMessage({ id: 0, action: "close", args: [] });
    },
  };
}
