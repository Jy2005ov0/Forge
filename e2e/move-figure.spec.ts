import { expect, test, type Page } from "./support/test";
import { audit, seedState, type Issue } from "./support/audit";

// The drawn figure on an exercise's page: shown first for every exercise, sport and activity; it moves,
// a tap pauses it, and choosing the photos instead is remembered for the next exercise. Runs on iPhone 14, iPhone SE and Pixel 7.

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

// The whole figure's outline: changes whenever any part of it moves.
const pose = (page: Page) => page.getByTestId("move-figure").locator("svg.move-svg").innerHTML();

test("Exercise animation: shown first, it moves, tap to pause, photos remembered", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const issues: Issue[] = [];
  const lib = await openLibrary(page);
  await lib.getByPlaceholder(/Search .* exercises/).fill("Barbell bench press");
  await lib.getByRole("button", { name: /^Barbell bench press/ }).first().click();
  const detail = page.getByRole("dialog").last();
  // The moving figure first, with a switch to the photos.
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
  // Photos instead, remembered for the next exercise.
  await detail.getByRole("tab", { name: "Photos" }).click();
  await expect(detail.getByTestId("exercise-picture")).toBeVisible();
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await lib.getByPlaceholder(/Search .* exercises/).fill("Push-up");
  await lib.getByRole("button", { name: /^Push-up/ }).first().click();
  const next = page.getByRole("dialog").last();
  await expect(next.getByTestId("exercise-picture")).toBeVisible();
  await next.getByRole("tab", { name: "Animation" }).click();
  await expect(next.getByTestId("move-figure")).toBeVisible();
  await next.getByRole("button", { name: "Close", exact: true }).click();

  // Exercises without photos, sports and everyday activities all move too, with no switch.
  for (const name of ["Back squat", "Russian twist", "Futsal", "Swimming, breaststroke", "Cycling, leisure", "Gardening"]) {
    await lib.getByPlaceholder(/Search .* exercises/).fill(name);
    await lib.getByRole("button", { name: new RegExp("^" + name.replace(/[(),]/g, ".")) }).first().click();
    const d = page.getByRole("dialog").last();
    await expect(d.getByTestId("move-figure"), name).toBeVisible();
    const p0 = await pose(page);
    await expect.poll(() => pose(page), { message: name }).not.toBe(p0);
    await d.getByRole("button", { name: "Close", exact: true }).click();
  }
  expect(issues).toEqual([]);
  expect(errors).toEqual([]);
});

test("Exercise animation: still for reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const lib = await openLibrary(page);
  await lib.getByPlaceholder(/Search .* exercises/).fill("Push-up");
  await lib.getByRole("button", { name: /^Push-up/ }).first().click();
  const detail = page.getByRole("dialog").last();
  await expect(detail.getByTestId("move-figure")).toHaveAttribute("data-paused", "true");
  const a = await pose(page);
  await page.waitForTimeout(500);
  expect(await pose(page)).toBe(a);
});

test("Exercise library: filter by equipment, with the new dumbbell exercises in it", async ({ page }) => {
  const lib = await openLibrary(page);
  const gear = lib.getByRole("group", { name: "Equipment" });
  await gear.getByRole("button", { name: "Dumbbell", exact: true }).click();
  await expect(gear.getByRole("button", { name: "Dumbbell", exact: true })).toHaveAttribute("aria-pressed", "true");
  const rows = lib.locator(".row:visible");
  await expect(rows.first()).toBeVisible();
  const subs = await rows.locator(".row-sub").allTextContents();
  expect(subs.length).toBeGreaterThan(10);
  for (const s of subs) expect(s).toContain("Dumbbell");
  // A muscle group and the equipment together.
  await lib.getByRole("button", { name: "Core", exact: true }).click();
  await expect(rows.filter({ hasText: "Dumbbell Russian twist" })).toHaveCount(1);
  await expect(rows.filter({ hasText: "Plank" }).filter({ hasNotText: "Dumbbell" })).toHaveCount(0);
  // Any equipment shows everything again.
  await gear.getByRole("button", { name: "Any equipment" }).click();
  await expect(rows.filter({ hasText: "Plank" }).first()).toBeVisible();
});
