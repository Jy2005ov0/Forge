import { expect, test, type Page } from "./support/test";
import { seedState } from "./support/audit";

// Mid-workout, tap an exercise's picture or name to see how it's done: built-in moves with their
// animation, holds, cardio, your own exercises, and one the app doesn't know.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;
const top = (page: Page) => page.getByRole("dialog").last();

test("How to do it, from inside a workout, for every kind of exercise", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  const now = Date.now();
  const d = new Date(now);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const set = (reps: number) => ({ reps, weightKg: 0, done: false });
  const ex = (id: string, name: string, kind: "strength" | "cardio", extra: object = {}) => ({ id, exerciseId: id, name, kind, met: 5, ...extra });
  const state = {
    ...seedState(),
    customExercises: [{ id: "mine-tyre", name: "Tyre flip", kind: "strength", category: "Your exercises", met: 6 }],
    sessions: [
      {
        id: "live",
        date,
        title: "Mixed workout",
        startedAt: now - 60_000,
        kcal: 0,
        exercises: [
          ex("a", "Barbell bench press", "strength", { sets: [{ reps: 8, weightKg: 60, done: false }] }),
          ex("b", "Push-up", "strength", { sets: [set(10)] }),
          ex("c", "Plank", "strength", { targetReps: "40 s", sets: [set(40)] }),
          ex("d", "Jogging (8 km/h)", "cardio", { minutes: 20 }),
          ex("mine-tyre", "Tyre flip", "strength", { sets: [set(5)] }),
          ex("e", "Something unusual", "strength", { sets: [set(5)] }),
        ],
      },
    ],
    activeSessionId: "live",
  };
  await page.addInitScript((s) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(state));
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: /^Train/ }).click();
  await expect(page.getByText("LIVE").filter({ visible: true })).toBeVisible();

  if (process.env.HOWTO_SHOTS) {
    await page.screenshot({ path: `${process.env.HOWTO_SHOTS}/howto-1.png` });
    await page.getByTestId("ex-howto").filter({ hasText: "Push-up" }).filter({ visible: true }).first().click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${process.env.HOWTO_SHOTS}/howto-2.png` });
    await top(page).getByRole("button", { name: /^Close$/ }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  for (const [name, animated] of [
    ["Barbell bench press", true],
    ["Push-up", true],
    ["Plank", true],
    ["Jogging (8 km/h)", false],
    ["Tyre flip", false],
    ["Something unusual", false],
  ] as const) {
    // The name opens it…
    await page.getByTestId("ex-howto").filter({ hasText: name }).filter({ visible: true }).first().click();
    await expect(top(page).getByRole("heading", { name, level: 2 })).toBeVisible();
    if (animated) await expect(top(page).locator('[data-testid="move-figure"], [data-testid="move-figure-3d"]')).toBeVisible();
    await top(page).getByRole("button", { name: /^Close$/ }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // …and so does the picture.
    await page.getByRole("button", { name: `How to do ${name}`, exact: true }).filter({ visible: true }).first().click();
    await expect(top(page).getByRole("heading", { name, level: 2 })).toBeVisible();
    await top(page).getByRole("button", { name: /^Close$/ }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  // Your own exercise opens as yours, where you can add a picture or video.
  await page.getByTestId("ex-howto").filter({ hasText: "Tyre flip" }).filter({ visible: true }).first().click();
  await expect(top(page)).toContainText("Your exercise");
  await top(page).getByRole("button", { name: /^Close$/ }).click();
  // The workout carries on: still live, nothing changed.
  await expect(page.getByText("LIVE").filter({ visible: true })).toBeVisible();
  expect(errors).toEqual([]);
});
