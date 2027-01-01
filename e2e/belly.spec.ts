import { expect, test, type Page } from "./support/test";
import { audit, seedState, type Issue } from "./support/audit";

// Belly · 6 steps, from two sides: someone with a belly who saw the six-step video and wants to follow
// it in order, and a designer checking every screen keeps its spacing in all three languages.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;
const top = (page: Page) => page.getByRole("dialog").last();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));
const card = (page: Page, name: string) => page.getByTestId("workout-exercise").filter({ has: page.getByRole("button", { name: `More for ${name}`, exact: true }) }).first();
const shots = process.env.BELLY_SHOTS;
const snap = async (page: Page, n: string) => shots && (await page.screenshot({ path: `${shots}/${test.info().project.name.replace(/ /g, "")}-${n}.png` }));

async function open(page: Page, extra: object = {}) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addInitScript((s) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify({ ...seedState(), sessions: [], ...extra }));
  await page.goto("/");
  await expect(page.locator(".tabbar")).toBeVisible();
  return errors;
}
const train = (page: Page) => page.locator(".tabbar .tab").nth(2).click();
const plan = (page: Page) => page.locator(".tabbar .tab").nth(3).click();

async function openChallenge(page: Page, title: string) {
  await plan(page);
  await page.getByTestId("goals-card").filter({ visible: true }).click();
  await top(page).getByRole("button", { name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).click();
  return top(page);
}

const STEPS = ["Plank", "Dead bug", "Glute bridge", "Mountain climber", "Side plank"];
const MOVES: Record<string, string> = { Plank: "plank", "Dead bug": "deadBug", "Glute bridge": "bridge", "Mountain climber": "climber", "Side plank": "sidePlank", "Cobra stretch": "cobra" };

test("Belly: follows the six steps in order, watches the dead bug and side plank, stretches last", async ({ page }) => {
  const errors = await open(page);
  const sheet = await openChallenge(page, "Belly · 6 steps");
  await expect(sheet).toContainText("12 workouts");
  await expect(sheet).toContainText("Core · 3 a week");
  await expect(sheet.locator(".section-header", { hasText: "First workout: Plank to stretch" })).toBeVisible();
  await expect(sheet).toContainText("One round in this order, moves back to back, then the stretch.");
  for (const m of [...STEPS, "Cobra stretch"]) await expect(sheet).toContainText(m);
  await snap(page, "1-sheet");
  await sheet.getByTestId("start-goal").click();
  await expect.poll(async () => (await stored(page)).goal).toMatchObject({ id: "belly6", days: 28 });

  await train(page);
  const today = page.getByTestId("goal-today").filter({ visible: true });
  await expect(today).toContainText("Plank to stretch");
  await today.getByTestId("start-goal-workout").click();
  await expect(page.getByTestId("workout-bar")).toBeVisible();
  await expect(page.getByTestId("workout-exercise")).toHaveCount(6);
  // The same order as the video; the first five are one circuit, the stretch on its own.
  const names = await page.getByTestId("workout-exercise").evaluateAll((els) => els.map((el) => el.querySelector("[aria-label^='More for ']")?.getAttribute("aria-label")?.slice(9)));
  expect(names).toEqual([...STEPS, "Cobra stretch"]);
  for (const m of STEPS) await expect(card(page, m)).toContainText("Circuit");
  await expect(card(page, "Cobra stretch")).not.toContainText("Circuit");
  await expect(card(page, "Plank")).toContainText("30 s");
  await expect(card(page, "Side plank")).toContainText("20 s");
  await expect(card(page, "Plank")).toHaveClass(/\bnow\b/);
  await snap(page, "2-workout");

  // Every step shows its own move, not a stand-in.
  for (const [name, move] of Object.entries(MOVES)) {
    await card(page, name).getByTestId("ex-howto").click();
    await expect(top(page).locator('[data-testid="move-figure"], [data-testid="move-figure-3d"]')).toHaveAttribute("data-move", move);
    if (name === "Side plank") await snap(page, "4-side-plank");
    await page.keyboard.press("Escape");
    await expect(page.locator(".scrim")).toHaveCount(0);
  }

  // Straight through, no rest between moves.
  for (let i = 0; i < STEPS.length; i++) {
    await card(page, STEPS[i]).locator(".check:not(.on)").first().click();
    if (i < STEPS.length - 1) {
      await expect(page.getByRole("status").filter({ hasText: `Next: ${STEPS[i + 1]}` })).toBeVisible();
      await expect(card(page, STEPS[i + 1])).toHaveClass(/\bnow\b/);
      await expect(page.locator(".rest-bar")).toHaveCount(0);
    }
  }
  // One round only: a short rest, no "back to Plank", and the stretch is next.
  await expect(page.locator(".rest-bar")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "back to" })).toHaveCount(0);
  await expect(card(page, "Cobra stretch")).toHaveClass(/\bnow\b/);
  // A finished hold reads in seconds.
  await expect(page.getByTestId("workout-exercise").filter({ hasText: "Side plank" }).first()).toContainText("1 × 20 s");
  await snap(page, "3-round-done");

  const skip = page.getByRole("button", { name: "Skip", exact: true }).first();
  if (await skip.isVisible()) await skip.click({ timeout: 2000 }).catch(() => {});
  await card(page, "Cobra stretch").locator(".check:not(.on)").first().click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Workout summary" })).toBeVisible();
  await top(page).getByRole("button", { name: "Finish workout" }).click();
  await expect.poll(async () => (await stored(page)).goal?.done).toBe(1);
  await expect(today).toContainText("Plank to stretch");
  expect(errors).toEqual([]);
});

test("Belly, week 2: two rounds, a rest after each round, then the stretch once", async ({ page }) => {
  const errors = await open(page, { goal: { id: "belly6", start: "2026-01-01", days: 28, done: 3 } });
  await train(page);
  const today = page.getByTestId("goal-today").filter({ visible: true });
  await today.getByTestId("start-goal-workout").click();
  for (const m of STEPS) await expect(card(page, m).locator(".check")).toHaveCount(2);
  await expect(card(page, "Cobra stretch").locator(".check")).toHaveCount(1);
  for (const m of STEPS) await card(page, m).locator(".check:not(.on)").first().click();
  await expect(page.getByRole("status").filter({ hasText: "Round 1 of 2 done. Rest, then back to Plank" })).toBeVisible();
  await expect(page.locator(".rest-bar")).toBeVisible();
  await expect(card(page, "Plank")).toHaveClass(/\bnow\b/);
  expect(errors).toEqual([]);
});

const TITLE = { en: "Belly · 6 steps", ms: "Perut · 6 langkah", zh: "瘦肚子 · 6 步" };
for (const language of ["en", "ms", "zh"] as const) {
  test(`Designer (${language}): the six-step sheet, workout and animations keep their spacing`, async ({ page }) => {
    const errors = await open(page, { language });
    const issues: Issue[] = [];
    await openChallenge(page, TITLE[language]);
    await audit(page, `${language} · belly sheet`, issues);
    await snap(page, `${language}-1-sheet`);
    const start = top(page).getByTestId("start-goal");
    await start.scrollIntoViewIfNeeded();
    await audit(page, `${language} · belly first workout`, issues);
    await snap(page, `${language}-2-first`);
    await start.click();
    await expect.poll(async () => (await stored(page)).goal?.id).toBe("belly6");

    await train(page);
    await page.getByTestId("goal-today").filter({ visible: true }).getByTestId("start-goal-workout").click();
    await expect(page.getByTestId("workout-bar")).toBeVisible();
    await audit(page, `${language} · belly workout`, issues);
    await snap(page, `${language}-3-workout`);
    const tag = page.locator(".superset-tag").first();
    await expect(tag).toBeVisible();
    expect(await tag.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    // Hold targets ("30 s") stay on one line in their box.
    for (const el of await page.getByTestId("workout-exercise").locator("input.num-input").all()) {
      expect(await el.evaluate((e) => (e as HTMLInputElement).scrollWidth <= (e as HTMLInputElement).clientWidth + 1)).toBe(true);
    }
    const ex = page.getByTestId("workout-exercise");
    for (let i = 0; i < 6; i++) {
      await ex.nth(i).getByTestId("ex-howto").click();
      await expect(top(page).locator('[data-testid="move-figure"], [data-testid="move-figure-3d"]')).toBeVisible();
      if (i === 1 || i === 4 || i === 5) await audit(page, `${language} · belly how-to ${i}`, issues);
      if (i === 5) await snap(page, `${language}-4-cobra`);
      await page.keyboard.press("Escape");
      await expect(page.locator(".scrim")).toHaveCount(0);
    }
    for (let i = 0; i < 5; i++) await ex.nth(i).locator(".check:not(.on)").first().click();
    await expect(page.locator(".rest-bar")).toBeVisible();
    await audit(page, `${language} · belly rest`, issues);
    await snap(page, `${language}-5-rest`);
    expect(issues).toEqual([]);
    expect(errors).toEqual([]);
  });
}
