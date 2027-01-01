// Double taps: a fast double tap on a button that creates or sends something
// must not create it twice, and a double tap on a toggle must not undo itself.
// Runs in headless Chromium against the local dev servers only (never the live
// site). The slow-connection cases hold every save for a while before it
// reaches the fake database, so the second tap lands before the first reply.
// Run with: node --test --test-concurrency=1 --trace off test/e2e/double-tap.e2e.mjs

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { loadPlaywright, openSession } from "../../.claude/skills/run-hangout-planner/session.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const state = { playwright: null, browser: null, server: null, dbServer: null, base: "", dbBase: "", skip: "" };
const SLOW_MS = 1200;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function startServer(extraEnv = {}) {
  const port = await freePort();
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(port), ...extraEnv };
  const server = spawn(process.execPath, ["scripts/dev-server.mjs", String(port)], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  server.stdout.on("data", (chunk) => (log += chunk));
  server.stderr.on("data", (chunk) => (log += chunk));
  const base = `http://localhost:${port}`;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`dev server exited:\n${log}`);
    try {
      if ((await fetch(base)).ok) return { server, base };
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  server.kill();
  throw new Error(`dev server did not start:\n${log}`);
}

before(async () => {
  state.playwright = await loadPlaywright();
  if (!state.playwright) {
    state.skip = "Playwright not found; skipping double-tap tests.";
    console.log(`# ${state.skip}`);
    return;
  }
  try {
    state.browser = await state.playwright.chromium.launch();
  } catch (error) {
    state.skip = `Chromium would not launch (${error.message.split("\n")[0]}); skipping double-tap tests.`;
    console.log(`# ${state.skip}`);
    return;
  }
  ({ server: state.server, base: state.base } = await startServer());
  ({ server: state.dbServer, base: state.dbBase } = await startServer({ WADDLE_FAKE_DB: "1" }));
});

after(async () => {
  await state.browser?.close();
  for (const server of [state.server, state.dbServer]) {
    if (!server || server.exitCode !== null) continue;
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await exited;
  }
});

/** Opens one app page (demo group, or a signed-in group on the database server), with optional slow saves. */
async function open(t, { db = false, signedIn = false, slowMs = 0 } = {}) {
  if (state.skip) {
    t.skip(state.skip);
    return null;
  }
  const session = await openSession({ playwright: state.playwright, browser: state.browser, blockServiceWorkers: true, signedIn, db });
  const { page } = session;
  if (slowMs) {
    await page.route("**/api/workspace**", async (route) => {
      if (route.request().method() === "PUT" || route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, slowMs));
      await route.continue();
    });
  }
  await page.goto(new URL("/", db ? state.dbBase : state.base).href);
  await page.locator("#calendarGrid .slot").first().waitFor({ state: "attached", timeout: 10000 });
  await page.waitForLoadState("networkidle");
  return session;
}

async function planAndPick(page, { activity = "Board games", location = "Snakes & Lattes", repeat = "none", timing = "month" } = {}) {
  await page.locator("#tentativePlanButton").click();
  await page.fill("#planActivity", activity);
  await page.fill("#planLocation", location);
  await page.locator('#tentativePlanDialog input[name="mode"][value="tentative"]').check();
  await page.locator(`#tentativePlanDialog input[name="timing"][value="${timing}"]`).check();
  await page.selectOption("#planRepeat", repeat);
  await page.locator("#tentativePlanForm button[type=submit]").click();
  await page.locator(".time-option [data-window]").first().waitFor();
  await page.locator(".time-option [data-window]").first().click();
  await page.locator("#calendarAdd").waitFor();
  return page.evaluate(() => JSON.parse(localStorage.getItem("gatherly-workspace:weekend-crew")).plans[0]);
}

/** The saved group state in this browser (the cache the app writes on every save). */
const savedState = (page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.startsWith("gatherly-workspace:") && !name.includes("mine") && !name.includes("sharing"));
    return key ? JSON.parse(localStorage.getItem(key)) : null;
  });

/** Lets the save queue and any slow reply finish. */
const settle = (page, ms = 400) => page.waitForTimeout(ms);

async function addIdeaDoubleTap(page, title) {
  await page.locator("#addIdea").click();
  await page.fill("#ideaTitle", title);
  await page.locator("#ideaSubmit").dblclick();
  await settle(page, 600);
}

describe("double taps on things that create", () => {
  test("a double tap on Save for a new idea adds one idea", async (t) => {
    const opened = await open(t);
    if (!opened) return;
    const { page } = opened;
    await addIdeaDoubleTap(page, "Double tap brunch");
    const titles = (await savedState(page)).ideas.filter((idea) => idea.title === "Double tap brunch");
    assert.equal(titles.length, 1, `expected 1 idea, found ${titles.length}`);
  });

  test("a double tap on Save for a new plan adds one plan", async (t) => {
    const opened = await open(t);
    if (!opened) return;
    const { page } = opened;
    const before = (await savedState(page)).plans.length;
    await page.locator("#tentativePlanButton").click();
    await page.fill("#planActivity", "Double tap dinner");
    await page.locator('#tentativePlanDialog input[name="mode"][value="tentative"]').check();
    await page.locator('#tentativePlanDialog input[name="timing"][value="month"]').check();
    await page.locator("#tentativePlanForm button[type=submit]").dblclick();
    await settle(page, 800);
    const made = (await savedState(page)).plans.filter((plan) => plan.activity === "Double tap dinner");
    assert.equal(made.length, 1, `expected 1 plan, found ${made.length} (was ${before})`);
  });

  test("on a slow connection, a double tap on Save for a new idea still adds one idea", async (t) => {
    const opened = await open(t, { db: true, signedIn: true, slowMs: SLOW_MS });
    if (!opened) return;
    const { page } = opened;
    await addIdeaDoubleTap(page, "Slow double tap");
    await settle(page, SLOW_MS + 800);
    const made = (await savedState(page)).ideas.filter((idea) => idea.title === "Slow double tap");
    assert.equal(made.length, 1, `expected 1 idea on a slow connection, found ${made.length}`);
  });
});

describe("double taps on toggles", () => {
  test("a double tap on Yes in the RSVP row ends with Yes", async (t) => {
    const opened = await open(t);
    if (!opened) return;
    const { page } = opened;
    // A plan made from an idea, then a time picked, so the RSVP row shows (as the e2e suite does).
    await planAndPick(page, { activity: "RSVP double tap", location: "", timing: "week" });
    await page.locator('[data-rsvp="yes"]').waitFor();
    await settle(page, 300);
    await page.locator('[data-rsvp="yes"]').dblclick();
    await settle(page, 800);
    const plan = (await savedState(page)).plans.find((entry) => entry.rsvp?.answers);
    const mine = Object.values(plan?.rsvp?.answers || {});
    assert.ok(mine.includes("yes"), `expected Yes after a double tap, saved answers: ${JSON.stringify(plan?.rsvp?.answers)}`);

    // A deliberate tap on Yes a few seconds later is the normal toggle: it clears the answer, as it always has.
    await settle(page, 2500);
    await page.locator('[data-rsvp="yes"]').click();
    await settle(page, 800);
    const later = (await savedState(page)).plans.find((entry) => entry.rsvp?.answers);
    assert.deepEqual(Object.values(later?.rsvp?.answers || {}), [], "a later, deliberate tap on Yes clears it");
  });
});
