import { expect, test, type Page } from "./support/test";
import { audit, seedState, type Issue } from "./support/audit";

// The live workout page, from two points of view:
// a long-time lifter getting through a real session (fold, swap, note, move, swipe away, finish),
// and a product designer checking the page holds together on every phone.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;
const top = (page: Page) => page.getByRole("dialog").last();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));
const card = (page: Page, name: string) => page.getByTestId("workout-exercise").filter({ has: page.getByRole("button", { name: `More for ${name}`, exact: true }) }).first();

function liveState(exercises: object[], extra: object = {}) {
  const now = Date.now();
  const d = new Date(now);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { ...seedState(), ...extra, sessions: [{ id: "live", date, title: "Push A", startedAt: now - 20 * 60_000, kcal: 0, exercises }], activeSessionId: "live" };
}
const lift = (id: string, name: string, kg: number, n: number, reps = 8) => ({ id, exerciseId: id, name, kind: "strength", met: 5, targetReps: String(reps), restSec: 90, sets: Array.from({ length: n }, () => ({ reps, weightKg: kg, done: false })) });

async function open(page: Page, state: object) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addInitScript((s) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(state));
  await page.goto("/");
  // Train is the third tab, in any language.
  await page.locator(".tabbar .tab").nth(2).click();
  await expect(page.getByTestId("workout-bar")).toBeVisible();
  return errors;
}

async function skipRest(page: Page) {
  const skip = page.getByRole("button", { name: "Skip", exact: true }).first();
  if (await skip.isVisible()) await skip.click({ timeout: 2000 }).catch(() => {});
}

async function tickAll(page: Page, name: string) {
  const todo = card(page, name).locator(".check:not(.on)");
  while (await todo.count()) {
    await todo.first().click();
    await skipRest(page);
  }
}

/** Drag a card to the right with the mouse, like a finger, grabbed by its name row near the top of the screen. */
async function swipeRight(page: Page, name: string, by = 220) {
  // Any sheet has finished closing, like a person waits for it.
  await expect(page.locator(".scrim")).toHaveCount(0);
  const c = card(page, name);
  const head = c.getByRole("button", { name: `More for ${name}`, exact: true });
  const start = (await head.boundingBox())!;
  await page.evaluate((top) => window.scrollBy({ top: top - 220, behavior: "instant" }), start.y);
  await page.waitForTimeout(250);
  const hb = (await head.boundingBox())!;
  const x = (await c.boundingBox())!.x + 12;
  const y = hb.y + hb.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x + (by * i) / 12, y + 1);
  await page.mouse.up();
}

test("Lifter: finishes bench, swaps a taken machine, leaves a note, reorders, swipes one away and back, then finishes", async ({ page }) => {
  const errors = await open(
    page,
    liveState([lift("bench", "Barbell bench press", 60, 3), lift("ohp", "Overhead press (barbell)", 35, 3), lift("pec", "Pec deck / machine fly", 40, 3, 12), lift("lat", "Dumbbell lateral raise", 10, 3, 15)]),
  );
  const bar = page.getByTestId("workout-bar");
  await expect(bar).toContainText("Set 1 of 12exercise 1 of 4");
  await expect(page.getByTestId("sets-done")).toHaveText(/^0\s*\/ 12$/);
  // The first exercise not finished is marked Now.
  await expect(card(page, "Barbell bench press")).toHaveClass(/now/);

  // Bench done: it folds to one line and Now moves on.
  await tickAll(page, "Barbell bench press");
  const folded = page.getByRole("button", { name: "Show sets of Barbell bench press" });
  await expect(folded).toBeVisible();
  await expect(folded).toContainText("3 × 8 @ 60 kg");
  await expect(card(page, "Overhead press (barbell)")).toHaveCount(1);
  await expect(page.getByTestId("workout-exercise").nth(1)).toHaveClass(/now/);
  await expect(bar).toContainText("Set 4 of 12exercise 2 of 4");
  await expect(page.getByTestId("sets-done")).toHaveText(/^3\s*\/ 12$/);
  // Tap the folded line to fix a set, then fold it again.
  await folded.click();
  await expect(page.getByRole("button", { name: "More for Barbell bench press" })).toBeVisible();
  await page.getByRole("button", { name: "Fold away" }).click();
  await expect(folded).toBeVisible();

  // One set of overhead press, then the menu: a note for next time.
  await card(page, "Overhead press (barbell)").locator(".check").first().click();
  await skipRest(page);
  await page.getByRole("button", { name: "More for Overhead press (barbell)" }).click();
  const menu = top(page).getByTestId("exercise-menu");
  await expect(menu.getByRole("button")).toContainText(["Swap exercise", "Add a note"]);
  await menu.getByRole("button", { name: "Add a note" }).click();
  await top(page).getByLabel("Note").fill("Belt on, grip just outside shoulders");
  await top(page).getByRole("button", { name: "Save note" }).click();
  await expect(card(page, "Overhead press (barbell)").getByTestId("exercise-note")).toHaveText("Belt on, grip just outside shoulders");
  await expect.poll(async () => Object.values((await stored(page)).exerciseNotes ?? {})).toEqual(["Belt on, grip just outside shoulders"]);

  // The pec deck is taken: swap it. Three options for the same muscles, then the sets carry over.
  await page.getByRole("button", { name: "More for Pec deck / machine fly" }).click();
  await top(page).getByTestId("exercise-menu").getByRole("button", { name: "Swap exercise" }).click();
  const swaps = top(page).getByTestId("workout-swap-list").getByRole("button");
  await expect(swaps).toHaveCount(3);
  await expect(top(page)).toContainText("Same muscles: chest.");
  // Nothing already in today's workout is offered.
  await expect(top(page).getByTestId("workout-swap-list")).not.toContainText("Barbell bench press");
  const pick = (await swaps.first().locator(".row-title").innerText()).trim();
  await swaps.first().click();
  await expect(page.getByRole("status").filter({ hasText: `Swapped to ${pick}` })).toBeVisible();
  await expect(page.getByRole("button", { name: "More for Pec deck / machine fly" })).toHaveCount(0);
  await expect(card(page, pick).locator(".check")).toHaveCount(3);
  await expect(page.getByTestId("workout-exercise").nth(2)).toContainText(pick);

  // Lateral raises first, then the swapped chest move: move it up one.
  await page.getByRole("button", { name: "More for Dumbbell lateral raise" }).click();
  await top(page).getByTestId("exercise-menu").getByRole("button", { name: "Move up" }).click();
  await expect(page.getByTestId("workout-exercise").nth(2)).toContainText("Dumbbell lateral raise");

  // Swipe the chest move right to drop it, then change his mind with Undo.
  await swipeRight(page, pick);
  const removed = page.getByRole("status").filter({ hasText: `Removed ${pick}` });
  await expect(removed).toBeVisible();
  // Its sets are gone from the count straight away.
  await expect(bar).toContainText("of 9");
  await removed.getByRole("button", { name: "Undo" }).click();
  await expect(bar).toContainText("of 12");
  await expect(page.getByTestId("workout-exercise").nth(3)).toContainText(pick);
  // A short drag snaps back and removes nothing.
  await swipeRight(page, pick, 60);
  await expect(page.getByRole("button", { name: `More for ${pick}` })).toHaveCount(1);
  // Remove from the menu works too.
  await page.getByRole("button", { name: `More for ${pick}` }).click();
  await top(page).getByTestId("exercise-menu").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: `More for ${pick}` })).toHaveCount(0);
  await expect(bar).toContainText("of 9");

  // Finish from the bar, any time.
  await bar.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("dialog", { name: "Workout summary" })).toBeVisible();
  await top(page).getByRole("button", { name: "Finish workout" }).click();
  if (await page.getByTestId("finish-warning").isVisible()) await top(page).getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByTestId("workout-bar")).toHaveCount(0);

  // Next time he does overhead press, the note is there.
  await expect.poll(async () => (await stored(page)).activeSessionId ?? null).toBe(null);
  // Before the app starts on the next load, put a new workout with overhead press in it.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("next")) return;
    sessionStorage.setItem("next", "1");
    const s = JSON.parse(localStorage.getItem("calories-detector:v1")!);
    const now = Date.now();
    s.sessions.unshift({ id: "next", date: s.sessions[0].date, title: "Push B", startedAt: now, kcal: 0, exercises: [{ id: "o2", exerciseId: "ohp", name: "Overhead press (barbell)", kind: "strength", met: 5, sets: [{ reps: 8, weightKg: 35, done: false }] }] });
    s.activeSessionId = "next";
    localStorage.setItem("calories-detector:v1", JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole("navigation").getByRole("button", { name: /^Train/ }).click();
  await expect(card(page, "Overhead press (barbell)").getByTestId("exercise-note")).toHaveText("Belt on, grip just outside shoulders");
  expect(errors).toEqual([]);
});

test("Lifter: warm-ups and plates from the menu; bodyweight days count reps, not 0 kg", async ({ page }) => {
  const errors = await open(page, liveState([lift("sq", "Back squat", 100, 3, 5), { ...lift("pu", "Push-up", 0, 2, 15) }, { ...lift("pl", "Pull-up", 0, 2, 6) }]));
  await page.getByRole("button", { name: "More for Back squat" }).click();
  const menu = top(page).getByTestId("exercise-menu");
  await menu.getByRole("button", { name: /^Add \d warm-up sets$/ }).click();
  await expect(card(page, "Back squat").locator(".check")).not.toHaveCount(3);
  // Warm-ups don't count as working sets.
  await expect(page.getByTestId("sets-done")).toHaveText(/^0\s*\/ 7$/);
  await page.getByRole("button", { name: "More for Back squat" }).click();
  await expect(top(page).getByTestId("exercise-menu").getByRole("button", { name: /warm-up/ })).toHaveCount(0);
  await top(page).getByTestId("exercise-menu").getByRole("button", { name: "Plate calculator" }).click();
  await expect(top(page)).toContainText(/plate/i);
  await top(page).getByRole("button", { name: /^Close$/ }).click();
  // Bodyweight moves: no plate calculator in their menu.
  await page.getByRole("button", { name: "More for Push-up" }).click();
  await expect(top(page).getByTestId("exercise-menu").getByRole("button", { name: "Plate calculator" })).toHaveCount(0);
  await top(page).getByRole("button", { name: /^Close$/ }).click();
  // Take the squat out; with only bodyweight sets done, the stat shows reps.
  await page.getByRole("button", { name: "More for Back squat" }).click();
  await top(page).getByTestId("exercise-menu").getByRole("button", { name: "Remove" }).click();
  await tickAll(page, "Push-up");
  await expect(page.locator(".stat", { hasText: "Reps" }).locator(".stat-value")).toHaveText("30");
  expect(errors).toEqual([]);
});

test("Designer: the bar, Now, folded lines, menu and sheets fit and never cover what you need", async ({ page }) => {
  const issues: Issue[] = [];
  const errors = await open(page, liveState([lift("bench", "Barbell bench press", 60, 2), lift("ohp", "Overhead press (barbell)", 35, 3), lift("row", "Seated cable row", 50, 3, 10), lift("lat", "Dumbbell lateral raise", 10, 3, 15)]));
  const bar = page.getByTestId("workout-bar");
  const nav = page.getByRole("navigation");
  // The bar sits above the tab bar, inside the screen, and Finish is a real touch target.
  const b = (await bar.boundingBox())!;
  const n = (await nav.boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(b.y + b.height).toBeLessThanOrEqual(n.y + 1);
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(vw);
  const fin = (await bar.getByRole("button", { name: "Finish" }).boundingBox())!;
  expect(fin.height).toBeGreaterThanOrEqual(44);
  // The title is one line; the stats read Time, Sets, Volume.
  const title = page.locator(".workout-title");
  const lh = parseFloat(await title.evaluate((e) => getComputedStyle(e).lineHeight));
  expect((await title.boundingBox())!.height).toBeLessThan(lh * 1.6);
  await expect(page.locator(".workout-screen .stat-label")).toHaveText(["Time", "Sets", "Volume"].map((s) => new RegExp(s)));
  await audit(page, "workout · start", issues);

  // Scrolled to the bottom, Add exercise is fully above the bar.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  const add = (await page.getByRole("button", { name: "Add exercise" }).boundingBox())!;
  expect(add.y + add.height).toBeLessThanOrEqual((await bar.boundingBox())!.y);
  await page.evaluate(() => window.scrollTo(0, 0));

  // After a set, the rest timer sits above the bar, not on it.
  await card(page, "Barbell bench press").locator(".check").first().click();
  const rest = page.locator(".rest-bar");
  await expect(rest).toBeVisible();
  await page.waitForTimeout(700); // let it slide up into place
  const r = (await rest.boundingBox())!;
  expect(r.y + r.height).toBeLessThanOrEqual((await bar.boundingBox())!.y + 1);
  await audit(page, "workout · resting", issues);
  await skipRest(page);
  await card(page, "Barbell bench press").locator(".check:not(.on)").first().click();
  await skipRest(page);
  await audit(page, "workout · one folded", issues);

  // Messages show above the bar.
  await page.getByRole("button", { name: "More for Dumbbell lateral raise" }).click();
  await audit(page, "workout · menu", issues);
  const rows = top(page).getByTestId("exercise-menu").getByRole("button");
  for (const box of await rows.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(44);
  await top(page).getByTestId("exercise-menu").getByRole("button", { name: "Remove" }).click();
  const toast = page.getByRole("status").filter({ hasText: "Removed Dumbbell lateral raise" });
  await expect(toast).toBeVisible();
  await page.waitForTimeout(700); // let it slide in
  const tb = (await toast.boundingBox())!;
  expect(tb.y + tb.height).toBeLessThanOrEqual((await bar.boundingBox())!.y + 1);
  await toast.getByRole("button", { name: "Undo" }).click();

  // The swap and note sheets.
  await page.getByRole("button", { name: "More for Seated cable row" }).click();
  await top(page).getByTestId("exercise-menu").getByRole("button", { name: "Swap exercise" }).click();
  await audit(page, "workout · swap", issues);
  await top(page).getByRole("button", { name: "Search all exercises" }).click();
  await top(page).getByLabel("Search exercises").fill("row");
  await expect(top(page).getByTestId("workout-swap-list").getByRole("button").first()).toBeVisible();
  await audit(page, "workout · swap search", issues);
  await top(page).getByRole("button", { name: /^Close$/ }).click();
  await page.getByRole("button", { name: "More for Seated cable row" }).click();
  await top(page).getByTestId("exercise-menu").getByRole("button", { name: "Add a note" }).click();
  await audit(page, "workout · note", issues);
  await top(page).getByRole("button", { name: /^Close$/ }).click();

  // Nothing wider than the phone, in light and dark.
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(wide, scheme).toBe(false);
    await audit(page, `workout · ${scheme}`, issues);
  }
  const blocking = issues.filter((i) => i.kind !== "tap-target-small");
  expect(blocking, blocking.map((i) => `[${i.screen}] ${i.kind}: ${i.detail}`).join("\n")).toEqual([]);
  expect(errors).toEqual([]);
});

// Longer words (Malay) and other scripts (Chinese), pounds, dark: spacing, overlap and spill checks on every part.
for (const language of ["ms", "zh"] as const) {
  test(`Designer (${language}): every part of the workout page keeps its spacing`, async ({ page }) => {
    const issues: Issue[] = [];
    const shots = process.env.WORKOUT_SHOTS;
    const snap = async (n: string) => shots && (await page.screenshot({ path: `${shots}/${test.info().project.name.replace(/ /g, "")}-${language}-${n}.png` }));
    const errors = await open(
      page,
      liveState([lift("bench", "Barbell bench press", 60, 2), lift("ohp", "Overhead press (barbell)", 35, 3), lift("row", "Seated cable row", 102.5, 3, 10)], {
        language,
        liftUnit: language === "ms" ? "lb" : "kg",
        exerciseNotes: { ohp: "Belt on, grip just outside shoulders, elbows slightly forward" },
      }),
    );
    const bar = page.getByTestId("workout-bar");
    // The bar text never spills out of its box, and Finish keeps its size.
    const spill = () => bar.locator(".workout-bar-text, .workout-bar-sub").evaluateAll((els) => els.some((e) => e.scrollWidth > e.clientWidth + 1));
    const finish = bar.locator(".workout-finish");
    expect((await finish.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // Every weight and reps box shows its whole number (77.2 lb, not "77.").
    const clipped = await page.locator(".workout-screen .set-grid .num-input").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => (e as HTMLInputElement).value));
    expect(clipped).toEqual([]);
    await audit(page, `${language} · start`, issues);
    await snap("1-start");
    // Fold the first, with Now on the next and the note showing.
    const todo = page.getByTestId("workout-exercise").first().locator(".check:not(.on)");
    while (await todo.count()) {
      await todo.first().click();
      await skipRest(page);
    }
    expect(await spill()).toBe(false);
    await audit(page, `${language} · folded`, issues);
    await snap("2-folded");
    // Resting: timer above the bar.
    await page.getByTestId("workout-exercise").nth(1).locator(".check").first().click();
    await page.waitForTimeout(700);
    const r = (await page.locator(".rest-bar").boundingBox())!;
    expect(r.y + r.height).toBeLessThanOrEqual((await bar.boundingBox())!.y + 1);
    await audit(page, `${language} · resting`, issues);
    await snap("3-resting");
    await skipRest(page);
    // Menu, note and swap sheets.
    await page.getByTestId("exercise-more").nth(1).click();
    await audit(page, `${language} · menu`, issues);
    await snap("4-menu");
    await top(page).getByTestId("exercise-menu").getByRole("button").nth(1).click();
    await audit(page, `${language} · note`, issues);
    await snap("5-note");
    await page.keyboard.press("Escape");
    await expect(page.locator(".scrim")).toHaveCount(0);
    await page.getByTestId("exercise-more").last().click();
    await top(page).getByTestId("exercise-menu").getByRole("button").first().click();
    await expect(top(page).getByTestId("workout-swap-list").getByRole("button").first()).toBeVisible();
    await audit(page, `${language} · swap`, issues);
    await snap("6-swap");
    await page.keyboard.press("Escape");
    await expect(page.locator(".scrim")).toHaveCount(0);
    await page.emulateMedia({ colorScheme: "dark" });
    await audit(page, `${language} · dark`, issues);
    await snap("7-dark");
    const blocking = issues.filter((i) => i.kind !== "tap-target-small");
    expect(blocking, blocking.map((i) => `[${i.screen}] ${i.kind}: ${i.detail}`).join("\n")).toEqual([]);
    expect(errors).toEqual([]);
  });
}
