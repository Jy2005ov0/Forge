import { expect, test, type Page } from "./support/test";
import { closeSettings, dayKey, openSettings, seedState } from "./support/audit";
import { fakeMapTiles } from "./support/mapTiles";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

// The intro video: a tour of every part of Forge, recorded from the real app with a caption for
// each feature. Run with DEMO=1 (npm run demo); the video lands in docs/demo/.

test.skip(!process.env.DEMO, "run with DEMO=1 (npm run demo)");
// The phone screen is recorded frame by frame at full sharpness (2x), not with Playwright's video, which
// records at 1x and leaves a 2x frame mostly empty. scripts/demo-video.sh makes it a full-screen video.
test.use({ video: "off", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const FRAMES = "test-results/demo-frames";

const H = 3_600_000;

function demoState() {
  const s = seedState() as Record<string, unknown>;
  const now = Date.now();
  const day = (ms: number) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const lift = (name: string, kg: number, n = 4, reps = 6) => ({ id: name, exerciseId: name, name, kind: "strength", met: 5, sets: Array.from({ length: n }, () => ({ reps, weightKg: kg, done: true })) });
  const sessions: object[] = [];
  // Most of a year of training, three or four days a week, getting stronger.
  for (let d = 330; d >= 2; d--) {
    const at = now - d * 24 * H;
    if (![1, 3, 5, 6].includes(new Date(at).getDay()) || d % 13 === 0) continue;
    const p = (330 - d) / 330;
    sessions.push({ id: `w${d}`, date: day(at), title: "Workout", startedAt: at, endedAt: at + 55 * 60000, kcal: 320, exercises: [lift("Barbell bench press", Math.round(55 + 25 * p / 2.5) * 2.5), lift("Barbell back squat", Math.round(75 + 40 * p / 2.5) * 2.5), lift("Deadlift", Math.round(95 + 55 * p / 2.5) * 2.5, 2, 5)] });
  }
  // Yesterday's legs and this morning's push, so the muscle heat map has something to show.
  sessions.push({ id: "legs", date: day(now - 26 * H), title: "Legs", startedAt: now - 27 * H, endedAt: now - 26 * H, kcal: 380, exercises: [lift("Barbell back squat", 115, 5), lift("Romanian deadlift", 90, 3, 8), lift("Leg press", 160, 3, 10)] });
  sessions.push({ id: "push", date: day(now - 5 * H), title: "Push", startedAt: now - 6 * H, endedAt: now - 5 * H, kcal: 300, exercises: [lift("Barbell bench press", 80, 5, 5), lift("Overhead press (barbell)", 45, 4, 6), lift("Dumbbell lateral raise", 10, 4, 15)] });
  // A few runs with splits.
  const route = (n: number, k: number) => Array.from({ length: n }, (_, i) => [3.15 + Math.sin(i / (8 + k)) * 0.004 + i * 0.00005, 101.69 + Math.cos(i / (10 + k)) * 0.005] as [number, number]);
  for (const [d, km, sp] of [[3, 5.2, [312, 305, 298, 301, 290]], [8, 10.1, [330, 325, 322, 318, 320, 316, 314, 310, 309, 300]], [15, 3.1, [300, 288, 295]]] as [number, number, number[]][]) {
    const at = now - d * 24 * H;
    sessions.push({ id: `r${d}`, date: day(at), title: "Run", startedAt: at, endedAt: at + sp.reduce((a, b) => a + b, 0) * 1000 + 60000, kcal: Math.round(km * 65), exercises: [{ id: "x", exerciseId: "run", name: "Running (9.7 km/h, 6:12 /km)", kind: "cardio", met: 9.8, minutes: 30 }], distanceM: km * 1000, splits: sp, movingS: sp.reduce((a, b) => a + b, 0) + Math.round((km % 1) * 300), route: route(80, d) });
  }
  return { ...s, sessions, days: [...(s.days as object[]), { id: dayKey(0), waterMl: 1750, steps: 7400, flow: "heavy", symptoms: ["cramps"] }] };
}

/** A caption pill at the top of the screen, or a full-screen title card. */
async function caption(page: Page, title: string, sub = "") {
  await page.evaluate(
    ([t, s]) => {
      let el = document.getElementById("demo-cap");
      if (!el) {
        el = document.createElement("div");
        el.id = "demo-cap";
        el.style.cssText =
          "position:fixed;left:12px;right:12px;top:10px;z-index:2147483647;pointer-events:none;padding:10px 14px;border-radius:16px;background:rgba(14,14,16,.88);color:#fff;font:600 15px/1.25 system-ui;box-shadow:0 6px 24px rgba(0,0,0,.35);transition:opacity .3s;border:1px solid rgba(198,255,61,.45)";
        document.body.appendChild(el);
      }
      el.innerHTML = `<div style="font:800 12px/1 system-ui;letter-spacing:.12em;color:#c6ff3d;text-transform:uppercase;margin-bottom:4px">${t}</div><div>${s}</div>`;
      el.style.opacity = "1";
    },
    [title, sub],
  );
}
async function card(page: Page, big: string, small: string) {
  await page.evaluate(
    ([b, s]) => {
      document.getElementById("demo-cap")?.remove();
      const el = document.createElement("div");
      el.id = "demo-card";
      el.style.cssText =
        "position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:radial-gradient(circle at 50% 80%,rgba(198,255,61,.28),transparent 60%),linear-gradient(135deg,#1b2342,#05070d);color:#fff;text-align:center;padding:30px";
      el.innerHTML = `<img src="/icon.svg" style="width:120px;height:120px;border-radius:28px"><div style="font:700 44px/1 Unbounded,system-ui;letter-spacing:-.02em">${b}</div><div style="font:500 18px/1.4 system-ui;color:rgba(255,255,255,.8);max-width:300px">${s}</div>`;
      document.body.appendChild(el);
    },
    [big, small],
  );
}
const uncard = (page: Page) => page.evaluate(() => document.getElementById("demo-card")?.remove());
const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name: new RegExp(`^${name}`) }).click();
const top = (page: Page) => page.getByRole("dialog").last();
const closeTop = (page: Page) => top(page).getByRole("button", { name: /^Close$/ }).click();
const pause = (page: Page, ms = 1800) => page.waitForTimeout(ms);
async function scrollBy(page: Page, y: number, steps = 6) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, y / steps);
    await page.waitForTimeout(60);
  }
}
/** Finish workout; with sets left undone the app asks for a second tap. */
async function finishWorkout(page: Page) {
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await pause(page, 1800);
  const sheet = page.getByRole("dialog", { name: "Workout summary" });
  await sheet.getByRole("button", { name: "Finish workout" }).click();
  await page.waitForTimeout(700);
  if (await sheet.isVisible()) await sheet.getByRole("button", { name: "Finish workout" }).click();
  await expect(sheet).toHaveCount(0);
}
async function scrollSheet(page: Page, y: number) {
  const box = await top(page).boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await scrollBy(page, y);
}

test("Forge intro video", async ({ page, context }) => {
  test.setTimeout(600_000);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 3.1478, longitude: 101.6953, accuracy: 6 });
  await fakeMapTiles(context);
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript((s) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(demoState()));
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();

  rmSync(FRAMES, { recursive: true, force: true });
  mkdirSync(FRAMES, { recursive: true });
  const cdp = await context.newCDPSession(page);
  const stamps: number[] = [];
  cdp.on("Page.screencastFrame", (f) => {
    writeFileSync(`${FRAMES}/${String(stamps.length).padStart(6, "0")}.jpg`, Buffer.from(f.data, "base64"));
    stamps.push(f.metadata.timestamp ?? Date.now() / 1000);
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });

  // ── Opening ──
  await card(page, "FORGE", "Training & calories in one app. Here's everything it does.");
  await pause(page, 3500);
  await uncard(page);

  // ── Today ──
  await caption(page, "Today", "Calories left after food and training, with protein, carbs and fat");
  await pause(page, 3200);
  await caption(page, "Water, steps and habits", "Tap the cup for water; steps count on their own");
  await scrollBy(page, 620);
  await pause(page, 2600);
  await caption(page, "Your period, handled", "Cycle day and phase, symptoms, and foods that help with heavy flow or cramps");
  await page.getByTestId("cycle-card").filter({ visible: true }).scrollIntoViewIfNeeded();
  await scrollBy(page, 120);
  await pause(page, 3000);
  await caption(page, "Meal ideas", "Ideas sized to what's left today, that learn what you like");
  await page.getByTestId("meal-ideas").filter({ visible: true }).scrollIntoViewIfNeeded();
  await pause(page, 2800);

  // ── Food ──
  await page.evaluate(() => window.scrollTo(0, 0));
  await tab(page, "Food");
  await caption(page, "Food", "21,000+ foods with pictures, plus barcode and voice logging");
  await pause(page, 1500);
  await page.getByRole("searchbox", { name: "Search foods" }).or(page.getByLabel("Search foods")).first().fill("nasi lemak");
  await pause(page, 2600);
  await page.locator(".row", { hasText: /nasi lemak/i }).filter({ visible: true }).first().click();
  await caption(page, "Halal, allergies and health check", "Every food is checked against your diet, and gets a verdict for your goal");
  await pause(page, 3200);
  await closeTop(page);

  // ── Train: muscle heat ──
  await tab(page, "Train");
  await caption(page, "Muscle heat", "Muscles you trained glow hot and cool down as they recover");
  await pause(page, 2800);
  await page.getByTestId("heat-card").filter({ visible: true }).click();
  await pause(page, 2600);
  await caption(page, "Recovery for every muscle", "How much each one was trained, and how many hours until it's ready");
  await scrollSheet(page, 700);
  await pause(page, 2600);
  await closeTop(page);

  // ── Smart workout ──
  await caption(page, "Smart workout", "Pick your minutes; Forge builds a session from rested muscles");
  await page.getByTestId("smart-workout").filter({ visible: true }).scrollIntoViewIfNeeded();
  await page.getByTestId("smart-workout").filter({ visible: true }).click();
  await pause(page, 2000);
  await top(page).getByRole("tab", { name: "45′" }).click();
  await scrollSheet(page, 420);
  await pause(page, 2400);
  await top(page).getByRole("button", { name: "Another workout" }).click();
  await caption(page, "Another one?", "Shuffle for a different mix, with gym, dumbbell or home exercises");
  await pause(page, 2200);
  await top(page).getByRole("button", { name: "Start this workout" }).click();

  // ── Logging ──
  await caption(page, "Workout started", "A live timer and calories, on the Lock Screen and Dynamic Island too");
  await pause(page, 2400);
  const firstType = page.getByTestId("set-type").filter({ visible: true }).first();
  await firstType.scrollIntoViewIfNeeded();
  await scrollBy(page, 120);
  await caption(page, "Set types and effort", "Tap the number for warm-up, drop set or failure; rate each set's RPE");
  await firstType.click();
  await pause(page, 900);
  await page.getByRole("combobox", { name: "Set 2 effort (RPE)" }).first().selectOption("8");
  await pause(page, 900);
  const checks = page.locator(".check").filter({ visible: true });
  await checks.nth(0).click();
  await pause(page, 600);
  await checks.nth(1).click();
  await caption(page, "Rest timer and records", "Rest starts on its own; new personal records get a cheer");
  await pause(page, 3000);
  const skip = page.getByRole("button", { name: "Skip", exact: true }).first();
  if (await skip.isVisible()) await skip.click();
  await page.waitForTimeout(600);
  await caption(page, "Finish", "Saved with time, calories and volume, ready to share as an image");
  await finishWorkout(page);
  await pause(page, 1500);

  // ── Sets this week ──
  await caption(page, "Sets this week", "Hard sets per muscle against the range most people grow on");
  await page.getByTestId("weekly-sets-card").filter({ visible: true }).scrollIntoViewIfNeeded();
  await scrollBy(page, 100);
  await pause(page, 3000);

  // ── Interval timer ──
  await caption(page, "Interval timer", "Tabata, HIIT and EMOM with beeps and spoken cues");
  await page.getByTestId("interval-timer").filter({ visible: true }).click();
  await pause(page, 1800);
  await top(page).getByTestId("interval-start").click();
  await pause(page, 12_500);
  await top(page).getByRole("button", { name: "Stop" }).click();
  await page.waitForTimeout(500);
  if (await page.getByRole("dialog").count()) await closeTop(page);

  // ── Runs ──
  await caption(page, "Track a run", "A street map, pace now, auto-pause and GPS signal, even in your pocket");
  await page.getByRole("button", { name: /Track a run/ }).filter({ visible: true }).click();
  await pause(page, 3500);
  await caption(page, "Runs and best times", "Every run with its route, kilometre splits and your fastest 1, 5 and 10 km");
  await page.getByTestId("run-history").click();
  await pause(page, 3000);
  await top(page).getByTestId("run-list").getByRole("button").nth(1).click();
  await pause(page, 1200);
  await scrollSheet(page, 500);
  await pause(page, 2400);
  await closeTop(page);
  await page.waitForTimeout(400);
  await closeTop(page);
  await page.waitForTimeout(400);
  await closeTop(page);

  // ── Plan: programs and blocks ──
  await tab(page, "Plan");
  await caption(page, "Programs", "StrongLifts, 5/3/1, GZCLP, PHUL and more; Forge sets every weight");
  await pause(page, 2200);
  await page.getByTestId("program-card").filter({ visible: true }).click();
  await pause(page, 2200);
  await top(page).getByRole("button", { name: /5\/3\/1 Boring But Big/ }).click();
  await pause(page, 2200);
  await scrollSheet(page, 600);
  await pause(page, 1600);
  await closeTop(page);
  await page.waitForTimeout(400);
  await closeTop(page);
  await caption(page, "Training blocks", "4–6 weeks of building up, then a deload, tuned by how you feel");
  await page.getByTestId("block-card").filter({ visible: true }).click();
  await pause(page, 3000);
  await closeTop(page);
  await caption(page, "Your weekly plan", "Pick a split; swap, reorder or swipe away any exercise");
  await scrollBy(page, 900);
  await pause(page, 3000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("tab", { name: "Nutrition" }).click();
  await caption(page, "Nutrition plan", "Your targets and a sample day of meals for your goal");
  await pause(page, 2800);
  await page.getByRole("tab", { name: "Meal planner" }).click();
  await caption(page, "Meal planner", "Plan the week's meals and get a grocery list");
  await pause(page, 2800);

  // ── Challenges ──
  await page.getByRole("tab", { name: "Training" }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await caption(page, "Challenges", "28-day plans: visible abs, 50 push-ups, calisthenics, kettlebell, belly and more");
  await page.getByTestId("goals-card").filter({ visible: true }).scrollIntoViewIfNeeded();
  await page.getByTestId("goals-card").filter({ visible: true }).click();
  await pause(page, 2200);
  await scrollSheet(page, 700);
  await pause(page, 2200);
  await top(page).getByRole("button", { name: /^Belly · 6 steps/ }).click();
  await caption(page, "Belly · 6 steps", "Plank, dead bug, glute bridge, climbers, side plank, then a stretch, in that order");
  await pause(page, 3000);
  await scrollSheet(page, 500);
  await pause(page, 1800);
  await top(page).getByTestId("start-goal").click();
  await page.waitForTimeout(600);
  while (await page.getByRole("dialog").count()) {
    await closeTop(page);
    await page.waitForTimeout(400);
  }
  await tab(page, "Train");
  await page.evaluate(() => window.scrollTo(0, 0));
  const goalToday = page.getByTestId("goal-today").filter({ visible: true });
  await goalToday.scrollIntoViewIfNeeded();
  await caption(page, "Today's challenge workout", "It waits on Train; one tap to start");
  await pause(page, 2400);
  await goalToday.getByTestId("start-goal-workout").click();
  await caption(page, "One circuit", "Moves back to back, with Now on the one you're doing");
  await pause(page, 2600);
  await caption(page, "Tap a move to see how", "Every exercise has its own animation");
  const howto = page.getByTestId("ex-howto").filter({ visible: true });
  await howto.nth(1).click();
  await pause(page, 3200);
  await closeTop(page);
  await page.waitForTimeout(500);
  await howto.nth(4).click();
  await pause(page, 3200);
  await closeTop(page);
  await page.waitForTimeout(500);
  await caption(page, "Tick and go", "The next move is called out; rest comes after the round");
  await page.locator(".check:not(.on)").filter({ visible: true }).first().click();
  await pause(page, 2400);
  await caption(page, "Swipe right to remove", "Changed your mind? Undo brings it back");
  const ex = page.getByTestId("workout-exercise").filter({ visible: true }).nth(2);
  await ex.scrollIntoViewIfNeeded();
  const b = (await ex.boundingBox())!;
  await page.mouse.move(b.x + 12, b.y + 30);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(b.x + 12 + i * 20, b.y + 30);
    await page.waitForTimeout(25);
  }
  await page.mouse.up();
  await pause(page, 1600);
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await pause(page, 1600);
  await finishWorkout(page);
  await pause(page, 1200);

  // ── Profile ──
  await tab(page, "Profile");
  await caption(page, "Your training", "Workouts, hours, kilograms lifted and your week streak");
  await pause(page, 2400);
  await page.getByTestId("lifting-profile").filter({ visible: true }).click();
  await caption(page, "A year of training", "Every training day, and your best lifts");
  await pause(page, 2800);
  await scrollSheet(page, 500);
  await pause(page, 2200);
  await closeTop(page);
  await caption(page, "The whole family", "Everyone on one phone, each with their own plan; swipe your photo to switch");
  await scrollBy(page, 250);
  await pause(page, 2600);
  await caption(page, "Three languages", "English, Bahasa Melayu and 中文, everywhere in the app");
  const nav = (i: number) => page.getByRole("navigation").getByRole("button").nth(i);
  const language = async (lang: string) => {
    await nav(4).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await openSettings(page);
    await page.getByRole("button", { name: lang }).click();
    await page.waitForTimeout(500);
    await closeSettings(page);
  };
  for (const lang of ["Bahasa Melayu", "中文"]) {
    await language(lang);
    await nav(0).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await pause(page, 2400);
  }
  await language("English");
  await pause(page, 800);
  await page.evaluate(() => window.scrollTo(0, 0));

  // ── Help ──
  await caption(page, "Guides for everything", "Tap ? any time for a step-by-step guide to each part of the app");
  await page.getByRole("button", { name: "How to use the app" }).click();
  await pause(page, 2600);
  await page.getByRole("button", { name: "Show me" }).click();
  await pause(page, 2600);
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.waitForTimeout(500);

  // ── Close ──
  await card(page, "FORGE", "Train smarter, eat right. Free, no sign-up, and your data stays on your phone.");
  await pause(page, 4000);
  await cdp.send("Page.stopScreencast");
  writeFileSync(`${FRAMES}/stamps.json`, JSON.stringify(stamps));
});
