import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "./support/test";
import { audit, seedState, type Issue } from "./support/audit";

// Your own picture or video on an exercise: added from the exercise's page or the New exercise form,
// shown at the top of its page and as its icon in lists, kept after a reload, and removed with the exercise.
// Runs on iPhone 14, iPhone SE and Pixel 7, and fails on any page error.

const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = (f: string) => path.join(here, "fixtures", f);
const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;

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
  await edit.getByTestId("exercise-media-input").setInputFiles(FIX("exercise.jpg"));
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(mine.getByTestId("exercise-media").locator("img")).toBeVisible();

  // Deleting the exercise deletes its picture.
  page.once("dialog", (d) => d.accept());
  await mine.getByRole("button", { name: "Delete", exact: true }).click();
  await expect.poll(() => savedIds(page)).toEqual([]);
  await close(page);

  expect(issues).toEqual([]);
  expect(errors).toEqual([]);
});
