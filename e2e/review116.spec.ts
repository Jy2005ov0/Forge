import { expect, test, type Page } from "./support/test";
import { dayKey, openSettings, seedState } from "./support/audit";

// Fixes from a designer's review: settings in one place, one way to clock in, a check before
// finishing a half-done workout, no RPE for beginners, honest early stats, bigger food tabs and a
// problem report to send.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;

async function open(page: Page, state: object = seedState(), extra: Record<string, string> = {}) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addInitScript(
    ([s, more]) => {
      try {
        if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
          localStorage.setItem("calories-detector:v1", s as string);
          for (const [k, v] of Object.entries(more as Record<string, string>)) localStorage.setItem(k, v);
          sessionStorage.setItem("seeded", "1");
        }
      } catch {
        // about:blank has no storage
      }
    },
    [JSON.stringify(state), extra] as const,
  );
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();
  return errors;
}

const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name: new RegExp(`^${name}`) }).click();
const top = (page: Page) => page.getByRole("dialog").last();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));
const lift = (name: string, sets: object[]) => ({ id: name, exerciseId: name, name, kind: "strength", met: 5, sets });
const set = (done: boolean) => ({ reps: 8, weightKg: 40, done });
const H = 3_600_000;

test("Settings: look, reminders, language, watch & band and data sit behind one button on Profile", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Profile");
  // Profile itself is about you: no look picker or reminders on it.
  await expect(page.getByRole("radio", { name: /Ember/ }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Meal reminders" }).filter({ visible: true })).toHaveCount(0);

  await openSettings(page);
  const sheet = page.getByTestId("settings");
  for (const h of ["Appearance", "Watch & band", "Reminders", "Language", "Data"]) await expect(sheet.locator(".section-header", { hasText: h }).first()).toBeAttached();
  await expect(sheet.getByRole("tablist", { name: "Appearance" })).toBeVisible();
  await expect(sheet.getByRole("radio", { name: /Ember/ })).toBeVisible();
  await expect(sheet.getByTestId("devices-row")).toBeAttached();
  await expect(sheet.getByRole("switch", { name: "Meal reminders" })).toBeAttached();
  // Nothing has gone wrong, so there's no problem report to send.
  await expect(sheet.getByTestId("problem-report")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Problem report: errors are kept on the phone, can be sent as a file, and cleared", async ({ page }) => {
  const log = [
    { at: "2026-12-14T10:00:00.000Z", version: "1.1.6", where: "screen", message: "Cannot read properties of undefined", stack: "TypeError: Cannot read…" },
    { at: "2026-12-14T11:00:00.000Z", version: "1.1.6", where: "promise", message: "Load failed" },
  ];
  const errors = await open(page, seedState(), { "forge:crash-log": JSON.stringify(log) });
  await tab(page, "Profile");
  await openSettings(page);
  const row = page.getByTestId("problem-report");
  await expect(row).toContainText("Send a problem report");
  await expect(row).toContainText("2 errors were recorded on this phone");

  const download = page.waitForEvent("download");
  await row.getByRole("button", { name: /Send a problem report/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^Forge-problems-\d{4}-\d{2}-\d{2}\.txt$/);
  const text = await (await import("node:fs")).promises.readFile((await file.path())!, "utf8");
  expect(text).toContain("Entries: 2");
  expect(text).toContain("Cannot read properties of undefined");

  await row.getByRole("button", { name: "Clear the report" }).click();
  await expect(page.getByTestId("problem-report")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("forge:crash-log"))).toBeNull();
  expect(errors).toEqual([]);
});

test("Finishing with most sets still to do asks once; a second tap saves it", async ({ page }) => {
  const s = seedState() as Record<string, unknown>;
  const active = {
    id: "live",
    date: dayKey(0),
    title: "Push",
    startedAt: Date.now() - 20 * 60_000,
    kcal: 0,
    exercises: [lift("Barbell bench press", [set(true), set(false)]), lift("Overhead press (barbell)", [set(false), set(false)]), lift("Triceps pushdown", [set(false), set(false)])],
  };
  const errors = await open(page, { ...s, sessions: [active, ...(s.sessions as object[])], activeSessionId: "live" });
  await tab(page, "Train");
  await page.locator("[data-tour=clock-out]").filter({ visible: true }).click();
  const sheet = top(page);
  await sheet.getByRole("button", { name: "Finish workout" }).click();
  await expect(sheet.getByTestId("finish-warning")).toContainText("You've done 1 of 6 sets");
  // Still running.
  expect((await stored(page)).activeSessionId).toBe("live");
  await sheet.getByRole("button", { name: "Finish workout" }).click();
  await expect.poll(async () => (await stored(page)).activeSessionId).toBeNull();
  expect((await stored(page)).sessions.find((x: { id: string }) => x.id === "live").endedAt).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("Beginners don't see the RPE column; it's there once they're more experienced", async ({ page }) => {
  const s = seedState() as Record<string, unknown> & { profile: Record<string, unknown> };
  const active = { id: "live", date: dayKey(0), title: "Push", startedAt: Date.now() - 600_000, kcal: 0, exercises: [lift("Barbell bench press", [set(false), set(false)])] };
  const errors = await open(page, { ...s, profile: { ...s.profile, experience: "beginner" }, sessions: [active, ...(s.sessions as object[])], activeSessionId: "live" });
  await tab(page, "Train");
  await expect(page.getByTestId("set-type").filter({ visible: true })).toHaveCount(2);
  await expect(page.getByRole("combobox", { name: /effort \(RPE\)/ })).toHaveCount(0);
  await expect(page.locator(".set-grid.no-rpe").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Plates for/ }).filter({ visible: true }).first()).toContainText("Plate calculator");
  expect(errors).toEqual([]);
});

test("Train has one way to clock in without a plan, and it starts a workout", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Train");
  const clockIn = page.locator('[data-tour="clock-in"]').filter({ visible: true });
  await expect(clockIn).toHaveCount(1);
  await clockIn.click();
  await expect.poll(async () => (await stored(page)).activeSessionId).not.toBeNull();
  expect(errors).toEqual([]);
});

test("Stats: one workout gives a first estimate with bars and no arrows; three settle it into the chart", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Profile");
  const card = page.getByTestId("stats-card").filter({ visible: true });
  await expect(card.getByTestId("stats-early")).toContainText("First estimate from 1 of 3 workouts");
  await expect(card.locator(".stats-radar")).toHaveCount(0);
  // No "up since last week" on a first estimate.
  await expect(card.locator(".delta, .stat-delta").filter({ visible: true })).toHaveCount(0);

  const older = (days: number) => ({
    id: `old${days}`,
    date: dayKey(-days),
    title: "Upper",
    startedAt: Date.now() - days * 24 * H - H,
    endedAt: Date.now() - days * 24 * H,
    kcal: 250,
    exercises: [lift("Barbell bench press", [set(true), set(true), set(true)])],
  });
  const s = seedState() as Record<string, unknown>;
  await page.evaluate((st) => {
    localStorage.setItem("calories-detector:v1", st);
  }, JSON.stringify({ ...s, sessions: [...(s.sessions as object[]), older(9), older(12)] }));
  await page.reload();
  await tab(page, "Profile");
  await expect(page.getByTestId("stats-card").filter({ visible: true }).locator(".stats-radar")).toBeVisible();
  await expect(page.getByTestId("stats-early")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Food lists are big, scrollable tabs: Recent, Favourites, My Meals, My Foods and Browse", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Food");
  const lists = page.getByRole("tablist", { name: "Food lists" }).filter({ visible: true });
  await expect(lists.getByRole("tab")).toHaveText(["Recent", "Favourites", "My Meals", "My Foods", "Browse"]);
  for (const box of await lists.getByRole("tab").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(40);
  await lists.getByRole("tab", { name: "My Meals" }).click();
  await expect(lists.getByRole("tab", { name: "My Meals" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Post-gym bowl").filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("A new user's Today starts without the meal idea, and Customise says a card is off", async ({ page }) => {
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addLocatorHandler(page.locator(".page.current").getByTestId("tab-tip"), (tip) => tip.getByTestId("tab-tip-close").click());
  await page.goto("/");
  await page.getByRole("region", { name: "Welcome guide" }).getByRole("button", { name: "Skip" }).click();
  await page.getByLabel("Name").filter({ visible: true }).fill("Amir");
  await page.getByRole("tab", { name: "Male", exact: true }).filter({ visible: true }).first().click();
  await page.getByLabel("Age").filter({ visible: true }).fill("30");
  await page.getByLabel("Height").filter({ visible: true }).fill("172");
  await page.getByLabel("Weight", { exact: true }).filter({ visible: true }).fill("75");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /Maintain & tone/ }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  // Activity isn't picked for you: it sets the calorie target.
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await expect(page.getByText("Not sure? If you sit most of the day").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: /Lightly active/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Build my plan" }).click();
  await expect(page.getByRole("heading", { name: /Good \w+, Amir/ })).toBeVisible();
  await expect(page.getByTestId("meal-ideas").filter({ visible: true })).toHaveCount(0);
  await expect(page.getByTestId("customise-today")).toContainText("1 card off");
});
