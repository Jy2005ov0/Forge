import { expect, test, type Page } from "@playwright/test";
import { dayKey, seedState } from "./support/audit";

// The weekly recap: on Sunday and Monday Today offers "Your week is ready"; the card is a picture
// of the last seven days that can be shared. It's also in the weekly report.

const top = (page: Page) => page.getByRole("dialog").last();
const H = 3_600_000;
const bench = (daysAgo: number, kg: number) => {
  const at = Date.now() - daysAgo * 24 * H - H;
  return {
    id: `b${daysAgo}`, date: dayKey(-daysAgo), title: "Push", startedAt: at - H, endedAt: at, kcal: 320,
    exercises: [{ id: "x", exerciseId: "Barbell bench press", name: "Barbell bench press", kind: "strength", met: 5, sets: [{ reps: 5, weightKg: kg, done: true }] }],
  };
};

test("Weekly recap: Today offers the week's card on Sunday and Monday, and it can be shared", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  const state = { ...seedState(), sessions: [bench(20, 60), bench(3, 65), bench(1, 62.5)] };
  await page.addInitScript((s) => {
    (window as unknown as { __forgeRecapDay: boolean }).__forgeRecapDay = true;
    if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(state));
  await page.goto("/");
  const banner = page.getByTestId("recap-banner");
  await expect(banner).toContainText("Your week is ready");
  await expect(banner).toContainText("2 workouts");
  await banner.getByRole("button", { name: /Your week is ready/ }).click();
  const img = top(page).getByTestId("recap-card").locator("img");
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute("alt", /2 workouts, 120 minutes, 640 kcal/);
  // The picture is the full card size.
  expect(await img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([1080, 1350]);
  if (process.env.SH) await page.screenshot({ path: `${process.env.SH}/6-recap.png` });
  const download = page.waitForEvent("download");
  await top(page).getByTestId("recap-share").click();
  expect((await download).suggestedFilename()).toMatch(/^Forge-week-\d{4}-\d\d-\d\d\.png$/);
  await top(page).getByRole("button", { name: /^Close$/ }).click();
  // Hiding it keeps it hidden for this week.
  await banner.getByRole("button", { name: "Hide" }).click();
  await expect(banner).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.getByTestId("recap-banner")).toHaveCount(0);
  expect(errors).toEqual([]);
});
