import { expect, test } from "@playwright/test";
import { seedState } from "./support/audit";
const H = 3_600_000;
function state() {
  const s = seedState() as any;
  const now = Date.now();
  const day = (ms: number) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const lift = (name: string, kg: number, n = 4) => ({ id: name, exerciseId: name, name, kind: "strength", met: 5, sets: Array.from({ length: n }, () => ({ reps: 5, weightKg: kg, done: true })) });
  const sessions: any[] = [];
  // A year of training, three or four days most weeks.
  for (let d = 360; d > 0; d--) {
    const at = now - d * 24 * H;
    const wd = new Date(at).getDay();
    if (![1, 3, 5, 6].includes(wd) || (d % 17 === 0)) continue;
    const prog = (360 - d) / 360;
    sessions.push({ id: `w${d}`, date: day(at), title: "Workout", startedAt: at, endedAt: at + (40 + (d % 4) * 15) * 60000, kcal: 300, exercises: [lift("Barbell bench press", Math.round(60 + 30 * prog)), lift("Barbell back squat", Math.round(80 + 50 * prog)), lift("Deadlift", Math.round(100 + 60 * prog), 2)] });
  }
  // Runs with a route and splits.
  const route = (n: number) => Array.from({ length: n }, (_, i) => [3.15 + Math.sin(i / 9) * 0.004 + i * 0.00005, 101.69 + Math.cos(i / 11) * 0.005] as [number, number]);
  for (const [d, km, sp] of [[2, 5.2, [312, 305, 298, 301, 290]], [6, 10.1, [330, 325, 322, 318, 320, 316, 314, 310, 309, 300]], [12, 3.1, [300, 288, 295]]] as [number, number, number[]][]) {
    const at = now - d * 24 * H;
    sessions.push({ id: `r${d}`, date: day(at), title: "Run", startedAt: at, endedAt: at + sp.reduce((a, b) => a + b, 0) * 1000 + 60000, kcal: Math.round(km * 65), exercises: [{ id: "x", exerciseId: "run", name: "Running (9.7 km/h, 6:12 /km)", kind: "cardio", met: 9.8, minutes: 30 }], distanceM: km * 1000, splits: sp, movingS: Math.round((sp.reduce((a, b) => a + b, 0) / sp.length) * km), route: route(80) });
  }
  s.sessions = sessions;
  return s;
}
async function open(page: any, scheme: "dark" | "light") {
  await page.emulateMedia({ colorScheme: scheme });
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 3.1478, longitude: 101.6953, accuracy: 6 });
  await page.addInitScript((j: string) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("calories-detector:v1", j); sessionStorage.setItem("seeded", "1"); } }, JSON.stringify(state()));
  await page.goto("/");
}
test("DESIGN phase4", async ({ page }, info) => {
  test.skip(info.project.name !== "iPhone 14");
  await open(page, "dark");
  await page.getByRole("navigation").getByRole("button", { name: "Profile", exact: true }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "designs/p4-profile.png" });
  await page.getByTestId("lifting-profile").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "designs/p4-year.png" });
  await page.getByRole("dialog").last().getByRole("button", { name: /^Close$/ }).click();
  await page.waitForTimeout(400);
  await page.getByRole("navigation").getByRole("button", { name: "Train", exact: true }).click();
  await page.getByTestId("interval-timer").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "designs/p4-timer-setup.png" });
  await page.getByTestId("interval-start").click();
  await page.waitForTimeout(11_500);
  await page.screenshot({ path: "designs/p4-timer-work.png" });
  await page.getByRole("dialog").last().getByRole("button", { name: /^Close$/ }).click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /Track a run/ }).filter({ visible: true }).click();
  await page.getByTestId("run-history").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "designs/p4-runs.png" });
  await page.getByTestId("run-list").getByRole("button").nth(1).click();
  await page.waitForTimeout(700);
  await page.getByTestId("splits").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "designs/p4-run-detail.png" });
});
