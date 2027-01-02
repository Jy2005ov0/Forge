import { expect, test, type Page } from "./support/test";
import { seedState } from "./support/audit";

// Calisthenics · 28 days, as a person would use it: pick what you train with, take the quick
// test, see where each skill path starts, train, and unlock the next step.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addInitScript((s) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify({ ...seedState(), sessions: [] }));
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();
  return errors;
}
const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name: new RegExp(`^${name}`) }).click();
const top = (page: Page) => page.getByRole("dialog").last();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));
const shot = (page: Page, name: string, info: { project: { name: string } }) => process.env.CALI_SHOTS && page.screenshot({ path: `${process.env.CALI_SHOTS}/${info.project.name.replace(/\W+/g, "-")}-${name}.png` });

async function finish(page: Page) {
  // Every set ticked first; the rest timer after the last one can take a moment to come up.
  await expect(page.locator(".check:not(.on)").filter({ visible: true })).toHaveCount(0);
  const skip = page.getByRole("button", { name: "Skip", exact: true }).first();
  await skip.waitFor({ state: "visible", timeout: 1500 }).then(() => skip.click({ timeout: 2000 })).catch(() => {});
  await expect(skip).toBeHidden();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Workout summary" })).toBeVisible();
  await top(page).getByRole("button", { name: "Finish workout" }).click();
}

test("Calisthenics: a beginner with a doorway bar tests, starts, trains and unlocks push-ups", async ({ page }, info) => {
  const errors = await open(page);
  await tab(page, "Plan");
  await page.getByTestId("goals-card").filter({ visible: true }).click();
  await top(page).getByRole("button", { name: /^Calisthenics · 28 days/ }).click();
  const sheet = top(page);
  await expect(sheet).toContainText("16 workouts");
  await shot(page, "1-sheet", info);

  // A doorway bar; 12 push-ups, no pull-ups yet, 25 squats, a 40 s plank.
  await sheet.getByRole("tab", { name: "Pull-up bar" }).click();
  await sheet.getByLabel("Push-ups in a row").fill("12");
  await sheet.getByLabel("Pull-ups in a row").fill("0");
  await sheet.getByLabel("Squats in a row").fill("25");
  await sheet.getByLabel("Plank hold").fill("40");
  const paths = sheet.getByTestId("cali-paths");
  await expect(paths.getByTestId("cali-path-push")).toContainText("Step 2 of 5");
  await expect(paths.getByTestId("cali-path-push")).toContainText("Do 15 on every set to unlock Diamond push-up.");
  await expect(paths.getByTestId("cali-path-pull")).toContainText("Step 2 of 6");
  await expect(paths.getByTestId("cali-path-legs")).toContainText("Step 2 of 5");
  // Dips need dip bars: with only a pull-up bar there's no dip path, just bench dips in the workout.
  await expect(paths.getByTestId("cali-path-dip")).toHaveCount(0);
  await paths.getByTestId("cali-path-push").scrollIntoViewIfNeeded();
  await shot(page, "2-levels", info);

  // Floor only: no pull-up path with a bar, and the test doesn't ask for pull-ups.
  await sheet.getByRole("tab", { name: "Floor only" }).click();
  await expect(sheet.getByLabel("Pull-ups in a row")).toHaveCount(0);
  await expect(paths.getByTestId("cali-path-pull")).toContainText("Step 2 of 2");
  await expect(paths.getByTestId("cali-path-pull")).toContainText("Inverted row");
  await sheet.getByRole("tab", { name: "Pull-up bar" }).click();

  await expect(sheet.locator(".section-header", { hasText: "First workout: Push day" })).toBeVisible();
  await sheet.getByTestId("start-goal").click();
  await expect.poll(async () => (await stored(page)).goal).toMatchObject({ id: "cali28", days: 28, cali: { equip: "bar", lv: { push: 1, pull: 1 } } });

  // Train: Push day is waiting.
  await tab(page, "Train");
  const card = page.getByTestId("goal-today").filter({ visible: true });
  await expect(card).toContainText("Push day");
  await expect(card).toContainText("Push-up");
  await shot(page, "3-train", info);
  await card.getByTestId("start-goal-workout").click();

  // He does more than asked on push-ups: 15 on every set, which unlocks the next step.
  const push = page.locator(".card:visible", { has: page.getByRole("button", { name: "More for Push-up", exact: true }) }).first();
  // Bodyweight moves: the weight column is added weight, no plate calculator; holds count seconds.
  await expect(push.locator(".set-grid .head").nth(1)).toHaveText("+kg");
  await push.getByRole("button", { name: "More for Push-up", exact: true }).click();
  await expect(page.getByTestId("exercise-menu").getByRole("button", { name: "Plate calculator" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".scrim")).toHaveCount(0);
  const plank = page.locator(".card:visible", { has: page.getByRole("button", { name: "More for Plank", exact: true }) }).first();
  await expect(plank.locator(".set-grid .head").nth(2)).toHaveText("Sec");
  await shot(page, "3b-workout", info);
  for (let set = 1; set <= 4; set++) await push.getByLabel(`Set ${set} reps`).fill("15");
  // Tick every set; a finished exercise folds away, so always take the first one not done.
  const todo = page.locator(".check:not(.on)").filter({ visible: true });
  const n = await todo.count();
  for (let i = 0; i < n; i++) await todo.first().click();
  await finish(page);
  await expect(page.getByRole("status").filter({ hasText: "New step unlocked: Diamond push-up" })).toBeVisible();
  await expect.poll(async () => (await stored(page)).goal?.cali?.lv?.push).toBe(2);
  await expect(card).toContainText("Today's workout is done. Next: Pull day.");

  // The sheet shows the step he unlocked.
  await card.getByRole("button", { name: /About Calisthenics/ }).click();
  const mine = top(page).getByTestId("cali-path-push");
  await expect(mine).toContainText("Step 3 of 5");
  await expect(mine).toContainText("Do 12 on every set to unlock Archer push-up.");
  await mine.scrollIntoViewIfNeeded();
  await shot(page, "4-unlocked", info);
  await expect(page.locator("body")).not.toHaveCSS("overflow-x", "scroll");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(wide).toBe(false);
  expect(errors).toEqual([]);
});

test("Calisthenics: floor only, the halfway test moves paths on and shows how far you've come", async ({ page }, info) => {
  const errors = await open(page);
  // Start the plan, then jump to workout 8 (the halfway test).
  await tab(page, "Plan");
  await page.getByTestId("goals-card").filter({ visible: true }).click();
  await top(page).getByRole("button", { name: /^Calisthenics · 28 days/ }).click();
  const sheet = top(page);
  await sheet.getByRole("tab", { name: "Floor only" }).click();
  await sheet.getByLabel("Push-ups in a row").fill("8");
  await sheet.getByLabel("Squats in a row").fill("20");
  await sheet.getByLabel("Plank hold").fill("30");
  await sheet.getByTestId("start-goal").click();
  await expect.poll(async () => (await stored(page)).goal?.id).toBe("cali28");
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("calories-detector:v1")!);
    s.goal.done = 7;
    s.goal.start = new Date(Date.now() - 13 * 86400000).toISOString().slice(0, 10);
    localStorage.setItem("calories-detector:v1", JSON.stringify(s));
  });
  await page.reload();
  await tab(page, "Train");
  const card = page.getByTestId("goal-today").filter({ visible: true });
  await expect(card).toContainText("Halfway test");
  // No bar: the test has no pull-ups.
  await expect(card).not.toContainText("Pull-up");
  await card.getByTestId("start-goal-workout").click();
  const reps = (name: string) => page.locator(".card:visible", { has: page.getByRole("button", { name: `More for ${name}`, exact: true }) }).first().getByLabel("Set 1 reps");
  await reps("Push-up").fill("22");
  await reps("Bodyweight squat").fill("45");
  await reps("Plank").fill("70");
  // Tick every set; a finished exercise folds away, so always take the first one not done.
  const todo = page.locator(".check:not(.on)").filter({ visible: true });
  const n = await todo.count();
  for (let i = 0; i < n; i++) await todo.first().click();
  await finish(page);
  await expect.poll(async () => (await stored(page)).goal?.cali?.test).toMatchObject({ push: 22, squat: 45, plank: 70 });
  await card.getByRole("button", { name: /About Calisthenics/ }).click();
  const since = top(page).getByTestId("cali-tests");
  await expect(since).toContainText("Push-ups8 → 22");
  await expect(since).toContainText("Squats20 → 45");
  await expect(since).toContainText("Plank30s → 70s");
  await expect(since).not.toContainText("Pull-ups");
  await expect(top(page).getByTestId("cali-path-push")).toContainText("Step 3 of 5");
  await expect(top(page).getByTestId("cali-path-pull")).toContainText("Rows");
  await since.scrollIntoViewIfNeeded();
  await shot(page, "5-halfway", info);
  expect(errors).toEqual([]);
});
