import { expect, test, type Page } from "./support/test";
import { seedState } from "./support/audit";

// The camera coach: a person doing squats (simulated body landmarks stand in for the camera and
// pose model) is recognised, the reps are counted, and the set is saved as a workout.

const top = (page: Page) => page.getByRole("dialog").last();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));

test("Camera coach: recognises squats, counts the reps and saves them as a workout", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addInitScript((s) => {
    if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
    // Side view of someone squatting 5 times: knee bend 0 → 100° and back, 40 frames a rep.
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
    const frames = [];
    for (let i = 0; i < 10; i++) frames.push(frame(0));
    for (let r = 0; r < 5; r++) for (let i = 0; i < 40; i++) frames.push(frame(100 * Math.sin((i / 40) * Math.PI)));
    for (let i = 0; i < 10; i++) frames.push(frame(0));
    (window as unknown as { __forgePoseFrames: unknown }).__forgePoseFrames = frames;
  }, JSON.stringify(seedState()));
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: /^Train/ }).click();
  await page.getByTestId("camera-coach").filter({ visible: true }).click();
  await expect(top(page)).toContainText("nothing is recorded or uploaded");
  await top(page).getByTestId("coach-camera").click();
  await expect(page.getByTestId("coach-move")).toHaveText("Squat");
  await expect(page.getByTestId("coach-count")).toHaveText("5", { timeout: 15000 });
  await expect(page.getByTestId("coach-tip")).toHaveText("Looking good");
  if (process.env.SH) await page.screenshot({ path: `${process.env.SH}/7-coach.png` });
  await page.getByTestId("coach-finish").click();
  const summary = page.getByTestId("coach-summary");
  await expect(summary).toContainText("Squat");
  await expect(summary).toContainText("5 reps");
  await expect(summary).toContainText("Good form");
  if (process.env.SH) await page.screenshot({ path: `${process.env.SH}/8-coach-summary.png` });
  await page.getByTestId("coach-save").click();
  await expect(page.getByRole("status").filter({ hasText: "Saved · 1 exercise" })).toBeVisible();
  await expect.poll(async () => (await stored(page)).sessions.find((s: { title: string }) => s.title === "Camera workout")?.exercises?.[0]?.sets?.[0]?.reps).toBe(5);
  const s = (await stored(page)).sessions.find((x: { title: string }) => x.title === "Camera workout");
  expect(s.exercises[0].name).toBe("Bodyweight squat");
  expect(errors).toEqual([]);
});
