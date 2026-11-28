import { expect, test } from "@playwright/test";
import { seedState } from "./support/audit";
const set = (n: number, kg: number, reps = 8, extra: object = {}) => Array.from({ length: n }, () => ({ reps, weightKg: kg, done: true, ...extra }));
const ex = (name: string, sets: any[]) => ({ id: name, exerciseId: name, name, kind: "strength", met: 5, sets, targetReps: "8–10", restSec: 90 });
function state(active: boolean) {
  const s = seedState() as any;
  const now = Date.now(), h = 3_600_000;
  const day = (ms: number) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  s.sessions = [
    { id: "a", date: day(now - 50 * h), title: "Push", startedAt: now - 51 * h, endedAt: now - 50 * h, kcal: 300, exercises: [ex("Barbell bench press", set(5, 70)), ex("Overhead press (barbell)", set(4, 40)), ex("Dumbbell lateral raise", set(4, 10, 15))] },
    { id: "b", date: day(now - 26 * h), title: "Legs", startedAt: now - 27 * h, endedAt: now - 26 * h, kcal: 350, exercises: [ex("Barbell back squat", set(5, 90)), ex("Romanian deadlift", set(3, 80)), ex("Leg press", set(3, 140))] },
  ];
  if (active) {
    s.sessions.unshift({ id: "c", date: day(now), title: "Pull", startedAt: now - 20 * 60000, kcal: 0, exercises: [
      ex("Pull-up", [{ reps: 8, weightKg: 0, done: true, warmup: true }, { reps: 8, weightKg: 10, done: true, rpe: 8 }, { reps: 7, weightKg: 10, done: true, rpe: 9 }, { reps: 6, weightKg: 0, done: false, kind: "drop" }]),
      ex("Barbell row", [{ reps: 8, weightKg: 70, done: false, kind: "failure" }, { reps: 8, weightKg: 70, done: false }]),
    ] });
    s.activeSessionId = "c";
  }
  return s;
}
for (const scheme of ["dark", "light"] as const)
  test(`DESIGN phase2 ${scheme}`, async ({ page }, info) => {
    test.skip(info.project.name !== "iPhone 14");
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("calories-detector:v1", s); sessionStorage.setItem("seeded", "1"); } }, JSON.stringify(state(false)));
    await page.goto("/");
    await page.getByRole("navigation").getByRole("button", { name: "Train", exact: true }).click();
    await page.getByTestId("weekly-sets-card").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 160));
    await page.waitForTimeout(600);
    await page.screenshot({ path: `designs/p2-train-${scheme}.png` });
    await page.getByTestId("smart-workout").click();
    await expect(page.getByTestId("smart-list")).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `designs/p2-smart-${scheme}.png` });
    await page.getByRole("dialog").last().getByTestId("smart-list").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `designs/p2-smart2-${scheme}.png` });
  });
test("DESIGN logger", async ({ page }, info) => {
  test.skip(info.project.name !== "iPhone 14");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("calories-detector:v1", s); sessionStorage.setItem("seeded", "1"); } }, JSON.stringify(state(true)));
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: /^Train/ }).click();
  await page.waitForTimeout(600);
  await page.getByTestId("set-type").first().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 200));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `designs/p2-logger.png` });
});
