import { expect, test, type Page } from "./support/test";

// A video of one new person using Forge for the first time: setting up, logging breakfast,
// training, and seeing the day add up. Recorded from the real app, with a mark on every tap.
// Run with USERVIDEO=1 (npm run user-video); the video lands in docs/demo/forge-first-day.mp4.

test.skip(!process.env.USERVIDEO, "run with USERVIDEO=1 (npm run user-video)");
test.use({ pinDate: false, video: { mode: "on", size: { width: 780, height: 1688 } }, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false });

const MONDAY_8AM = new Date("2026-10-12T08:00:00+08:00");

/** A caption pill at the top of the screen. */
async function caption(page: Page, title: string, sub = "") {
  await page.evaluate(
    ([t, s]) => {
      let el = document.getElementById("demo-cap");
      if (!el) {
        el = document.createElement("div");
        el.id = "demo-cap";
        el.style.cssText =
          "position:fixed;left:12px;right:12px;bottom:96px;z-index:2147483647;pointer-events:none;padding:10px 14px;border-radius:16px;background:rgba(14,14,16,.9);color:#fff;font:600 15px/1.3 system-ui;box-shadow:0 6px 24px rgba(0,0,0,.35);border:1px solid rgba(198,255,61,.45)";
        document.body.appendChild(el);
      }
      el.innerHTML = `<div style="font:800 12px/1 system-ui;letter-spacing:.12em;color:#c6ff3d;text-transform:uppercase;margin-bottom:4px">${t}</div><div>${s}</div>`;
    },
    [title, sub],
  );
}
const uncaption = (page: Page) => page.evaluate(() => document.getElementById("demo-cap")?.remove());

/** A full-screen title card. */
async function card(page: Page, big: string, small: string) {
  await page.evaluate(
    ([b, s]) => {
      document.getElementById("demo-cap")?.remove();
      const el = document.createElement("div");
      el.id = "demo-card";
      el.style.cssText =
        "position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:radial-gradient(circle at 50% 80%,rgba(198,255,61,.28),transparent 60%),linear-gradient(135deg,#1b2342,#05070d);color:#fff;text-align:center;padding:30px";
      el.innerHTML = `<img src="/icon.svg" style="width:110px;height:110px;border-radius:26px"><div style="font:700 36px/1.1 Unbounded,system-ui;letter-spacing:-.02em">${b}</div><div style="font:500 18px/1.4 system-ui;color:rgba(255,255,255,.82);max-width:310px">${s}</div>`;
      document.body.appendChild(el);
    },
    [big, small],
  );
}
const uncard = (page: Page) => page.evaluate(() => document.getElementById("demo-card")?.remove());

const pause = (page: Page, ms = 1500) => page.waitForTimeout(ms);
const top = (page: Page) => page.getByRole("dialog").last();
const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name, exact: true }).click();

/** Type like a person, a letter at a time. */
async function type(page: Page, label: string, text: string, exact = false) {
  const f = page.getByLabel(label, { exact }).filter({ visible: true }).first();
  await f.click();
  await f.fill("");
  await f.pressSequentially(text, { delay: 110 });
  await pause(page, 350);
}

/** Move the finger to an element, then tap it, so the viewer can follow. */
async function tap(page: Page, target: ReturnType<Page["locator"]>, wait = 700) {
  await target.scrollIntoViewIfNeeded();
  const b = await target.boundingBox();
  if (b) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.waitForTimeout(220);
  await target.click();
  await page.waitForTimeout(wait);
}

async function scrollBy(page: Page, y: number, steps = 8) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, y / steps);
    await page.waitForTimeout(60);
  }
}

test("Forge: a first day", async ({ page }) => {
  test.setTimeout(600_000);
  await page.clock.install({ time: MONDAY_8AM });
  await page.clock.resume();
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  // A finger mark that follows the pointer and pulses on every tap.
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const dot = document.createElement("div");
      dot.style.cssText =
        "position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(20,20,20,.55);box-shadow:0 2px 10px rgba(0,0,0,.3);z-index:2147483647;pointer-events:none;transition:transform .15s;transform:translate(-100px,-100px)";
      document.body.appendChild(dot);
      let x = -100, y = -100;
      addEventListener("mousemove", (e) => { x = e.clientX; y = e.clientY; dot.style.transform = `translate(${x}px,${y}px)`; }, true);
      addEventListener("mousedown", () => {
        dot.style.transform = `translate(${x}px,${y}px) scale(.7)`;
        const r = document.createElement("div");
        r.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;border:3px solid #c6ff3d;z-index:2147483646;pointer-events:none;transition:transform .45s ease-out,opacity .45s ease-out`;
        document.body.appendChild(r);
        requestAnimationFrame(() => { r.style.transform = "scale(3.2)"; r.style.opacity = "0"; });
        setTimeout(() => r.remove(), 500);
      }, true);
      addEventListener("mouseup", () => { dot.style.transform = `translate(${x}px,${y}px)`; }, true);
    });
  });
  await page.goto("/");

  // ── Opening ──
  await card(page, "Aiman's first day", "28, wants to lose some fat, never been to a gym. He's just installed Forge.");
  await pause(page, 3800);
  await uncard(page);

  // ── Setting up ──
  await caption(page, "No sign-up", "He opens the app and goes straight to a short setup");
  await pause(page, 2200);
  await type(page, "Name", "Aiman");
  await tap(page, page.getByRole("tab", { name: "Male", exact: true }).filter({ visible: true }).first());
  await type(page, "Age", "28");
  await type(page, "Height", "178");
  await type(page, "Weight", "85", true);
  await tap(page, page.getByRole("button", { name: "Continue" }));
  await caption(page, "His goal", "Lose fat");
  await tap(page, page.getByRole("button", { name: /Lose fat/ }), 1000);
  await tap(page, page.getByRole("button", { name: "Continue" }));
  await caption(page, "How active he is", "A desk job, but he walks a lot");
  await tap(page, page.getByRole("button", { name: /Moderately active/ }), 1000);
  await tap(page, page.getByRole("button", { name: "Continue" }));
  await caption(page, "Training", "New to the gym, 3 days a week, eats halal");
  await tap(page, page.getByRole("button", { name: /New to the gym/ }));
  const days = page.locator(".field", { hasText: "Days per week" });
  while (Number(await days.locator(".stepper span").innerText()) !== 3) {
    const now = Number(await days.locator(".stepper span").innerText());
    await tap(page, days.getByRole("button", { name: now < 3 ? "Increase" : "Decrease" }), 400);
  }
  await tap(page, page.locator(".chip", { hasText: "Halal" }));
  await tap(page, page.getByRole("button", { name: "Build my plan" }), 1200);
  await expect(page.getByRole("heading", { name: /Good \w+, Aiman/ })).toBeVisible();

  // ── Today ──
  await caption(page, "His day, worked out", "Forge sets 2,270 kcal a day for steady fat loss, with protein, carbs and fat");
  await pause(page, 3800);

  // ── Breakfast ──
  await caption(page, "Breakfast at the mamak", "Two roti canai and a teh tarik");
  await tab(page, "Food");
  await pause(page, 800);
  await type(page, "Search foods", "roti canai");
  await pause(page, 900);
  await tap(page, page.locator(".row:visible", { has: page.locator(".row-title", { hasText: /^Roti canai$/ }) }).first(), 1400);
  await caption(page, "Two pieces", "Every food is checked against his diet and his goal");
  await tap(page, top(page).getByRole("button", { name: "More servings" }), 1200);
  await tap(page, top(page).getByRole("tab", { name: "Breakfast" }));
  await tap(page, page.getByRole("button", { name: "Add to Breakfast" }), 1500);
  await type(page, "Search foods", "teh tarik");
  await pause(page, 900);
  await tap(page, page.locator(".row:visible", { has: page.locator(".row-title", { hasText: /^Teh tarik$/ }) }).first(), 1200);
  await caption(page, "A warning, not a lecture", "Teh tarik is high in sugar; he logs it anyway");
  await pause(page, 2600);
  await tap(page, top(page).getByRole("tab", { name: "Breakfast" }));
  await tap(page, page.getByRole("button", { name: "Add to Breakfast" }), 1500);

  await tab(page, "Today");
  await caption(page, "What's left", "883 kcal for breakfast; the rest of his day updates on its own");
  await pause(page, 3500);

  // ── Evening: the gym ──
  await page.clock.setSystemTime(new Date("2026-10-12T18:30:00+08:00"));
  await card(page, "6:30 pm", "Aiman walks into the gym for the first time.");
  await pause(page, 2800);
  await uncard(page);
  await tab(page, "Train");
  await caption(page, "Today's plan is ready", "Monday is Full Body A, built for a beginner");
  await pause(page, 2600);
  await tap(page, page.getByRole("button", { name: /^Start Full Body A/ }), 1500);
  await caption(page, "Workout started", "A live timer and calories as he goes");
  await pause(page, 2200);

  const ex = page.locator(".card:visible", { hasText: "Goblet squat" });
  await ex.scrollIntoViewIfNeeded();
  await scrollBy(page, 80);
  await caption(page, "Logging a set", "He types the weight and reps, then ticks it off");
  for (let set = 1; set <= 3; set++) {
    const w = ex.getByLabel(`Set ${set} weight`).filter({ visible: true });
    await tap(page, w, 200);
    await w.fill("");
    await w.pressSequentially("20", { delay: 120 });
    const r = ex.getByLabel(`Set ${set} reps`).filter({ visible: true });
    await tap(page, r, 200);
    await r.fill("");
    await r.pressSequentially("12", { delay: 120 });
    await tap(page, ex.getByRole("button", { name: "Mark set done" }).first(), 1200);
    if (set === 1) {
      await caption(page, "Rest timer", "Rest starts on its own; he skips it for the video");
      await pause(page, 2200);
    }
    const skip = page.getByRole("button", { name: "Skip", exact: true }).first();
    if (await skip.isVisible()) await tap(page, skip, 600);
  }

  // 45 minutes later.
  await page.clock.setSystemTime(new Date("2026-10-12T19:15:00+08:00"));
  await caption(page, "45 minutes later", "Done for today");
  await pause(page, 1600);
  await tap(page, page.getByRole("button", { name: "Finish", exact: true }), 1800);
  await caption(page, "Workout summary", "Weight lifted, sets and time first, then calories burned");
  await pause(page, 3800);
  await tap(page, page.getByRole("button", { name: "Finish workout" }), 1400);
  const again = page.getByTestId("finish-warning");
  if (await again.isVisible()) {
    await caption(page, "One last check", "He only did one exercise of the plan; Forge asks before saving");
    await pause(page, 2600);
    await tap(page, page.getByRole("button", { name: "Finish workout" }), 1500);
  }

  // ── Back to Today ──
  await tab(page, "Today");
  await page.evaluate(() => window.scrollTo(0, 0));
  await caption(page, "Earned back", "The calories he burned go back into today's budget");
  await pause(page, 3500);
  await caption(page, "Your week", "A report, his progress and a card to share, all in one place");
  await page.getByTestId("your-week").filter({ visible: true }).scrollIntoViewIfNeeded();
  await tap(page, page.getByTestId("your-week").filter({ visible: true }), 2600);
  await page.mouse.move(195, 500);
  await scrollBy(page, 500);
  await pause(page, 2400);
  await tap(page, top(page).getByRole("button", { name: /^Close$/ }), 800);
  await uncaption(page);

  // ── Close ──
  await card(page, "FORGE", "Train smarter, eat right. Free, no sign-up, and your data stays on your phone.");
  await pause(page, 4000);
});
