import { expect, test, type Page } from "@playwright/test";
import { dayKey, seedState } from "./support/audit";

// Stats on Profile: worked out from logged workouts, they go up when a workout is added, and the
// sheet explains each one. Checked in English and Malay.

const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name, exact: true }).click();
const value = async (page: Page, id: string) => Number(await page.getByTestId(`stat-${id}`).locator(".stat-num").innerText());

test("Stats: from logged workouts, rising with a new workout, explained in the sheet", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  const state = seedState();
  // A workout from 10 days ago, so there's a week to compare with (no arrows on a first estimate).
  const old = Date.now() - 10 * 864e5;
  state.sessions.push({ id: "old", date: dayKey(-10), title: "Upper", startedAt: old, endedAt: old + 3.6e6, kcal: 250, exercises: [{ id: "b", exerciseId: "b", name: "Barbell bench press", kind: "strength", met: 6, sets: [{ reps: 8, weightKg: 45, done: true }] }] } as (typeof state.sessions)[number]);
  await page.addInitScript((s) => {
    if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(state));
  await page.goto("/");
  await tab(page, "Profile");
  const card = page.getByTestId("stats-card");
  await expect(card).toBeVisible();
  await expect(card).toContainText("Your stats");
  const strength = await value(page, "strength");
  expect(strength).toBeGreaterThan(0);
  expect(await value(page, "endurance")).toBe(0);

  // Add a heavier squat day and a run from 2 days ago, as if logged then.
  await page.evaluate((day) => {
    const s = JSON.parse(localStorage.getItem("calories-detector:v1")!);
    const at = Date.now() - 2 * 864e5;
    s.sessions.push({
      id: "st1", date: day, title: "Legs", startedAt: at, endedAt: at + 3.6e6, kcal: 400,
      exercises: [
        { id: "q", exerciseId: "q", name: "Back squat", kind: "strength", met: 6, sets: [1, 2, 3, 4].map(() => ({ reps: 5, weightKg: 100, done: true })) },
        { id: "r", exerciseId: "r", name: "Jogging (8 km/h)", kind: "cardio", met: 8, minutes: 40 },
      ],
    });
    localStorage.setItem("calories-detector:v1", JSON.stringify(s));
  }, dayKey(-2));
  await page.reload();
  await tab(page, "Profile");
  await expect(card).toBeVisible();
  expect(await value(page, "strength")).toBeGreaterThan(strength);
  expect(await value(page, "endurance")).toBeGreaterThan(0);
  await expect(page.getByTestId("stat-endurance").locator(".stat-delta.up")).toBeVisible({ visible: (page.viewportSize()?.width ?? 400) > 380 });

  await card.click();
  const sheet = page.getByRole("dialog").last();
  await expect(sheet.getByTestId("stats-detail")).toBeVisible();
  await expect(sheet).toContainText("40 cardio minutes in 4 weeks");
  await expect(sheet).toContainText("hard sets a week");
  await expect(sheet).toContainText(/Best lift ≈ [\d.]+× body weight/);
  await sheet.getByRole("button", { name: /close/i }).first().click();

  // Malay
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("calories-detector:v1")!);
    s.language = "ms";
    localStorage.setItem("calories-detector:v1", JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole("navigation").getByRole("button").last().click();
  await expect(card).toContainText("Statistik anda");
  await expect(page.getByTestId("stat-strength")).toContainText("Kekuatan");
  expect(errors).toEqual([]);
});
