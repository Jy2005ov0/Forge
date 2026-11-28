import { test } from "@playwright/test";
import { seedState } from "./support/audit";
const set = (n: number, kg: number, reps = 8) => Array.from({ length: n }, () => ({ reps, weightKg: kg, done: true }));
function state() {
  const s = seedState() as any;
  const now = Date.now();
  const h = 3_600_000;
  const day = (ms: number) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const ex = (name: string, sets: any[]) => ({ id: name, exerciseId: name, name, kind: "strength", met: 5, sets });
  s.sessions = [
    { id: "a", date: day(now - 6 * h), title: "Push", startedAt: now - 7 * h, endedAt: now - 6 * h, kcal: 300, exercises: [ex("Barbell bench press", set(5, 70)), ex("Overhead press (barbell)", set(4, 40)), ex("Dumbbell lateral raise", set(4, 10, 15))] },
    { id: "b", date: day(now - 30 * h), title: "Legs", startedAt: now - 31 * h, endedAt: now - 30 * h, kcal: 350, exercises: [ex("Barbell back squat", set(5, 90)), ex("Romanian deadlift", set(3, 80))] },
    ...(s.sessions ?? []).filter((x: any) => x.endedAt && now - x.endedAt > 5 * 86_400_000),
  ];
  return s;
}
for (const scheme of ["dark", "light"] as const)
  test(`DESIGN heat ${scheme}`, async ({ page }, info) => {
    test.skip(info.project.name !== "iPhone 14");
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("calories-detector:v1", s); sessionStorage.setItem("seeded", "1"); } }, JSON.stringify(state()));
    await page.goto("/");
    await page.getByRole("navigation").getByRole("button", { name: "Train", exact: true }).click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `designs/train-${scheme}.png` });
    await page.getByTestId("heat-card").click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `designs/heat-sheet-${scheme}.png` });
    await page.getByRole("dialog").last().evaluate((el) => el.querySelector(".sheet-body, .sheet-content, [class*=sheet]")?.scrollBy(0, 600));
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `designs/heat-sheet-2-${scheme}.png` });
  });
