import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const servicesDir = join(root, "services");
const entries = await readdir(servicesDir, { withFileTypes: true });

const rows = [];
for (const entry of entries.filter(item => item.isDirectory())) {
  const dir = join(servicesDir, entry.name);
  try {
    const pkg = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
    const dev = pkg.scripts?.dev ?? "";
    const port = /--port\s+(\d+)/.exec(dev)?.[1] ?? "—";
    rows.push({ name: entry.name, port });
  }
  catch {
    // Not a service package; ignore.
  }
}

rows.sort((a, b) => a.name.localeCompare(b.name));

console.log("Athena service APIs");
console.log("===================");
console.log(`${"portal".padEnd(16)} http://localhost:3000/docs   http://localhost:3000/openapi.json   http://localhost:3000/api/health`);
for (const row of rows) {
  const base = `http://localhost:${row.port}`;
  console.log(`${row.name.padEnd(16)} ${base}/docs   ${base}/openapi.json   ${base}/health`);
}
console.log("");
console.log("Run all services:  pnpm dev");
console.log("Run one service:   pnpm --filter @athena/<service>-service dev");
console.log("Docs:              docs/architecture/api/service-api-index.md");
