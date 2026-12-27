import { expect, test, type Page } from "./support/test";
import { dayKey, seedState } from "./support/audit";

// Goal challenges: pick a goal on Plan, get a length worked out for you, and its workouts on Train.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;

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
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));

async function clockOut(page: Page) {
  const skip = page.getByRole("button", { name: "Skip", exact: true }).first();
  if (await skip.isVisible()) {
    await skip.click({ timeout: 2000 }).catch(() => {});
    await expect(page.getByRole("button", { name: "Skip", exact: true })).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Workout summary" })).toBeVisible();
}

test("Visible abs: a length worked out for you, too-fast lengths greyed out, then Core A on Train and the plan moves on", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Plan");
  await page.getByTestId("goals-card").filter({ visible: true }).click();
  await expect(top(page).getByTestId("goal-list").getByRole("button")).toHaveCount(10);
  await top(page).getByRole("button", { name: /^Visible abs/ }).click();
  const sheet = top(page);
  // Aisyah: 162 cm, 61 kg, 27 → about 29% body fat; abs show at about 19%.
  await expect(sheet.getByTestId("goal-fit")).toContainText("Your body fat is about 29%");
  await expect(sheet.getByTestId("goal-fit")).toContainText(/About \d+ days/);
  // Only her pace and slower ones are offered; a note says why nothing shorter is.
  await expect(sheet.getByRole("radio", { name: /^30 days/ })).toHaveCount(0);
  await expect(sheet.getByRole("radio", { name: /Your pace/ })).toHaveAttribute("aria-checked", "true");
  await expect(sheet.getByRole("radio", { name: /Slower, easier/ }).first()).toBeEnabled();
  await expect(sheet.getByTestId("goal-length-note")).toContainText(/Shorter than \d+ days would be too fast for you/);
  await expect(sheet).toContainText("First workout: Core A");
  await sheet.getByTestId("start-goal").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("goals-card").filter({ visible: true })).toContainText(/Day 1 of \d+ · workout 1 of \d+/);
  expect((await stored(page)).goal).toMatchObject({ id: "abs", done: 0 });

  await tab(page, "Train");
  const card = page.getByTestId("goal-today").filter({ visible: true });
  await expect(card).toContainText("Core A");
  await expect(card.locator(".program-lift", { hasText: "Plank" })).toContainText("3 × 30 s");
  await expect(card.getByRole("img", { name: "Protein: not yet" })).toBeVisible();
  await expect(card.getByText(/Photo day/)).toBeVisible();
  await card.getByTestId("start-goal-workout").click();

  // Tick every set; a finished exercise folds away, so always take the first one not done.
  const todo = page.locator(".check:not(.on)").filter({ visible: true });
  const n = await todo.count();
  expect(n).toBeGreaterThan(10);
  for (let i = 0; i < n; i++) await todo.first().click();
  await clockOut(page);
  await top(page).getByRole("button", { name: "Finish workout" }).click();
  await expect.poll(async () => (await stored(page)).goal?.done).toBe(1);
  await expect(page.getByTestId("goal-today").filter({ visible: true })).toContainText("Today's workout is done. Next: Full body + core.");
  await expect(page.getByTestId("goal-today").filter({ visible: true }).getByRole("img", { name: "Workout: done" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("50 push-ups: sets sized from your best, a missed week moves the plan later, and leaving keeps your history", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Plan");
  await page.getByTestId("goals-card").filter({ visible: true }).click();
  await top(page).getByRole("button", { name: /^50 push-ups in a row/ }).click();
  const sheet = top(page);
  await sheet.getByLabel("Push-ups you can do now").fill("20");
  // One line for the ladder: 45% of 20 for the first set, a bit more and less after, and as many as you can at the end.
  await expect(sheet.locator(".program-lift")).toHaveCount(1);
  await expect(sheet.locator(".program-lift").first()).toContainText(/Push-up\s*9( · \d+)+ · max reps/);
  await sheet.getByTestId("start-goal").click();
  await expect.poll(async () => (await stored(page)).goal).toMatchObject({ id: "pushup50", best: 20, days: 42 });
  await tab(page, "Train");
  await expect(page.getByTestId("goal-today").filter({ visible: true })).toContainText("Push-up sets");

  // A week later with nothing done: three workouts behind, the end moves a week.
  await page.evaluate((start) => {
    const s = JSON.parse(localStorage.getItem("calories-detector:v1")!);
    s.goal.start = start;
    localStorage.setItem("calories-detector:v1", JSON.stringify(s));
  }, dayKey(-7));
  await page.reload();
  await tab(page, "Train");
  const card = page.getByTestId("goal-today").filter({ visible: true });
  await expect(card).toContainText("Day 8 of 49");
  await expect(card).toContainText("the plan moved 7 days later");

  await card.getByRole("button", { name: /About 50 push-ups/ }).click();
  page.once("dialog", (d) => d.accept());
  await top(page).getByRole("button", { name: "Leave challenge" }).click();
  await expect(page.getByTestId("goal-today")).toHaveCount(0);
  await expect.poll(async () => (await stored(page)).goal).toBeNull();
  expect(errors).toEqual([]);
});

test("Lose 5 kg isn't offered to someone it would take below a healthy weight, and the last workout earns a badge", async ({ page }) => {
  const s = seedState() as Record<string, unknown>;
  const errors = await open(page, {
    ...s,
    profile: { ...(s.profile as object), weightKg: 50, heightCm: 165 },
    goal: { id: "plank5", start: dayKey(-29), days: 30, done: 30, best: 280, finished: dayKey(0) },
  });
  await tab(page, "Train");
  const card = page.getByTestId("goal-today").filter({ visible: true });
  await expect(card).toContainText("Challenge complete");
  await expect(card).toContainText("Your best now: 280 s");
  await card.getByRole("button", { name: "Collect badge" }).click();
  await expect(page.getByTestId("goal-today")).toHaveCount(0);
  await expect.poll(async () => (await stored(page)).goalsDone?.length).toBe(1);

  await tab(page, "Plan");
  await page.getByTestId("goals-card").filter({ visible: true }).click();
  await top(page).getByRole("button", { name: /^Lose 5 kg/ }).click();
  await expect(top(page).getByTestId("goal-fit")).toContainText("below a healthy weight");
  await expect(top(page).getByTestId("start-goal")).toBeDisabled();
  expect(errors).toEqual([]);
});

test("Goal challenges in Chinese", async ({ page }) => {
  const s = seedState() as Record<string, unknown>;
  const errors = await open(page, { ...s, language: "zh", goal: { id: "run5k", start: dayKey(0), days: 56, done: 0 } });
  await tab(page, "训练");
  const card = page.getByTestId("goal-today").filter({ visible: true });
  await expect(card).toContainText("第一次跑 5 公里");
  await expect(card).toContainText("跑 1 分钟，走 1.5 分钟，共 8 次");
  expect(errors).toEqual([]);
});
