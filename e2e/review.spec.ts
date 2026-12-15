import { expect, test, type Page } from "@playwright/test";
import { seedState } from "./support/audit";

// Fixes from a first-week review: a Today you can rearrange, a first weight for new lifts,
// a check-in that steps aside later in the day, and the Asian BMI scale explained.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;

async function open(page: Page, state: object = seedState()) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addInitScript((s) => {
    try {
      if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
        localStorage.setItem("calories-detector:v1", s);
        sessionStorage.setItem("seeded", "1");
      }
    } catch {
      // about:blank has no storage
    }
  }, JSON.stringify(state));
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();
  return errors;
}

const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name, exact: true }).click();
const top = async (page: Page, sel: string) => (await page.locator(sel).filter({ visible: true }).first().boundingBox())!.y;

test("Edit Today: hide a card, move another to the top, and Reset puts it all back", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("[data-tour=water]:visible")).toHaveCount(1);
  expect(await top(page, "[data-tour=water]")).toBeLessThan(await top(page, "[data-tour=meals]"));

  await page.getByTestId("customise-today").click();
  const sheet = page.getByRole("dialog", { name: "Edit Today" });
  await expect(sheet.getByTestId("today-layout")).toBeVisible();
  // The log bar and the meals can't be turned off.
  await expect(sheet.getByRole("switch", { name: "Show Meals" })).toHaveCount(0);
  await expect(sheet.getByText("Always on")).toHaveCount(2);

  await sheet.getByRole("switch", { name: "Show Water and progress" }).click();
  for (let i = 0; i < 6; i++) await sheet.getByRole("button", { name: "Move Meals up" }).click();
  await expect(sheet.getByRole("button", { name: "Move Meals up" })).toBeDisabled();
  await sheet.getByRole("button", { name: "Close", exact: true }).click();

  await expect(page.locator("[data-tour=water]:visible")).toHaveCount(0);
  expect(await top(page, "[data-tour=meals]")).toBeLessThan(await top(page, "[data-tour=log-tiles]"));

  // It stays that way after a reload.
  await page.reload();
  await expect(page.locator("[data-tour=meals]:visible")).toBeVisible();
  await expect(page.locator("[data-tour=water]:visible")).toHaveCount(0);

  // Reset brings back the usual order.
  await page.getByTestId("customise-today").click();
  await page.getByRole("dialog", { name: "Edit Today" }).getByRole("button", { name: "Reset" }).click();
  await page.getByRole("dialog", { name: "Edit Today" }).getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator("[data-tour=water]:visible")).toHaveCount(1);
  expect(await top(page, "[data-tour=water]")).toBeLessThan(await top(page, "[data-tour=meals]"));
  expect(errors).toEqual([]);
});

test("A first lift with no history suggests a starting weight, and one tap fills the sets", async ({ page }) => {
  const errors = await open(page, { ...seedState(), sessions: [] });
  await tab(page, "Train");
  await page.getByRole("button", { name: /Clock in & start/ }).click();
  // No "Clocked in" toast covering the screen; the time is in the subtitle.
  await expect(page.getByRole("status").filter({ hasText: "Clocked in" })).toHaveCount(0);

  const hint = page.getByTestId("starter-weight").filter({ visible: true }).first();
  await expect(hint).toContainText(/First time\? Start around [\d.]+ kg and stop with 2–3 reps to spare\./);
  const kg = (await hint.innerText()).match(/around ([\d.]+) kg/)![1];
  // Pin the exercise's own card: the hint goes away once the weight is filled in.
  await hint.evaluate((el) => el.closest(".card")!.setAttribute("data-e2e", "first-lift"));
  const card = page.locator(".card[data-e2e=first-lift]");
  await hint.getByRole("button", { name: `Use ${kg} kg` }).click();
  await expect(card.getByLabel("Set 1 weight").filter({ visible: true })).toHaveValue(kg);
  await expect(card.getByLabel("Set 2 weight").filter({ visible: true })).toHaveValue(kg);
  await expect(card.getByTestId("starter-weight")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Check-in: folds to one line in the afternoon, and mood alone can be saved without a made-up sleep", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-12T15:00:00+08:00") });
  await page.clock.resume();
  const errors = await open(page, { ...seedState(), days: [] });
  const checkin = page.getByTestId("checkin");
  await expect(checkin).toContainText("Daily check-in");
  await expect(checkin).toContainText("Sleep, mood and energy");
  await expect(checkin.getByTestId("sleep-clock")).toHaveCount(0);

  await checkin.click();
  await expect(checkin.getByTestId("sleep-clock")).toContainText("drag to set");
  await expect(checkin.getByRole("button", { name: "Save check-in" })).toBeDisabled();
  await checkin.getByRole("radio", { name: "Mood 4 of 5" }).click();
  await checkin.getByRole("button", { name: "Save check-in" }).click();
  await expect(checkin).not.toContainText("Slept");
  await expect(checkin).toContainText("🙂");
  expect(errors).toEqual([]);
});

test("BMI 23–25 is explained as overweight on the Asian scale", async ({ page }) => {
  // Aisyah: 162 cm, 61 kg → BMI 23.2.
  const errors = await open(page);
  const body = page.getByRole("button", { name: /Body check · BMI 23\.2/ });
  await expect(body).toContainText("Overweight (Asian scale)");
  await expect(body).toHaveAccessibleName(/Overweight on the Asian scale \(healthy is under 23\)/);
  await tab(page, "Profile");
  await expect(page.getByText("Overweight (Asian scale)").filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
