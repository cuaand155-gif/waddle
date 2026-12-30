import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

test("local fake database load run measures authenticated reads and writes", async () => {
  const { stdout } = await run(process.execPath, ["scripts/load-test.mjs", "--requests", "12", "--concurrency", "3"], {
    cwd: root, timeout: 10_000,
  });
  const result = JSON.parse(stdout);
  assert.equal(result.kind, "local-fake-db");
  assert.equal(result.requested, 12);
  assert.equal(result.completed, 12);
  assert.deepEqual(result.operations, { GET: 9, PUT: 3 });
  assert.equal(result.errorCount, 0);
  assert.match(result.commit, /^[a-f0-9]{40}$/);
  assert.ok(result.latencyMs.p99 >= result.latencyMs.p95);
});

test("load runner rejects a request count above its hard ceiling", async () => {
  await assert.rejects(
    run(process.execPath, ["scripts/load-test.mjs", "--requests", "301"], { cwd: root, timeout: 3_000 }),
    (error) => error.code === 1 && /--requests must be an integer from 1 to 300/.test(error.stderr)
  );
});
