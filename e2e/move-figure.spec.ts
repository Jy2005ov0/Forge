import { expect, test, type Page } from "./support/test";
import { audit, seedState, type Issue } from "./support/audit";

// The figure on an exercise's page: in 3D first for every exercise, sport and activity; it moves and
// turns, a tap pauses it, a drag turns it, and choosing the drawing or the photos is remembered. Runs on iPhone 14, iPhone SE and Pixel 7.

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
// The 3D figure's place in the move and the camera's angle.
const canvas3d = (page: Page) => page.getByTestId("move-figure-3d").locator("canvas");
const k3 = (page: Page) => canvas3d(page).getAttribute("data-k");
const yaw3 = (page: Page) => canvas3d(page).getAttribute("data-yaw");
/** How many of the figure's pixels on screen are its green, not the background. */
const figurePixels = async (page: Page) => {
  const png = (await canvas3d(page).screenshot({ animations: "allow" })).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const g = document.createElement("canvas");
    g.width = 120;
    g.height = 80;
    const x = g.getContext("2d")!;
    x.drawImage(img, 0, 0, 120, 80);
    const d = x.getImageData(0, 0, 120, 80).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 90 && d[i + 1] > d[i + 2] * 1.4 && d[i + 1] > d[i] * 1.05) n++;
    return n;
  }, png);
};

test("Exercise animation: 3D first, it moves and turns, tap to pause, drag to turn, choice remembered", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const issues: Issue[] = [];
  const lib = await openLibrary(page);
  await lib.getByPlaceholder(/Search .* exercises/).fill("Barbell bench press");
  await lib.getByRole("button", { name: /^Barbell bench press/ }).first().click();
  const detail = page.getByRole("dialog").last();
  // The 3D figure first, with a switch to the drawing and the photos.
  const figure = detail.getByTestId("move-figure-3d");
  await expect(figure).toBeVisible();
  await expect(figure).toHaveAttribute("data-move", "bench");
  await expect(detail.getByTestId("exercise-picture")).toHaveCount(0);
  await expect(detail.getByRole("tab")).toHaveText(["Photos", "Animation", "3D"]);
  // It is drawn (the figure is on the canvas), it moves and it turns.
  await expect.poll(() => figurePixels(page)).toBeGreaterThan(60);
  await expect(canvas3d(page)).toHaveAttribute("data-k", /\d/);
  const k0 = await k3(page), y0 = await yaw3(page);
  await expect.poll(() => k3(page)).not.toBe(k0);
  await expect.poll(() => yaw3(page)).not.toBe(y0);
  await expect(figure.getByText("Drag to turn")).toBeVisible();
  await audit(page, "exercise page · 3D", issues);
  // A tap pauses it where it is and another starts it again.
  await figure.click();
  await expect(figure).toHaveAttribute("data-paused", "true");
  const still = await k3(page);
  await page.waitForTimeout(400);
  expect(await k3(page)).toBe(still);
  await figure.click();
  await expect(figure).toHaveAttribute("data-paused", "false");
  await expect.poll(() => k3(page)).not.toBe(still);
  // Dragging turns it, without pausing it, and the hint goes.
  const box = (await figure.boundingBox())!;
  const before = Number(await yaw3(page));
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(Math.abs(Number(await yaw3(page)) - before)).toBeGreaterThan(0.5);
  await expect(figure).toHaveAttribute("data-paused", "false");
  await expect(figure.getByText("Drag to turn")).toHaveCount(0);
  // The drawing moves too, and tapping pauses it.
  await detail.getByRole("tab", { name: "Animation" }).click();
  const flat = detail.getByTestId("move-figure");
  await expect(flat).toBeVisible();
  await expect(detail.getByTestId("move-figure-3d")).toHaveCount(0);
  const a = await pose(page);
  await expect.poll(() => pose(page)).not.toBe(a);
  await flat.click();
  await expect(flat).toHaveAttribute("data-paused", "true");
  const flatStill = await pose(page);
  await page.waitForTimeout(400);
  expect(await pose(page)).toBe(flatStill);
  // Photos instead, remembered for the next exercise.
  await detail.getByRole("tab", { name: "Photos" }).click();
  await expect(detail.getByTestId("exercise-picture")).toBeVisible();
  await detail.getByRole("button", { name: "Close", exact: true }).click();
  await lib.getByPlaceholder(/Search .* exercises/).fill("Push-up");
  await lib.getByRole("button", { name: /^Push-up/ }).first().click();
  const next = page.getByRole("dialog").last();
  await expect(next.getByTestId("exercise-picture")).toBeVisible();
  await next.getByRole("tab", { name: "3D" }).click();
  await expect(next.getByTestId("move-figure-3d")).toBeVisible();
  await next.getByRole("button", { name: "Close", exact: true }).click();

  // Other exercises, sports and everyday activities all move in 3D too.
  for (const name of ["Back squat", "Russian twist", "Futsal", "Swimming, breaststroke", "Cycling, leisure", "Gardening"]) {
    await lib.getByPlaceholder(/Search .* exercises/).fill(name);
    await lib.getByRole("button", { name: new RegExp("^" + name.replace(/[(),]/g, ".")) }).first().click();
    const d = page.getByRole("dialog").last();
    await expect(d.getByTestId("move-figure-3d"), name).toBeVisible();
    await expect(d.getByRole("tab", { name: "3D" }), name).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => figurePixels(page), { message: name }).toBeGreaterThan(40);
    const p0 = await k3(page);
    await expect.poll(() => k3(page), { message: name }).not.toBe(p0);
    await audit(page, `exercise page · 3D · ${name}`, issues);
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
  // The 3D figure holds still, at the end of the move.
  await expect(detail.getByTestId("move-figure-3d")).toHaveAttribute("data-paused", "true");
  await expect(canvas3d(page)).toHaveAttribute("data-k", "1.000");
  const y = await yaw3(page);
  await page.waitForTimeout(500);
  expect(await yaw3(page)).toBe(y);
  // And so does the drawing.
  await detail.getByRole("tab", { name: "Animation" }).click();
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
