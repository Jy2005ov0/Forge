import { expect, test, type Page } from "./support/test";
import { audit, seedState, type Issue } from "./support/audit";

// The drawn figure on an exercise's page: switch from the photos to it, it moves, a tap pauses it,
// and the choice is remembered for the next exercise. Runs on iPhone 14, iPhone SE and Pixel 7.

async function openLibrary(page: Page) {
  await page.addInitScript((s) => {
    try {
      if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
        localStorage.setItem("calories-detector:v1", s);
        sessionStorage.setItem("seeded", "1");
      }
    } catch {
      // about:blank has no storage
    }
  }, JSON.stringify(seedState()));
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: /^Train/ }).click();
  const add = page.getByRole("button", { name: "Add exercise" });
  const clockIn = page.locator("[data-tour=clock-in]");
  await expect(add.or(clockIn).first()).toBeVisible();
  if (!(await add.isVisible())) await clockIn.click();
  const lib = page.getByRole("dialog", { name: "Exercises" });
  await expect(async () => {
    if (!(await lib.isVisible())) await add.click();
    await expect(lib.getByPlaceholder(/Search .* exercises/)).toBeVisible({ timeout: 2000 });
  }).toPass();
  return lib;
}

const pose = (page: Page) => page.getByTestId("move-figure").locator("polyline.move-limb:not(.move-halo)").last().getAttribute("points");

test("Exercise animation: switch to it, it moves, tap to pause, remembered", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const issues: Issue[] = [];
  const lib = await openLibrary(page);
  await lib.getByPlaceholder(/Search .* exercises/).fill("Barbell bench press");
  await lib.getByRole("button", { name: /^Barbell bench press/ }).first().click();
  const detail = page.getByRole("dialog").last();
  // Photos first, with a switch to the animation.
  await expect(detail.getByTestId("exercise-picture")).toBeVisible();
  await detail.getByRole("tab", { name: "Animation" }).click();
  const figure = detail.getByTestId("move-figure");
  await expect(figure).toBeVisible();
  await expect(detail.getByTestId("exercise-picture")).toHaveCount(0);
  // It moves.
  const a = await pose(page);
  await expect.poll(() => pose(page)).not.toBe(a);
  await audit(page, "exercise page · animation", issues);
  // A tap pauses it and another starts it again.
  await figure.click();
  await expect(figure).toHaveAttribute("data-paused", "true");
  const still = await pose(page);
  await page.waitForTimeout(400);
  expect(await pose(page)).toBe(still);
  await figure.click();
  await expect(figure).toHaveAttribute("data-paused", "false");
  await expect.poll(() => pose(page)).not.toBe(still);

  // The next exercise opens on the animation too.
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await lib.getByPlaceholder(/Search .* exercises/).fill("Push-up");
  await lib.getByRole("button", { name: /^Push-up/ }).first().click();
  const next = page.getByRole("dialog").last();
  await expect(next.getByTestId("move-figure")).toBeVisible();
  await next.getByRole("tab", { name: "Photos" }).click();
  await expect(next.getByTestId("exercise-picture")).toBeVisible();
  await next.getByRole("button", { name: "Close", exact: true }).click();
  // An exercise without photos shows the figure, with no switch.
  await lib.getByPlaceholder(/Search .* exercises/).fill("Back squat");
  await lib.getByRole("button", { name: /^Back squat/ }).first().click();
  const squat = page.getByRole("dialog").last();
  await expect(squat.getByTestId("move-figure")).toBeVisible();
  await expect(squat.getByRole("tab", { name: "Photos" })).toHaveCount(0);
  await audit(page, "exercise page · animation only", issues);
  expect(issues).toEqual([]);
  expect(errors).toEqual([]);
});

test("Exercise animation: still for reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const lib = await openLibrary(page);
  await lib.getByPlaceholder(/Search .* exercises/).fill("Push-up");
  await lib.getByRole("button", { name: /^Push-up/ }).first().click();
  const detail = page.getByRole("dialog").last();
  await detail.getByRole("tab", { name: "Animation" }).click();
  await expect(detail.getByTestId("move-figure")).toHaveAttribute("data-paused", "true");
  const a = await pose(page);
  await page.waitForTimeout(500);
  expect(await pose(page)).toBe(a);
});
