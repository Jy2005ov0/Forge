import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "./support/test";
import { audit, seedState, type Issue } from "./support/audit";

// Your own picture or video on an exercise: added from the exercise's page or the New exercise form,
// shown at the top of its page and as its icon in lists, kept after a reload, and removed with the exercise.
// Runs on iPhone 14, iPhone SE and Pixel 7, and fails on any page error.

const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = (f: string) => path.join(here, "fixtures", f);
// MediaPipe prints this info line on the error channel when the pose model starts.
const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource|XNNPACK delegate/;

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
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
  await expect(page.getByRole("navigation")).toBeVisible();
  return errors;
}

const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const close = (page: Page) => page.getByRole("dialog").last().getByRole("button", { name: "Close", exact: true }).click();
const savedIds = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const req = indexedDB.open("forge-exercise-media", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("media");
        req.onsuccess = () => {
          const keys = req.result.transaction("media").objectStore("media").getAllKeys();
          keys.onsuccess = () => {
            resolve(keys.result.map(String));
            req.result.close();
          };
        };
      }),
  );

async function openLibrary(page: Page) {
  await page.getByRole("navigation").getByRole("button", { name: /^Train/ }).click();
  // After a reload the workout may still be going.
  const add = page.getByRole("button", { name: "Add exercise" });
  const clockIn = page.locator("[data-tour=clock-in]");
  await expect(add.or(clockIn).first()).toBeVisible();
  if (!(await add.isVisible())) await clockIn.click();
  const lib = sheet(page, "Exercises");
  // The workout page slides in; tap again if the first tap landed mid-way.
  await expect(async () => {
    if (!(await lib.isVisible())) await add.click();
    await expect(lib.getByPlaceholder(/Search .* exercises/)).toBeVisible({ timeout: 2000 });
  }).toPass();
  return lib;
}

test("Exercise picture or video: add, show, change, remove, keep after reload, delete with the exercise", async ({ page }) => {
  const errors = await open(page);
  const issues: Issue[] = [];
  const lib = await openLibrary(page);

  // A built-in exercise: add a picture from its page.
  await lib.getByPlaceholder(/Search .* exercises/).fill("Pull-up");
  await lib.getByRole("button", { name: /^Pull-up/ }).first().click();
  const detail = page.getByRole("dialog").last();
  await expect(detail.getByText("Saved on this phone only. Not uploaded or in backups.")).toBeVisible();
  await audit(page, "exercise page · no picture", issues);
  // Not a picture or video: a clear message, nothing saved.
  await detail.getByTestId("exercise-media-input").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
  await expect(detail.getByRole("alert")).toHaveText("Pick a picture or a video.");
  await detail.getByTestId("exercise-media-input").setInputFiles(FIX("exercise.jpg"));
  await expect(detail.getByTestId("exercise-media").locator("img")).toBeVisible();
  await expect(detail.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Saved on this phone" })).toBeVisible();
  await audit(page, "exercise page · picture", issues);
  // The original photos are a tap away.
  await detail.getByRole("button", { name: "Show original" }).click();
  await expect(detail.getByTestId("exercise-media")).toHaveCount(0);
  await detail.getByRole("button", { name: "Show yours" }).click();
  await expect(detail.getByTestId("exercise-media")).toBeVisible();
  // A video over 30 seconds is turned away; the picture stays.
  await detail.getByTestId("exercise-media-input").setInputFiles(FIX("too-long.webm"));
  await expect(detail.getByRole("alert")).toHaveText("Videos can be up to 30 seconds. Trim it and try again.");
  await expect(detail.getByTestId("exercise-media").locator("img")).toBeVisible();
  // Change it to a short video: it plays, with controls for the sound.
  await detail.getByTestId("exercise-media-input").setInputFiles(FIX("exercise.webm"));
  const video = detail.getByTestId("exercise-media").locator("video");
  await expect(video).toBeVisible();
  await expect(video).toHaveAttribute("controls", "");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
  await close(page);
  // Its icon in the list is now your video's frame.
  await expect(lib.getByRole("button", { name: /^Pull-up/ }).first().getByTestId("exercise-thumb-mine")).toBeVisible();

  // Kept after closing and reopening the app.
  await page.reload();
  await expect(page.getByRole("navigation")).toBeVisible();
  const lib2 = await openLibrary(page);
  await lib2.getByPlaceholder(/Search .* exercises/).fill("Pull-up");
  await expect(lib2.getByRole("button", { name: /^Pull-up/ }).first().getByTestId("exercise-thumb-mine")).toBeVisible();
  await lib2.getByRole("button", { name: /^Pull-up/ }).first().click();
  const again = page.getByRole("dialog").last();
  await expect(again.getByTestId("exercise-media").locator("video")).toBeVisible();
  // Remove it: back to the original.
  page.once("dialog", (d) => d.accept());
  await again.getByRole("button", { name: "Remove" }).click();
  await expect(again.getByTestId("exercise-media")).toHaveCount(0);
  await expect(again.getByRole("button", { name: "Add picture or video" })).toBeVisible();
  expect(await savedIds(page)).toEqual([]);
  await close(page);

  // Your own exercise: a video added in the form is saved with it.
  await lib2.getByPlaceholder(/Search .* exercises/).fill("Garage sled push");
  await lib2.getByTestId("create-exercise").click();
  const form = sheet(page, "New exercise");
  await form.getByTestId("exercise-media-input").setInputFiles(FIX("exercise.webm"));
  await expect(form.getByTestId("media-field-thumb")).toBeVisible();
  await expect(form.getByText(/Up to 30 seconds of video\./)).toBeVisible();
  await audit(page, "new exercise · video", issues);
  await form.getByRole("button", { name: "Create exercise" }).click();
  const mine = sheet(page, "Your exercise");
  await expect(mine.getByRole("heading", { name: "Garage sled push" })).toBeVisible();
  await expect(mine.getByTestId("exercise-media").locator("video")).toBeVisible();
  await expect.poll(() => savedIds(page).then((ids) => ids.length)).toBe(1);

  // Edit: removing it in the form deletes it when saved.
  await mine.getByRole("button", { name: "Edit", exact: true }).click();
  const edit = sheet(page, "Edit exercise");
  await expect(edit.getByTestId("media-field-thumb")).toBeVisible();
  await edit.getByRole("button", { name: "Remove" }).click();
  await expect(edit.getByTestId("media-field-thumb")).toHaveCount(0);
  // A slow phone: while the new picture is still being got ready, Save waits for it
  // (tapping it straight away used to save "removed" and lose the picture).
  await page.evaluate(() => {
    const real = window.createImageBitmap.bind(window);
    (window as unknown as { createImageBitmap: unknown }).createImageBitmap = (...a: Parameters<typeof createImageBitmap>) =>
      new Promise((r) => setTimeout(r, 1500)).then(() => real(...a));
  });
  await edit.getByTestId("exercise-media-input").setInputFiles(FIX("exercise.jpg"));
  const saveBtn = edit.getByRole("button", { name: "Save", exact: true });
  await expect(saveBtn).toBeDisabled();
  await saveBtn.click({ force: true });
  await expect(edit.getByTestId("media-field-thumb")).toBeVisible();
  await expect(saveBtn).toBeEnabled();
  await saveBtn.click();
  await expect(mine.getByTestId("exercise-media").locator("img")).toBeVisible();

  // Deleting the exercise deletes its picture.
  page.once("dialog", (d) => d.accept());
  await mine.getByRole("button", { name: "Delete", exact: true }).click();
  await expect.poll(() => savedIds(page)).toEqual([]);
  await close(page);

  expect(issues).toEqual([]);
  expect(errors).toEqual([]);
});

/** Side view of someone squatting `reps` times (body landmarks stand in for the pose model). */
const squatFrames = (reps: number, depth = 100) => {
  const add = (p: { x: number; y: number }, len: number, deg: number) => ({ x: p.x + len * Math.sin((deg * Math.PI) / 180), y: p.y - len * Math.cos((deg * Math.PI) / 180) });
  const frame = (flex: number) => {
    const f = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.99 }));
    const ank = { x: 0.5, y: 0.9 };
    const knee = add(ank, 0.2, flex / 2);
    const hip = add(knee, 0.2, -flex / 2);
    const sh = add(hip, 0.3, flex / 3);
    const set = (i: number, p: { x: number; y: number }) => (f[i] = { ...p, visibility: 0.99 });
    set(27, ank); set(28, { x: ank.x + 0.01, y: ank.y }); set(25, knee); set(26, knee); set(23, hip); set(24, hip);
    set(11, sh); set(12, { x: sh.x + 0.05, y: sh.y });
    const el = add(sh, 0.14, 175);
    const wr = add(el, 0.13, 175);
    set(13, el); set(14, el); set(15, wr); set(16, wr); set(0, add(sh, 0.08, 0));
    return f;
  };
  const out = [];
  for (let i = 0; i < 10; i++) out.push(frame(0));
  for (let r = 0; r < reps; r++) for (let i = 0; i < 40; i++) out.push(frame(depth * Math.sin((i / 40) * Math.PI)));
  return out;
};
const feedPose = (page: Page, frames: unknown[]) => page.evaluate((f) => ((globalThis as { __forgePoseFrames?: unknown }).__forgePoseFrames = f), frames);

test("Create an exercise from a picture or video: the video's movement fills in the form", async ({ page }) => {
  const errors = await open(page);
  const issues: Issue[] = [];
  const lib = await openLibrary(page);

  // From a picture: the form opens with it, nothing guessed.
  await lib.getByTestId("create-from-media").click({ trial: true });
  await lib.getByTestId("exercise-media-input").setInputFiles(FIX("exercise.jpg"));
  const form = sheet(page, "New exercise");
  await expect(form.getByTestId("media-field-thumb")).toBeVisible();
  await expect(form.getByTestId("media-guess")).toHaveCount(0);
  await form.getByLabel("Name").filter({ visible: true }).fill("Wall angels");
  await form.getByRole("group", { name: "Main muscle" }).getByRole("button", { name: "Shoulders", exact: true }).click();
  await form.getByRole("button", { name: "Create exercise" }).click();
  const mine = sheet(page, "Your exercise");
  await expect(mine.getByRole("heading", { name: "Wall angels" })).toBeVisible();
  await expect(mine.getByTestId("exercise-media").locator("img")).toBeVisible();
  await close(page);

  // From a squat video: recognised, and the library's squat is offered with your video on it.
  await feedPose(page, squatFrames(5));
  await lib.getByTestId("exercise-media-input").setInputFiles(FIX("exercise.webm"));
  await expect(form.getByTestId("media-guess")).toContainText("Looks like: Squat");
  await expect(form.getByTestId("media-guess")).toContainText("“Bodyweight squat” is already in the list.");
  await audit(page, "new exercise · recognised video", issues);
  // The form is filled in for your own version too (the name is left to you: the library already has "Squat").
  await expect(form.getByLabel("Name").filter({ visible: true })).toHaveValue("");
  await expect(form.getByRole("group", { name: "Main muscle" }).getByRole("button", { name: "Quads", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(form.getByRole("group", { name: "Equipment" }).getByRole("button", { name: "Bodyweight", exact: true })).toHaveAttribute("aria-pressed", "true");
  await form.getByRole("button", { name: "Use Bodyweight squat" }).click();
  const squat = page.getByRole("dialog").last();
  await expect(squat.getByRole("heading", { name: "Bodyweight squat" })).toBeVisible();
  await expect(squat.getByTestId("exercise-media").locator("video")).toBeVisible();
  await close(page);
  await lib.getByPlaceholder(/Search .* exercises/).fill("Bodyweight squat");
  await expect(lib.getByRole("button", { name: /^Bodyweight squat/ }).first().getByTestId("exercise-thumb-mine")).toBeVisible();
  await lib.getByPlaceholder(/Search .* exercises/).fill("");

  // A video of someone standing still: no guess, you fill it in.
  await feedPose(page, squatFrames(4, 0));
  await lib.getByTestId("exercise-media-input").setInputFiles(FIX("exercise.webm"));
  await expect(form.getByTestId("media-no-guess")).toBeVisible();
  await expect(form.getByTestId("media-guess")).toHaveCount(0);
  await expect(form.getByLabel("Name").filter({ visible: true })).toHaveValue("");
  await form.getByRole("button", { name: "Close", exact: true }).click();
  await expect(form).toHaveCount(0);

  // The real pose model on a real video (a test pattern, no one in it): it runs, shows its
  // progress, and finds no exercise.
  await page.evaluate(() => delete (globalThis as { __forgePoseFrames?: unknown }).__forgePoseFrames);
  await lib.getByTestId("exercise-media-input").setInputFiles(FIX("exercise.webm"));
  await expect(form.getByTestId("media-no-guess")).toBeVisible({ timeout: 60_000 });
  await form.getByRole("button", { name: "Close", exact: true }).click();
  await expect(form).toHaveCount(0);

  // A video that's too long is turned away before anything opens.
  await lib.getByTestId("exercise-media-input").setInputFiles(FIX("too-long.webm"));
  await expect(lib.getByRole("alert")).toHaveText("Videos can be up to 30 seconds. Trim it and try again.");
  await expect(form).toHaveCount(0);

  expect(issues).toEqual([]);
  expect(errors).toEqual([]);
});
