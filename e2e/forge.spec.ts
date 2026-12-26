import { expect, test, type Page } from "./support/test";
import { closeSettings, dayKey, openSettings, seedState } from "./support/audit";

// Forge's own features: muscle heat, set types and RPE, sets this week, smart workouts, programs,
// training blocks, the interval timer, run history and the lifting profile.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;
const H = 3_600_000;

async function open(page: Page, state: object = seedState()) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addInitScript((s) => {
    if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(state));
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();
  return errors;
}
const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name: new RegExp(`^${name}`) }).click();
const top = (page: Page) => page.getByRole("dialog").last();
const close = (page: Page) => top(page).getByRole("button", { name: /^Close$/ }).click();
/** Finish, skipping the rest countdown first if it's showing over the button. */
async function clockOut(page: Page) {
  const skip = page.getByRole("button", { name: "Skip", exact: true }).first();
  if (await skip.isVisible()) {
    await skip.click({ timeout: 2000 }).catch(() => {});
    // Let the bar finish sliding away, or the tap lands on it.
    await expect(page.getByRole("button", { name: "Skip", exact: true })).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Workout summary" })).toBeVisible();
}
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));
const sets = (n: number, kg: number, reps = 8) => Array.from({ length: n }, () => ({ reps, weightKg: kg, done: true }));
const lift = (name: string, s: object[]) => ({ id: name, exerciseId: name, name, kind: "strength", met: 5, sets: s });
const workout = (hoursAgo: number, exercises: object[], title = "Workout") => {
  const at = Date.now() - hoursAgo * H;
  return { id: `w${hoursAgo}`, date: dayKey(-Math.floor(hoursAgo / 24)), title, startedAt: at - H, endedAt: at, kcal: 250, exercises };
};

test("Muscle heat: what you trained glows hot, shows how much each muscle was trained and when it's ready, and the rest is ready", async ({ page }) => {
  const errors = await open(page, { ...seedState(), sessions: [workout(2, [lift("Barbell bench press", sets(8, 60))])] });
  await tab(page, "Train");
  const card = page.getByTestId("heat-card").filter({ visible: true });
  await expect(card).toContainText("cooling down");
  await expect(card).toContainText("chest");
  await card.click();
  const sheet = top(page);
  // The chest is drawn hottest on the front of the body; the legs are cool.
  await expect(sheet.locator('[data-region="chest"]').first()).toHaveAttribute("data-level", "3");
  await expect(sheet.locator('[data-region="quads"]').first()).toHaveAttribute("data-level", "0");
  await expect(sheet.getByTestId("heat-recovering")).toContainText("Chest");
  await expect(sheet.getByTestId("heat-recovering")).toContainText("ready in");
  // 8 hard sets of bench press: a full workout for the chest, half for the triceps that helped.
  const row = (name: string) => sheet.getByTestId("heat-recovering").locator(".row").filter({ hasText: name });
  await expect(row("Chest")).toContainText("Trained 100%");
  await expect(row("Triceps")).toContainText("Trained 50%");
  await expect(sheet.getByTestId("heat-ready")).toContainText("Quads");
  expect(errors).toEqual([]);
});

test("Set types and RPE: tap a set's number for warm-up, drop set or failure, pick an effort, and both are saved", async ({ page }) => {
  const s = seedState() as Record<string, unknown>;
  const active = { id: "live", date: dayKey(0), title: "Push", startedAt: Date.now() - 600_000, kcal: 0, exercises: [lift("Barbell bench press", [{ reps: 8, weightKg: 60, done: false }, { reps: 8, weightKg: 60, done: false }])] };
  const errors = await open(page, { ...s, sessions: [active, ...(s.sessions as object[])], activeSessionId: "live" });
  await tab(page, "Train");
  const types = page.getByTestId("set-type").filter({ visible: true });
  await expect(types).toHaveText(["1", "2"]);
  await types.first().click();
  await expect(types).toHaveText(["W", "1"]);
  await types.first().click();
  await expect(types.first()).toHaveText("D");
  await types.first().click();
  await expect(types.first()).toHaveText("F");
  await page.getByRole("combobox", { name: "Set 2 effort (RPE)" }).selectOption("8.5");
  await expect.poll(async () => (await stored(page)).sessions.find((x: { id: string }) => x.id === "live").exercises[0].sets).toEqual([
    { reps: 8, weightKg: 60, done: false, kind: "failure" },
    { reps: 8, weightKg: 60, done: false, rpe: 8.5 },
  ]);
  expect(errors).toEqual([]);
});

test("Sets this week counts working sets per muscle, and a smart workout leaves out hot muscles and starts with one tap", async ({ page }) => {
  const errors = await open(page, { ...seedState(), sessions: [workout(3, [lift("Barbell bench press", sets(6, 60)), lift("Overhead press (barbell)", sets(4, 35))])] });
  await tab(page, "Train");
  const week = page.getByTestId("weekly-sets-card").filter({ visible: true });
  // 6 sets of bench, and overhead press helps the upper chest (4 sets count half).
  await expect(week.locator(".vol-row", { hasText: "Chest" }).locator(".vol-num")).toHaveText("8");
  await expect(week).toContainText("Short of sets");

  await page.getByTestId("smart-workout").filter({ visible: true }).click();
  const sheet = top(page);
  await expect(sheet.getByTestId("smart-list").locator(".row")).toHaveCount(6);
  // Chest and shoulders were trained 3 hours ago: Auto leaves them out.
  await expect(sheet.locator(".heat-kicker")).not.toContainText(/Chest|Shoulders/);
  await sheet.getByRole("tab", { name: "30′" }).click();
  await sheet.getByRole("radio", { name: "Legs" }).click();
  const names = () => sheet.getByTestId("smart-list").locator(".row-title").allInnerTexts();
  const first = await names();
  expect(first.length).toBeGreaterThanOrEqual(3);
  await sheet.getByRole("button", { name: "Another workout" }).click();
  await expect.poll(names).not.toEqual(first);
  const chosen = await names();
  await sheet.getByRole("button", { name: "Start this workout" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(async () => {
    const st = await stored(page);
    const live = st.sessions.find((x: { id: string }) => x.id === st.activeSessionId);
    return live ? [live.title, live.exercises.map((e: { name: string }) => e.name)] : null;
  }).toEqual(["Legs", chosen.map((n) => n.trim())]);
  expect(errors).toEqual([]);
});

test("Programs: start StrongLifts, Train shows workout A with its weights, and a clean workout moves on to B with heavier squats", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Plan");
  await page.getByTestId("program-card").filter({ visible: true }).click();
  await top(page).getByRole("button", { name: /StrongLifts 5×5/ }).click();
  const detail = top(page);
  await detail.getByLabel("Barbell back squat").fill("60");
  await detail.getByTestId("start-program").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("program-card").filter({ visible: true })).toContainText("Next: Workout A");

  await tab(page, "Train");
  const today = page.getByTestId("program-today").filter({ visible: true });
  await expect(today).toContainText("Workout A");
  await expect(today.locator(".program-lift", { hasText: "Barbell back squat" })).toContainText("5 × 5 · 60 kg");
  await today.getByRole("button", { name: /^Start( (?!workout)|$)/ }).click();

  // Do every set, then finish.
  // A finished exercise folds away, so always tick the first set not done.
  const todo = page.locator(".check:not(.on)").filter({ visible: true });
  await expect(todo).toHaveCount(15);
  for (let i = 0; i < 15; i++) await todo.first().click();
  await clockOut(page);
  await top(page).getByRole("button", { name: "Finish workout" }).click();
  await expect.poll(async () => (await stored(page)).program?.done).toBe(1);
  expect((await stored(page)).program.weights["Barbell back squat"]).toBe(65);
  await expect(page.getByTestId("program-today").filter({ visible: true })).toContainText("Workout B");
  await expect(page.getByTestId("program-today").filter({ visible: true }).locator(".program-lift", { hasText: "Barbell back squat" })).toContainText("65 kg");
  expect(errors).toEqual([]);
});

test("Training block: week 2 adds a set to every lift, and finishing a planned workout asks how it went", async ({ page }) => {
  const s = seedState() as Record<string, unknown>;
  const errors = await open(page, { ...s, profile: { ...(s.profile as object), trainingDays: 6 }, split: "ppl", block: { start: dayKey(-8), weeks: 5, adjust: {} } });
  await tab(page, "Plan");
  await expect(page.getByTestId("block-card").filter({ visible: true })).toContainText("Week 2 of 5 · +1 set a lift");
  const first = page.getByTestId("plan-exercise").filter({ visible: true }).first();
  await expect(first).toContainText("4 sets");
  // Week 2 of 5: stop each set with 2 reps left (3 in week 1, down to 0 before the deload).
  await expect(first).toContainText("2 reps left in the tank");
  await page.getByRole("button", { name: /Training block/ }).filter({ visible: true }).first().click();
  await expect(page.getByRole("dialog", { name: "Training block" })).toContainText("Stop each set with 2 reps left");
  await page.keyboard.press("Escape");

  // Start a planned day from the plan (today may be a rest day).
  const day = page.getByTestId("plan-day").filter({ visible: true }).first();
  if (!(await day.getByRole("button", { expanded: true }).count())) await day.getByRole("button", { expanded: false }).first().click();
  await day.getByRole("button", { name: /^Start( (?!workout)|$)/ }).click();
  await expect(page.getByTestId("set-type").filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator(".row-sub", { hasText: "Target 4 ×" }).filter({ visible: true }).first()).toContainText("2 reps left");
  await page.locator(".check").filter({ visible: true }).first().click();
  await clockOut(page);
  await top(page).getByRole("button", { name: "Finish workout" }).click();
  await expect(top(page).getByTestId("finish-warning")).toBeVisible();
  await top(page).getByRole("button", { name: "Finish workout" }).click();
  const feedback = page.getByRole("dialog", { name: "How did it go?" });
  await expect(feedback).toBeVisible();
  await feedback.getByRole("tab", { name: "Barely" }).click();
  await feedback.getByRole("tab", { name: "Not at all" }).click();
  await feedback.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "One more set per lift next time · a little heavier" })).toBeVisible();
  await expect.poll(async () => Object.values((await stored(page)).block.adjust)).toEqual([1]);
  expect(Object.values((await stored(page)).block.load)).toEqual([1]);
  expect(errors).toEqual([]);
});

test("This week: drag a planned workout onto another day to swap them, also with the keyboard", async ({ page }) => {
  const s = seedState() as Record<string, unknown>;
  const errors = await open(page, { ...s, sessions: [], profile: { ...(s.profile as object), trainingDays: 5 }, split: "bodypart" });
  await tab(page, "Train");
  const strip = page.getByTestId("week-strip").filter({ visible: true });
  const moves = strip.getByTestId("week-move");
  await expect(moves).toHaveCount(5);
  await expect(page.getByText("Drag a workout onto another day to swap them.").filter({ visible: true })).toBeVisible();
  const labels = async () => moves.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!.split(".")[0]));
  const before = await labels();

  // Drag the first workout sideways onto the second.
  await moves.nth(0).evaluate((el) => el.scrollIntoView({ block: "center" }));
  const a = (await moves.nth(0).boundingBox())!;
  const b = (await moves.nth(1).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(a.x + a.width / 2 + ((b.x - a.x) * i) / 8, a.y + a.height / 2);
  await page.mouse.up();
  await expect(page.getByRole("status").filter({ hasText: " is now on " })).toBeVisible();
  const swapped = await labels();
  expect(swapped[0].split(": ")[1]).toBe(before[1].split(": ")[1]);
  expect(swapped[1].split(": ")[1]).toBe(before[0].split(": ")[1]);
  await expect.poll(async () => Object.values((await stored(page)).planOrder ?? {})).toEqual([[1, 0, 2, 3, 4]]);

  // The Plan tab shows the same order.
  await tab(page, "Plan");
  await expect(page.getByTestId("plan-day").filter({ visible: true }).first()).toContainText(swapped[0].split(": ")[1]);

  // A tap is not a drag, and the keyboard moves it too.
  await tab(page, "Train");
  await moves.nth(2).click();
  await page.waitForTimeout(600);
  expect(Object.values((await stored(page)).planOrder)).toEqual([[1, 0, 2, 3, 4]]);
  await moves.nth(2).focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect.poll(async () => Object.values((await stored(page)).planOrder)).toEqual([[1, 0, 3, 2, 4]]);
  expect(errors).toEqual([]);
});

// Sets its own time with page.clock, so the suite-wide pinned day is off here.
test.describe(() => {
  test.use({ pinDate: false });
test("Interval timer: count-in, work and rest with the round, then it saves as a HIIT workout", async ({ page }) => {
  await page.clock.install();
  const errors = await open(page, { ...seedState(), sessions: [] });
  await tab(page, "Train");
  await page.getByTestId("interval-timer").filter({ visible: true }).click();
  await top(page).getByRole("radio", { name: /HIIT 40\/20/ }).click();
  await top(page).getByTestId("interval-start").click();
  const running = page.getByTestId("interval-running");
  await expect(running).toContainText("Get ready");
  await page.clock.runFor(11_000);
  await expect(running).toContainText("Work");
  await expect(running).toContainText("Round 1 of 10");
  await page.clock.runFor(41_000);
  await expect(running).toContainText("Rest");
  await page.clock.runFor(60_000);
  await expect(running).toContainText("Round 2 of 10");
  // Stopping after two rounds of work (80 s) saves it.
  await page.clock.runFor(40_000);
  await running.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Saved \d+ min of intervals/ })).toBeVisible();
  await expect.poll(async () => (await stored(page)).sessions.map((x: { exercises: { name: string }[] }) => x.exercises[0].name)).toEqual(["HIIT workout"]);
  expect(errors).toEqual([]);
});
});

test("Run history: best times from the splits, and a run's splits with the fastest kilometre marked", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 3.1478, longitude: 101.6953, accuracy: 6 });
  await page.route(/tile\.openstreetmap\.(org|fr)\//, (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' }));
  const run = (daysAgo: number, km: number, splits: number[]) => {
    const at = Date.now() - daysAgo * 24 * H;
    return { id: `r${daysAgo}`, date: dayKey(-daysAgo), title: "Run", startedAt: at, endedAt: at + 40 * 60000, kcal: 400, exercises: [{ id: "x", exerciseId: "c-1", name: "Running (9.7 km/h, 6:12 /km)", kind: "cardio", met: 9.8, minutes: 30 }], distanceM: km * 1000, splits, movingS: splits.reduce((a, b) => a + b, 0), route: [[3.14, 101.69], [3.15, 101.7], [3.16, 101.69]] };
  };
  const errors = await open(page, { ...seedState(), sessions: [run(2, 5.3, [310, 300, 295, 305, 290]), run(5, 3.2, [280, 300, 310])] });
  await tab(page, "Train");
  await page.getByRole("button", { name: /Track a run/ }).filter({ visible: true }).click();
  await page.getByTestId("run-history").click();
  const bests = top(page).getByTestId("run-bests");
  await expect(bests).toContainText("Fastest 1 km4:40");
  await expect(bests).toContainText("Fastest 5 km25:00");
  await expect(bests).not.toContainText("Fastest 10 km");
  await top(page).getByTestId("run-list").getByRole("button").first().click();
  const splits = top(page).getByTestId("splits");
  await expect(splits.locator(".split-row")).toHaveCount(5);
  await expect(splits.locator(".split-row").nth(4)).toContainText("4:50 ⚡");
  expect(errors).toEqual([]);
});

test("Lifting profile: workouts, kg lifted and the week streak, a year of training days and the best lifts", async ({ page }) => {
  const sessions = [0, 7, 14].map((d) => workout(d * 24 + 2, [lift("Barbell back squat", sets(5, 100, 5)), lift("Barbell bench press", sets(5, 70, 5))]));
  const errors = await open(page, { ...seedState(), sessions });
  await tab(page, "Profile");
  const card = page.getByTestId("lifting-profile").filter({ visible: true });
  await expect(card).toContainText("3Workouts");
  // 3 × 5 sets × 5 reps × (100 + 70) kg = 12,750 kg.
  await expect(card).toContainText("12.8kkg lifted");
  await expect(card).toContainText("3Week streak");
  await card.click();
  await expect(top(page).getByTestId("year-heatmap")).toContainText("3 training days this year");
  await expect(top(page).getByTestId("best-lifts").locator(".row").first()).toContainText("Barbell back squat");
  await close(page);
  expect(errors).toEqual([]);
});

test("Look: Volt shows every tab in full, even for a backup that still says Ember", async ({ page }) => {
  const errors = await open(page, { ...seedState(), look: "ember" });
  await expect(page.locator("html")).toHaveAttribute("data-look", "volt");
  // Something from the body of each tab (not just its title) must be on screen.
  const checks: [string, () => ReturnType<Page["getByTestId"]>][] = [
    ["Today", () => page.locator("[data-tour=summary]").filter({ visible: true })],
    ["Food", () => page.getByLabel("Search foods").filter({ visible: true })],
    ["Train", () => page.locator("[data-tour=todays-plan]").filter({ visible: true })],
    ["Plan", () => page.getByTestId("goals-card").filter({ visible: true })],
    ["Profile", () => page.getByTestId("profile-hero").filter({ visible: true })],
  ];
  for (const [name, el] of checks) {
    await tab(page, name);
    await page.evaluate(() => window.scrollTo(0, 0));
    // Near the top straight away, without scrolling (a stretched line once pushed it far down).
    await expect.poll(async () => (await el().first().boundingBox())?.y ?? 9999, { message: name }).toBeLessThan(page.viewportSize()!.height * 0.55);
  }
  // There's no look picker any more.
  await tab(page, "Profile");
  await openSettings(page);
  await expect(page.getByTestId("look-picker")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Pounds: weights, suggestions, plates and the workout summary all switch to lb", async ({ page }) => {
  // Last week: bench 60 kg × 12 on every set. Now a workout is running with three sets to do.
  const live = { id: "live", date: dayKey(0), title: "Push", startedAt: Date.now() - 40 * 60000, exercises: [lift("Barbell bench press", [0, 1, 2].map(() => ({ reps: 10, weightKg: 0, done: false })))] };
  const errors = await open(page, { ...seedState(), sessions: [workout(24 * 7, [lift("Barbell bench press", sets(3, 60, 12))]), live], activeSessionId: "live", liftUnit: "kg" });
  await tab(page, "Profile");
  await openSettings(page);
  const unit = page.getByRole("tablist", { name: "Lifting weights in" });
  await unit.getByRole("tab", { name: "Pounds (lb)" }).click();
  await expect(unit.getByRole("tab", { name: "Pounds (lb)" })).toHaveAttribute("aria-selected", "true");
  await closeSettings(page);

  await tab(page, "Train");
  const bench = page.locator(".card:visible", { hasText: "Barbell bench press" }).first();
  await expect(bench.locator(".head", { hasText: /^lb$/ })).toBeVisible();
  // 60 kg is 132.3 lb; the next step is rounded to plates: 140 lb.
  await expect(bench.locator(".lift-history")).toContainText("Last time: 132.3 lb × 12, 12, 12");
  await expect(bench.locator(".lift-next")).toContainText("try 140 lb");
  // Typed in pounds, stored in kg.
  await bench.getByLabel("Set 1 weight").filter({ visible: true }).fill("135");
  await bench.getByLabel("Set 1 reps").filter({ visible: true }).fill("12");
  await bench.getByRole("button", { name: "Mark set done" }).first().click();
  await expect.poll(async () => (await stored(page)).sessions.find((s: { id: string }) => s.id === "live").exercises[0].sets[0].weightKg).toBeCloseTo(61.23, 1);
  // 135 lb × 12 beats 60 kg × 12: a small banner, not a full-screen party.
  const banner = page.getByTestId("celebrate");
  await expect(banner).toContainText("135 lb × 12");
  expect((await banner.boundingBox())!.height).toBeLessThan(120);

  // Gym tools: pound plates on a 45 lb bar.
  await page.getByRole("button", { name: "Skip", exact: true }).first().click().catch(() => {});
  await bench.getByRole("button", { name: "More for Barbell bench press" }).click();
  await top(page).getByTestId("exercise-menu").getByRole("button", { name: "Plate calculator" }).click();
  const tools = top(page);
  await tools.getByLabel("Working weight").fill("225");
  await expect(tools.getByTestId("plates")).toContainText("Each side: 45 + 45 lb");
  await close(page);

  // The summary leads with the work: pounds lifted, sets and the record.
  await clockOut(page);
  const summary = top(page).getByTestId("finish-summary");
  await expect(summary.getByTestId("finish-volume")).toHaveText("1,620");
  await expect(summary).toContainText("lb lifted");
  await expect(summary.getByTestId("finish-records")).toHaveText("1");
  await expect(summary.getByTestId("finish-record-list")).toContainText("Barbell bench press 135 lb × 12");
  await expect(summary.getByTestId("finish-kcal")).toContainText("kcal burned");
  expect(errors).toEqual([]);
});
