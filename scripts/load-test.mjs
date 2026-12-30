// Bounded HTTP load check for Waddle's real workspace handler and fake database.
// Runs only against a child dev server bound to 127.0.0.1. No real credentials
// or provider settings are passed to that child.

import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { performance } from "node:perf_hooks";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const MAX_REQUESTS = 300;
const MAX_CONCURRENCY = 16;
const MAX_RUN_MS = 15_000;
const AUTH = "Bearer fake-token";

function option(name, fallback, maximum) {
  const at = process.argv.indexOf(`--${name}`);
  if (at < 0) return fallback;
  const value = Number(process.argv[at + 1]);
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`--${name} must be an integer from 1 to ${maximum}`);
  }
  return value;
}

function percentile(sorted, fraction) {
  if (!sorted.length) return null;
  return Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(3));
}

async function freeLoopbackPort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  server.close();
  await once(server, "close");
  return port;
}

const delay = (ms) => new Promise((done) => setTimeout(done, ms));

async function request(base, method, slug, body, timeout = 3_000) {
  const response = await fetch(`${base}/api/workspace?slug=${slug}`, {
    method,
    headers: { authorization: AUTH, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const json = await response.json();
  if (response.status !== 200 || json.persisted !== true || json.slug !== slug || !json.rev || !json.state) {
    throw new Error(`${method} ${slug}: unexpected response ${response.status}`);
  }
  return json;
}

async function startFakeServer(port) {
  const child = spawn(process.execPath, ["scripts/dev-server.mjs", String(port)], {
    cwd: ROOT,
    env: { WADDLE_FAKE_DB: "1", WADDLE_HOST: "127.0.0.1", NODE_ENV: "test" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let ready = false;
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    if (chunk.includes(`Waddle running at http://localhost:${port}`)) ready = true;
  });
  let serverError = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { serverError = (serverError + chunk).slice(-1000); });
  const base = `http://127.0.0.1:${port}`;
  const readyBy = performance.now() + 5_000;
  while (performance.now() < readyBy && child.exitCode === null && child.signalCode === null) {
    if (!ready) { await delay(50); continue; }
    try {
      const probe = await fetch(`${base}/__fake-db`, { signal: AbortSignal.timeout(300) });
      if (probe.ok) return { child, base };
    } catch { /* not listening yet */ }
    await delay(50);
  }
  child.kill();
  throw new Error(`fake server did not start${serverError ? `: ${serverError.trim()}` : ""}`);
}

async function main() {
  const requests = option("requests", 40, MAX_REQUESTS);
  const concurrency = option("concurrency", 4, MAX_CONCURRENCY);
  if (concurrency > requests) throw new Error("--concurrency cannot exceed --requests");
  const port = await freeLoopbackPort();
  const { child, base } = await startFakeServer(port);
  const stop = () => child.kill();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    // Each worker owns one synthetic group. This avoids expected rev conflicts
    // while still exercising authenticated reads and persisted updates.
    const slugs = Array.from({ length: concurrency }, (_, i) => `load-synthetic-${i}`);
    const states = await Promise.all(slugs.map(async (slug) => {
      const initial = await fetch(`${base}/api/workspace?slug=${slug}`, {
        headers: { authorization: AUTH }, signal: AbortSignal.timeout(3_000),
      });
      const json = await initial.json();
      if (initial.status !== 201 || json.persisted !== true || !json.rev) {
        throw new Error(`could not seed ${slug}: ${initial.status}`);
      }
      return json;
    }));

    const samples = [];
    const errors = [];
    const counts = { GET: 0, PUT: 0 };
    const started = performance.now();
    const deadline = started + MAX_RUN_MS;
    await Promise.all(slugs.map(async (slug, worker) => {
      for (let index = worker; index < requests; index += concurrency) {
        const method = index % 4 === 0 ? "PUT" : "GET";
        const remaining = Math.floor(deadline - performance.now());
        if (remaining < 1) {
          errors.push(`${method}: run exceeded ${MAX_RUN_MS} ms`);
          break;
        }
        const at = performance.now();
        try {
          const previous = states[worker];
          const body = method === "PUT" ? {
            rev: previous.rev,
            state: { ...previous.state, name: `Synthetic group ${worker} update ${index}` },
          } : undefined;
          states[worker] = await request(base, method, slug, body, Math.min(3_000, remaining));
          samples.push(performance.now() - at);
          counts[method]++;
        } catch (error) {
          errors.push(`${method}: ${String(error?.message || error)}`);
        }
      }
    }));
    const elapsed = performance.now() - started;
    samples.sort((a, b) => a - b);
    const result = {
      kind: "local-fake-db",
      commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(),
      node: process.version,
      concurrency,
      requested: requests,
      completed: samples.length,
      operations: counts,
      elapsedMs: Number(elapsed.toFixed(1)),
      requestsPerSecond: Number((samples.length / (elapsed / 1000)).toFixed(2)),
      latencyMs: { p50: percentile(samples, 0.5), p95: percentile(samples, 0.95), p99: percentile(samples, 0.99) },
      errors: errors.slice(0, 10),
      errorCount: errors.length,
    };
    console.log(JSON.stringify(result));
    if (errors.length || samples.length !== requests) process.exitCode = 1;
  } finally {
    child.kill();
    await Promise.race([once(child, "exit"), delay(1_000)]);
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

main().catch((error) => {
  console.error(String(error?.message || error));
  process.exitCode = 1;
});
