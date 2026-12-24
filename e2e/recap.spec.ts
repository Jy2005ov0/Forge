import { expect, test, type Page } from "./support/test";
import { dayKey, seedState } from "./support/audit";

// Your week: the report, progress and the recap card (a picture of the last seven days to share),
// all behind one card on Today.

const top = (page: Page) => page.getByRole("dialog").last();
const H = 3_600_000;
const bench = (daysAgo: number, kg: number) => {
  const at = Date.now() - daysAgo * 24 * H - H;
  return {
    id: `b${daysAgo}`, date: dayKey(-daysAgo), title: "Push", startedAt: at - H, endedAt: at, kcal: 320,
    exercises: [{ id: "x", exerciseId: "Barbell bench press", name: "Barbell bench press", kind: "strength", met: 5, sets: [{ reps: 5, weightKg: kg, done: true }] }],
  };
};

test("Your week: one place for the report, progress and the card to share", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  const state = { ...seedState(), sessions: [bench(20, 60), bench(3, 65), bench(1, 62.5)] };
  await page.addInitScript((s) => {
    if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(state));
  await page.goto("/");
  // No separate banner or second link: one "Your week" card on Today.
  await expect(page.getByTestId("recap-banner")).toHaveCount(0);
  await expect(page.locator(".progress-link").filter({ visible: true })).toHaveCount(1);
  await page.getByTestId("your-week").filter({ visible: true }).click();
  await expect(top(page)).toHaveAccessibleName("Your week");
  await expect(top(page).getByTestId("report-tip")).toBeVisible();
  await top(page).getByTestId("open-recap").click();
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
  // Progress (weight, water and streaks) opens from the same sheet.
  await top(page).getByTestId("open-progress").click();
  await expect(top(page)).toHaveAccessibleName("Progress");
  expect(errors).toEqual([]);
});
