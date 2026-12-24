import { expect, test, type Page } from "./support/test";
import { dayKey, seedState } from "./support/audit";

// Cook a recipe, the records timeline, "take it easy" days, and workout buddies.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;
const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name: new RegExp(`^${name}`) }).click();
const top = (page: Page) => page.getByRole("dialog").last();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));
const H = 3_600_000;

async function open(page: Page, extra: object = {}) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addInitScript((s) => {
    if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify({ ...seedState(), ...extra }));
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();
  return errors;
}

test("Cook a recipe: ingredients and portions become a food to log by the portion", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Food");
  await page.getByTestId("recipe-tile").click();
  const sheet = top(page);
  await sheet.getByTestId("recipe-name").fill("Mum's chicken rice");
  for (const q of ["chicken breast", "white rice"]) {
    await sheet.getByRole("button", { name: "Add food" }).click();
    await top(page).getByPlaceholder("Search foods").fill(q);
    await top(page).locator(".row").first().click();
  }
  await expect(sheet.locator(".row-title")).toHaveCount(2);
  await sheet.getByRole("button", { name: "More Portions" }).click();
  await expect(sheet.getByTestId("recipe-portion")).toContainText("kcal");
  if (process.env.SH) await page.screenshot({ path: `${process.env.SH}/9-recipe.png` });
  const perPortion = Number(await sheet.getByTestId("recipe-portion").locator(".big-number").textContent());
  expect(perPortion).toBeGreaterThan(50);
  await sheet.getByTestId("recipe-save").click();
  await expect(page.getByRole("status").filter({ hasText: "Mum's chicken rice saved to My Foods" })).toBeVisible();
  await expect.poll(async () => (await stored(page)).customFoods?.some((f: { name: string; category: string; servings: { label: string }[] }) => f.name === "Mum's chicken rice" && f.category === "My Recipes" && f.servings[0].label === "1 portion")).toBe(true);
  expect(errors).toEqual([]);
});

test("Records timeline and a rest-day suggestion after a bad night", async ({ page }) => {
  const bench = (daysAgo: number, kg: number) => {
    const at = Date.now() - daysAgo * 24 * H;
    return { id: `b${daysAgo}`, date: dayKey(-daysAgo), title: "Push", startedAt: at - H, endedAt: at, kcal: 300, exercises: [{ id: "x", exerciseId: "Barbell bench press", name: "Barbell bench press", kind: "strength", met: 5, sets: [{ reps: 5, weightKg: kg, done: true }] }] };
  };
  const errors = await open(page, {
    sessions: [bench(30, 60), bench(20, 65), bench(3, 67.5), bench(2, 70), bench(1, 72.5)],
    days: [{ id: dayKey(0), waterMl: 0, sleepH: 4.5, energy: 2, mood: 3 }],
  });
  await tab(page, "Train");
  // Short sleep, low energy and three days of training in a row: rest is suggested.
  const card = page.getByTestId("readiness");
  await expect(card).toContainText("A rest day would do you good");
  await expect(card).toContainText("short sleep, low energy, no rest day in a while");
  if (process.env.SH) {
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.SH}/10-rest-day.png` });
  }
  // The records timeline: four times the bench went up.
  await page.getByTestId("records-more").click();
  await expect(top(page).getByTestId("records-timeline")).toContainText("4 records so far");
  await expect(top(page).getByTestId("records-timeline").locator(".row").first()).toContainText("72.5 kg × 5");
  await page.waitForTimeout(500);
  if (process.env.SH) await page.screenshot({ path: `${process.env.SH}/11-records-timeline.png` });
  await top(page).getByRole("button", { name: /^Close$/ }).click();
  // Recovery: an easy walk and a stretch.
  await card.getByTestId("recovery-session").click();
  await expect(page.getByRole("heading", { name: "Recovery" })).toBeVisible();
  await expect(page.locator(".card", { hasText: "Stretching / mobility" }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("Workout buddies: add a friend from their code, cheer them, and keep the newest code", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const errors = await open(page);
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined }));
  const code = (card: object) => `FORGE-BUDDY:${Buffer.from(JSON.stringify(card)).toString("base64url")}`;
  const aisyah = { v: 1, id: "friend-1", name: "Aisyah", at: Date.now() - 86400000, weekStreak: 3, logStreak: 5, weekWorkouts: 4, weekMinutes: 190, cardio: 80, last: { title: "Legs", date: dayKey(-1) } };
  await tab(page, "Train");
  await page.getByTestId("buddies-row").filter({ visible: true }).click();
  const sheet = top(page);
  // My own code is copied to share.
  await sheet.getByTestId("share-buddy-code").click();
  await expect(page.getByRole("status").filter({ hasText: "Buddy code copied" })).toBeVisible();
  const mine = await page.evaluate(() => navigator.clipboard.readText());
  expect(mine).toMatch(/FORGE-BUDDY:[A-Za-z0-9_-]+/);
  // Pasting my own code doesn't add me.
  await sheet.getByTestId("buddy-code").fill(mine);
  await sheet.getByTestId("add-buddy").click();
  await expect(page.getByRole("status").filter({ hasText: "That's your own code." })).toBeVisible();
  // A friend's code, inside their message.
  await sheet.getByTestId("buddy-code").fill(`Add me as a workout buddy on Forge: ${code(aisyah)}`);
  await sheet.getByTestId("add-buddy").click();
  await expect(sheet.getByTestId("buddy-list")).toContainText("Aisyah");
  await expect(sheet.getByTestId("buddy-list")).toContainText("🔥 3");
  await expect(sheet.getByTestId("buddy-list")).toContainText("4 workouts, 190 min this week");
  // An older code doesn't overwrite a newer one; a newer one updates.
  await sheet.getByTestId("buddy-code").fill(code({ ...aisyah, at: aisyah.at - 1000, weekWorkouts: 1 }));
  await sheet.getByTestId("add-buddy").click();
  await expect(page.getByRole("status").filter({ hasText: "You already have a newer code from Aisyah." })).toBeVisible();
  await sheet.getByTestId("buddy-code").fill(code({ ...aisyah, at: Date.now(), weekWorkouts: 5 }));
  await sheet.getByTestId("add-buddy").click();
  await expect(sheet.getByTestId("buddy-list")).toContainText("5 workouts");
  await expect(sheet.getByTestId("buddy-list").locator(".row")).toHaveCount(1);
  if (process.env.SH) await page.screenshot({ path: `${process.env.SH}/12-buddies.png` });
  // Cheer: the message is ready to send.
  await sheet.getByRole("button", { name: "Cheer Aisyah" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("Aisyah, 3 weeks in a row of training");
  await sheet.getByRole("button", { name: "Remove Aisyah" }).click();
  await expect(sheet.getByTestId("buddy-list")).toHaveCount(0);
  expect(errors).toEqual([]);
});
