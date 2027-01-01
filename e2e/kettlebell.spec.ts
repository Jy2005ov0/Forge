import { expect, test, type Page } from "./support/test";
import { audit, seedState, type Issue } from "./support/audit";

// Kettlebell · 28 days, from two sides: someone who has trained with a bell for years and wants a
// daily complex like the ones on Instagram, and a designer checking every screen keeps its spacing.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;
const top = (page: Page) => page.getByRole("dialog").last();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));
const card = (page: Page, name: string) => page.getByTestId("workout-exercise").filter({ has: page.getByRole("button", { name: `More for ${name}`, exact: true }) }).first();
const shots = process.env.KB_SHOTS;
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
// Tabs by position, so it works in any language: Train is the third, Plan the fourth.
const train = (page: Page) => page.locator(".tabbar .tab").nth(2).click();
const plan = (page: Page) => page.locator(".tabbar .tab").nth(3).click();

async function openChallenge(page: Page, title: string) {
  await plan(page);
  await page.getByTestId("goals-card").filter({ visible: true }).click();
  await top(page).getByRole("button", { name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).click();
  return top(page);
}

test("Kettlebell lifter: picks a 16 kg bell, does a circuit round by round, watches the clean, finishes", async ({ page }) => {
  const errors = await open(page);
  const sheet = await openChallenge(page, "Kettlebell · 28 days");
  await expect(sheet).toContainText("20 workouts");
  await expect(sheet).toContainText("One kettlebell · 5 a week");
  // She trains at an intermediate level: 12 kg is suggested and picked.
  await expect(sheet.getByTestId("kb-suggest")).toContainText("12 kg suits most people at your level");
  await expect(sheet.getByRole("tab", { name: "12 kg" })).toHaveAttribute("aria-selected", "true");
  // How the four weeks build up, then the full complex.
  const weeks = sheet.getByTestId("kb-weeks");
  await expect(weeks.locator(".kb-week")).toHaveCount(4);
  await expect(weeks).toContainText("Week 15 moves × 3 rounds");
  await expect(weeks).toContainText("Week 48 moves × 5 rounds");
  // She's been swinging for years: 16 kg.
  await sheet.getByRole("tab", { name: "16 kg" }).click();
  await expect(sheet.locator(".section-header", { hasText: "First workout: Power complex" })).toBeVisible();
  await expect(sheet).toContainText("3 rounds, moves back to back with no rest. Rest 2.5 min after each round.");
  await expect(sheet).toContainText("Kettlebell swing");
  await expect(sheet).toContainText("One-Arm Kettlebell Clean");
  await snap(page, "1-sheet");
  await sheet.getByTestId("start-goal").click();
  await expect.poll(async () => (await stored(page)).goal).toMatchObject({ id: "kb28", days: 28, kb: { kg: 16 } });

  // Train: today's complex is waiting.
  await train(page);
  const today = page.getByTestId("goal-today").filter({ visible: true });
  await expect(today).toContainText("Power complex");
  await today.getByTestId("start-goal-workout").click();
  await expect(page.getByTestId("workout-bar")).toBeVisible();
  const moves = ["Kettlebell deadlift", "Kettlebell swing", "One-Arm Kettlebell Clean", "Kettlebell high pull", "Kettlebell push press"];
  await expect(page.getByTestId("workout-exercise")).toHaveCount(5);
  for (const m of moves) {
    await expect(card(page, m)).toContainText("Circuit");
    await expect(card(page, m).getByLabel("Set 1 weight")).toHaveValue("16");
  }
  await expect(card(page, moves[0])).toHaveClass(/\bnow\b/);
  // The plan already gave her bell: no "First time? Start around 8 kg" telling her otherwise.
  await expect(page.getByTestId("starter-weight")).toHaveCount(0);
  await snap(page, "2-workout");

  // Round 1: one set of each, straight through. Now moves on each time, no rest until the round ends.
  for (let i = 0; i < moves.length; i++) {
    await card(page, moves[i]).locator(".check:not(.on)").first().click();
    if (i < moves.length - 1) {
      await expect(page.getByRole("status").filter({ hasText: `Next: ${moves[i + 1]}` })).toBeVisible();
      await expect(card(page, moves[i + 1])).toHaveClass(/\bnow\b/);
      await expect(page.locator(".rest-bar")).toHaveCount(0);
    }
  }
  await expect(page.getByRole("status").filter({ hasText: `Round 1 of 3 done. Rest, then back to ${moves[0]}` })).toBeVisible();
  await expect(page.locator(".rest-bar")).toBeVisible();
  await expect(card(page, moves[0])).toHaveClass(/\bnow\b/);
  await snap(page, "3-round-done");

  // Not sure about the clean: tap it and watch it, with a real kettlebell in the hand.
  await card(page, moves[2]).getByTestId("ex-howto").click();
  const how = top(page);
  // In 3D: a bell (a ball) with its handle (a ring), and no barbell plates.
  const kit = how.getByTestId("move-figure-3d").locator("canvas");
  await expect(kit).toHaveAttribute("data-kit", /\bball\b.*\bring\b/);
  await expect(kit).not.toHaveAttribute("data-kit", /disc/);
  // And in the drawing.
  await how.getByRole("tab", { name: "Animation" }).click();
  await expect(how.locator(".move-kb-ball").first()).toBeVisible();
  await expect(how.locator(".move-plate")).toHaveCount(0);
  await how.getByRole("tab", { name: "3D" }).click();
  await snap(page, "4-clean");
  await page.keyboard.press("Escape");
  await expect(page.locator(".scrim")).toHaveCount(0);

  // The other two rounds, then Finish.
  const skip = page.getByRole("button", { name: "Skip", exact: true }).first();
  if (await skip.isVisible()) await skip.click({ timeout: 2000 }).catch(() => {});
  const todo = page.locator(".check:not(.on)").filter({ visible: true });
  const n = await todo.count();
  for (let i = 0; i < n; i++) await todo.first().click();
  if (await skip.isVisible()) await skip.click({ timeout: 2000 }).catch(() => {});
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Workout summary" })).toBeVisible();
  await top(page).getByRole("button", { name: "Finish workout" }).click();
  await expect.poll(async () => (await stored(page)).goal?.done).toBe(1);
  await expect(today).toContainText("Squat and press complex");
  // The bell she picked is in the challenge sheet.
  await today.getByRole("button", { name: /About Kettlebell/ }).click();
  await expect(top(page)).toContainText("Your kettlebell: 16 kg");
  expect(errors).toEqual([]);
});

test("Kettlebell lifter in pounds: bells come in round pounds, and the workout shows 35 lb, not 35.3", async ({ page }) => {
  const errors = await open(page, { liftUnit: "lb" });
  const sheet = await openChallenge(page, "Kettlebell · 28 days");
  await expect(sheet.getByTestId("kb-suggest")).toContainText("In lb. 26 lb suits");
  await sheet.getByRole("tab", { name: "35 lb" }).click();
  await sheet.getByTestId("start-goal").click();
  await train(page);
  await page.getByTestId("goal-today").filter({ visible: true }).getByTestId("start-goal-workout").click();
  await expect(card(page, "Kettlebell swing").getByLabel("Set 1 weight")).toHaveValue("35");
  expect(errors).toEqual([]);
});

const TITLE = { en: "Kettlebell · 28 days", ms: "Kettlebell · 28 hari", zh: "壶铃 · 28 天" };
for (const language of ["en", "ms", "zh"] as const) {
  test(`Designer (${language}): the kettlebell sheet, workout and animations keep their spacing`, async ({ page }) => {
    const errors = await open(page, { language, liftUnit: language === "ms" ? "lb" : "kg" });
    const issues: Issue[] = [];
    const sheet = await openChallenge(page, TITLE[language]);
    await audit(page, `${language} · kb sheet`, issues);
    // The bell picker: five sizes in one row, none cut off.
    const tabs = sheet.getByRole("tablist").first().getByRole("tab");
    await expect(tabs).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      const fits = await tabs.nth(i).evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
      expect(fits, `bell ${i}`).toBe(true);
    }
    const weeks = sheet.getByTestId("kb-weeks");
    await weeks.scrollIntoViewIfNeeded();
    // Each week on one line: the label and the moves × rounds never overlap.
    for (const row of await weeks.locator(".kb-week").all()) {
      const [a, b] = [await row.locator("b").boundingBox(), await row.locator("span").boundingBox()];
      expect(a!.x + a!.width, "week label and text overlap").toBeLessThanOrEqual(b!.x + 1);
      // "Minggu 1" stays on one line.
      const lh = await row.locator("b").evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.3);
      expect(a!.height, "week label wraps").toBeLessThan(lh * 1.5);
    }
    await audit(page, `${language} · kb weeks`, issues);
    await snap(page, `${language}-1-sheet`);
    await sheet.getByTestId("start-goal").scrollIntoViewIfNeeded();
    await audit(page, `${language} · kb first workout`, issues);
    await snap(page, `${language}-2-first`);
    await sheet.getByTestId("start-goal").click();
    await expect.poll(async () => (await stored(page)).goal?.id).toBe("kb28");

    await train(page);
    await page.getByTestId("goal-today").filter({ visible: true }).getByTestId("start-goal-workout").click();
    await expect(page.getByTestId("workout-bar")).toBeVisible();
    await audit(page, `${language} · kb workout`, issues);
    await snap(page, `${language}-3-workout`);
    // The circuit tag and the name share a line without spilling.
    const tag = page.locator(".superset-tag").first();
    await expect(tag).toBeVisible();
    expect(await tag.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    // End of round 1: the round toast sits above the bar and the rest timer.
    const n = await page.getByTestId("workout-exercise").count();
    for (let i = 0; i < n; i++) await page.getByTestId("workout-exercise").nth(i).locator(".check:not(.on)").first().click();
    await expect(page.locator(".rest-bar")).toBeVisible();
    await page.waitForTimeout(700);
    const [toast, bar] = [await page.locator(".toast").last().boundingBox(), await page.getByTestId("workout-bar").boundingBox()];
    expect(toast!.y + toast!.height, "toast above the workout bar").toBeLessThanOrEqual(bar!.y + 1);
    const rest = await page.locator(".rest-bar").boundingBox();
    expect(toast!.y + toast!.height, "toast covers the rest timer").toBeLessThanOrEqual(rest!.y + 1);
    await audit(page, `${language} · kb round done`, issues);
    await snap(page, `${language}-4-round`);
    // Every move's animation draws a kettlebell.
    for (let i = 0; i < n; i++) {
      await page.getByTestId("workout-exercise").nth(i).getByTestId("ex-howto").click();
      await expect(top(page).getByTestId("move-figure-3d").locator("canvas")).toHaveAttribute("data-kit", /\bball\b.*\bring\b/);
      if (i === 0) await audit(page, `${language} · kb how-to`, issues);
      await page.keyboard.press("Escape");
      await expect(page.locator(".scrim")).toHaveCount(0);
    }
    expect(issues).toEqual([]);
    expect(errors).toEqual([]);
  });
}
