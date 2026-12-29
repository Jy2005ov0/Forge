import { expect, test, type Page } from "./support/test";
import { audit, dayKey, seedState, type Issue } from "./support/audit";

// The treadmill, from two sides: someone at the gym who walks on an incline and wants the calories
// right, and a designer checking every treadmill screen keeps its spacing in all three languages,
// on each phone and turned sideways.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;
const top = (page: Page) => page.getByRole("dialog").last();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));
const liveWalk = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("forge:treadmill-live") ?? "null"));
const shots = process.env.TM_SHOTS;
const snap = async (page: Page, n: string) => shots && (await page.screenshot({ path: `${shots}/${test.info().project.name.replace(/ /g, "")}-${n}.png` }));

const PYRAMID = [[300, 5, 1], ...[4, 6, 8, 10, 8, 6, 4].map((i) => [180, 5.5, i]), [240, 4.5, 0]].map(([sec, kmh, incline]) => ({ sec, kmh, incline }));
/** A guided Hill pyramid that started `secAgo` seconds ago. */
const pyramidWalk = (secAgo: number) => ({ preset: "pyramid", plan: PYRAMID, free: false, startedAt: Date.now() - secAgo * 1000, pausedMs: 0, pausedAt: null, changes: [] });
/** Last week's Hill pyramid, to race: 30 min at 5 km/h. */
const LAST_PYRAMID = (() => {
  const at = Date.now() - 6 * 864e5;
  return { id: "tm-last", date: dayKey(-6), title: "Hill pyramid", startedAt: at, endedAt: at + 1800e3, kcal: 160, exercises: [{ id: "x", exerciseId: "x", name: "Walking, Treadmill", kind: "cardio", met: 5, minutes: 30 }], distanceM: 2500, splits: [720, 720], movingS: 1800, treadmill: { preset: "pyramid", climbM: 72, segments: [{ sec: 1800, kmh: 5, incline: 4 }] } };
})();

async function open(page: Page, extra: object = {}, live?: object) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.addInitScript(
    ([s, l]) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem("calories-detector:v1", s);
        if (l) localStorage.setItem("forge:treadmill-live", l);
        sessionStorage.setItem("seeded", "1");
      }
    },
    [JSON.stringify({ ...seedState(), sessions: [], ...extra }), live ? JSON.stringify(live) : ""] as const,
  );
  await page.goto("/");
  await expect(page.locator(".tabbar")).toBeVisible();
  return errors;
}
const train = (page: Page) => page.locator(".tabbar .tab").nth(2).click();
const tile = (page: Page) => page.getByTestId("treadmill-tile").filter({ visible: true });
async function openTreadmill(page: Page) {
  await train(page);
  await tile(page).click();
  return top(page);
}
const num = (s: string | null) => Number((s ?? "").replace(/[^\d.]/g, ""));

test("Quick log: 30 min at 6 km/h on 8% shows the calories with the hill counted, and saves to today and run history", async ({ page, context }) => {
  const errors = await open(page);
  await train(page);
  await expect(tile(page)).toContainText("Speed, incline & guided walks");
  await tile(page).click();
  const sheet = top(page);
  const est = sheet.getByTestId("tm-estimate");
  // 61 kg: 255 kcal on 8%, 124 kcal flat, 3 km, 240 m climbed.
  await expect(est).toContainText("255 kcal");
  await expect(est).toContainText("3.00 km");
  await expect(est).toContainText("10:00 /km");
  await expect(est).toContainText("240 m");
  await expect(est).toContainText("+131 kcal from the incline: the same walk flat burns 124 kcal.");
  await expect(sheet.getByTestId("tm-speed")).toContainText("Walking · 10:00 /km");
  await expect(sheet.getByTestId("tm-incline")).toContainText("A steady hill");

  // Steeper burns more; flat has no incline line.
  await sheet.getByTestId("tm-incline").getByRole("button", { name: "More Incline" }).click();
  await expect(sheet.getByTestId("tm-incline")).toContainText("8.5");
  expect(num(await est.locator(".stat-value").first().textContent())).toBeGreaterThan(255);
  for (let i = 0; i < 17; i++) await sheet.getByTestId("tm-incline").getByRole("button", { name: "Less Incline" }).click();
  await expect(sheet.getByTestId("tm-incline")).toContainText("Flat");
  await expect(est).toContainText("124 kcal");
  await expect(est.locator(".tm-note")).toHaveCount(0);
  // Back up to 8% and faster: past 8 km/h it counts as a run.
  for (let i = 0; i < 16; i++) await sheet.getByTestId("tm-incline").getByRole("button", { name: "More Incline" }).click();
  for (let i = 0; i < 25; i++) await sheet.getByTestId("tm-speed").getByRole("button", { name: "More Speed" }).click();
  await expect(sheet.getByTestId("tm-speed")).toContainText("8.5");
  await expect(sheet.getByTestId("tm-speed")).toContainText("Running");
  for (let i = 0; i < 25; i++) await sheet.getByTestId("tm-speed").getByRole("button", { name: "Less Speed" }).click();

  await sheet.getByTestId("tm-save-done").click();
  const saved = top(page).getByTestId("tm-saved");
  await expect(saved).toContainText("255 kcal");
  await expect(saved).toContainText("240 m");
  await expect(saved).toContainText("6.0 km/h");
  await expect(top(page).getByTestId("tm-charts")).toBeVisible();
  await expect.poll(async () => (await stored(page)).sessions?.length).toBe(1);
  const s = (await stored(page)).sessions[0];
  expect(s).toMatchObject({ title: "Treadmill walk", kcal: 255, distanceM: 3000, movingS: 1800, treadmill: { climbM: 240, segments: [{ sec: 1800, kmh: 6, incline: 8 }] } });
  expect(s.exercises[0].name).toBe("Walking, Treadmill");
  expect(s.splits).toEqual([600, 600, 600]);
  await top(page).getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".scrim")).toHaveCount(0);

  // In run history with a treadmill picture, not an empty map.
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 3.1478, longitude: 101.6953, accuracy: 6 });
  await page.route(/tile\.openstreetmap\.(org|fr)\//, (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' }));
  await page.getByRole("button", { name: /Track a run/ }).filter({ visible: true }).click();
  await page.getByTestId("run-history").click();
  const list = top(page).getByTestId("run-list");
  await expect(list).toContainText("3.00 km · Treadmill walk");
  await list.getByRole("button").first().click();
  await expect(top(page)).toContainText("Treadmill · climbed 240 m");
  await expect(top(page).getByTestId("tm-charts")).toBeVisible();
  await expect(top(page)).not.toContainText("Your route will draw here.");
  expect(errors).toEqual([]);
});

test("Guided: the three walks show their calories, and a pyramid in progress shows the hill, posts, flame and the race", async ({ page }) => {
  const errors = await open(page, { sessions: [LAST_PYRAMID] });
  const sheet = await openTreadmill(page);
  await sheet.getByRole("tab", { name: "Guided" }).click();
  await expect(sheet.getByTestId("tm-preset-12-3-30")).toContainText("~263 kcal");
  await expect(sheet.getByTestId("tm-preset-pyramid")).toContainText("~184 kcal");
  await expect(sheet.getByTestId("tm-preset-pyramid")).toContainText("Up to 10% and back down");
  await expect(sheet.getByTestId("tm-preset-intervals")).toContainText("6 × 2 min run at 9 km/h");
  await sheet.getByTestId("tm-preset-pyramid").click();
  const live = top(page).getByTestId("tm-live");
  await expect(live).toBeVisible();
  await expect(live).toContainText("Step 1 of 9");
  // Level with last time at the start: no minus sign on zero.
  await expect(live.getByTestId("tm-ghost")).toContainText(/Last time · 0 m/);
  await expect.poll(async () => (await liveWalk(page))?.preset).toBe("pyramid");
  await page.keyboard.press("Escape");
  // The tile keeps the clock while the sheet is closed.
  await expect(tile(page)).toContainText(/Walking · 0:0\d/);
  expect(errors).toEqual([]);
});

test("Live pyramid 13:40 in: step 4, next change flag, posts passed, ghost behind, change incline, too hard, pause, finish", async ({ page }) => {
  const errors = await open(page, { sessions: [LAST_PYRAMID] }, pyramidWalk(820));
  const sheet = await openTreadmill(page);
  const live = sheet.getByTestId("tm-live");
  await expect(live).toContainText("Step 4 of 9");
  await expect(live.getByTestId("tm-live-speed")).toContainText("5.5 km/h");
  await expect(live.getByTestId("tm-live-incline")).toContainText("8 %");
  // The next change on the hill: 10% in about 20 s.
  await expect(live.getByTestId("tm-next")).toContainText("10%");
  await expect(live.getByTestId("tm-next")).toContainText(/in 0:1\d|in 0:20/);
  // 51 m climbed: posts at 10–50 m lit, the ones ahead not.
  await expect(live.getByTestId("tm-scene")).toHaveAttribute("data-climbed", "51");
  await expect(live.getByTestId("tm-climbed")).toContainText("51");
  await expect(live.locator('[data-testid="tm-post"].passed[data-m="40"]')).toHaveCount(1);
  await expect(live.locator('[data-testid="tm-post"][data-m="60"]')).not.toHaveClass(/passed/);
  // Every 50 m post is the big one.
  for (const m of await live.locator('[data-testid="tm-post"]').evaluateAll((els) => els.map((e) => [Number(e.getAttribute("data-m")), e.classList.contains("big")] as const)))
    expect(m[1]).toBe(m[0] % 50 === 0);
  // Flame: ~80 kcal so far, burning hard on 8%, and where it ends.
  const flame = live.getByTestId("tm-flame");
  expect(num(await live.getByTestId("tm-kcal").textContent())).toBeGreaterThanOrEqual(79);
  await expect(flame).toHaveClass(/\bhard\b/);
  await expect(flame).toContainText("Burning hard");
  await expect(flame).toContainText(/~18\d kcal by the end/);
  // Last week's walk at 5 km/h is behind: about 70 m.
  await expect(live.getByTestId("tm-vs-last")).toContainText(/\+7\d m/);
  await expect(live.getByTestId("tm-ghost")).toBeVisible();

  // Steeper now: the incline changes for the rest of this step.
  await live.getByTestId("tm-live-incline").getByRole("button", { name: "More Incline" }).click();
  await expect(live.getByTestId("tm-live-incline")).toContainText("9 %");
  await expect(live.getByTestId("tm-scene")).toHaveAttribute("data-incline", "9");
  // Too hard eases the rest of the plan.
  await live.getByTestId("tm-too-hard").click();
  await expect(page.getByRole("status").filter({ hasText: "Made the rest a bit easier" })).toBeVisible();
  await expect(live.getByTestId("tm-live-incline")).toContainText("7 %");
  expect((await liveWalk(page)).plan.map((s: { incline: number }) => s.incline)).toEqual([1, 4, 6, 8, 8, 6, 4, 2, 0]);
  // Pause stops the clock.
  await live.getByTestId("tm-pause").click();
  await expect(live).toHaveAttribute("data-paused", "true");
  const t1 = await live.getByTestId("tm-time").textContent();
  await page.waitForTimeout(1500);
  await expect(live.getByTestId("tm-time")).toHaveText(t1!);
  await live.getByTestId("tm-pause").click();
  await expect(live).toHaveAttribute("data-paused", "false");

  await live.getByTestId("tm-finish").click();
  await expect(top(page).getByTestId("tm-saved")).toContainText("Hill pyramid");
  await expect.poll(async () => (await stored(page)).sessions?.length).toBe(2);
  const s = (await stored(page)).sessions.find((x: { id: string }) => x.id !== "tm-last");
  expect(s.treadmill.preset).toBe("pyramid");
  expect(s.treadmill.climbM).toBeGreaterThanOrEqual(51);
  expect(s.movingS).toBeGreaterThanOrEqual(820);
  expect(s.kcal).toBeGreaterThanOrEqual(80);
  await expect.poll(() => liveWalk(page)).toBeNull();
  expect(errors).toEqual([]);
});

test("As the walker climbs, no post sign is ever hidden under the next-change flag", async ({ page }) => {
  await page.clock.install({ time: Date.now() });
  const errors = await open(page, { sessions: [LAST_PYRAMID] }, pyramidWalk(780));
  const live = (await openTreadmill(page)).getByTestId("tm-live");
  await expect(live).toContainText("Step 4 of 9");
  // 13:00 to 14:20 into the pyramid, two seconds at a time: the posts slide back as the flag comes closer.
  for (let s = 0; s <= 80; s += 2) {
    const flag = live.getByTestId("tm-next").locator("rect");
    if (await flag.count()) {
      const f = (await flag.boundingBox())!;
      const signs = await live.locator('[data-testid="tm-post"] rect').evaluateAll((els) => els.map((e) => [e.parentElement!.getAttribute("data-m"), e.getBoundingClientRect().toJSON()] as const));
      for (const [m, b] of signs)
        expect(b.x < f.x + f.width && b.x + b.width > f.x && b.y < f.y + f.height && b.y + b.height > f.y, `${780 + s} s in: the ${m} m sign is under the flag`).toBe(false);
    }
    await page.clock.runFor(2000);
  }
  expect(errors).toEqual([]);
});

test("A guided walk saves itself when the plan ends, and a walk under a minute is not saved", async ({ page }) => {
  const errors = await open(page, {}, pyramidWalk(1805));
  await openTreadmill(page);
  const saved = top(page).getByTestId("tm-saved");
  await expect(saved).toContainText("Hill pyramid");
  await expect(saved).toContainText("184 kcal");
  await expect(saved).toContainText("131 m");
  await expect(saved).toContainText("2.64 km");
  await top(page).getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".scrim")).toHaveCount(0);
  await expect.poll(async () => (await stored(page)).sessions?.length).toBe(1);

  // A free walk started and stopped straight away.
  await tile(page).click();
  await top(page).getByTestId("tm-start").click();
  await expect(top(page).getByTestId("tm-live")).toBeVisible();
  await expect(top(page).getByTestId("tm-too-hard")).toHaveCount(0);
  await expect(top(page).getByTestId("tm-next")).toHaveCount(0);
  await top(page).getByTestId("tm-finish").click();
  await expect(page.getByRole("status").filter({ hasText: "Under a minute, so nothing was saved." })).toBeVisible();
  await expect.poll(() => liveWalk(page)).toBeNull();
  expect((await stored(page)).sessions).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("Turned sideways on the treadmill: big speed and incline with big buttons", async ({ page }) => {
  const errors = await open(page, {}, { ...pyramidWalk(400) });
  const sheet = await openTreadmill(page);
  const vp = page.viewportSize()!;
  await page.setViewportSize({ width: vp.height, height: vp.width });
  const box = sheet.locator(".tm-console-box").first();
  await expect(box).toBeVisible();
  await expect(sheet.locator(".tm-portrait")).toBeHidden();
  await expect(box).toContainText("5.5");
  await box.getByRole("button", { name: "More Speed" }).click();
  await expect(box).toContainText("6.0");
  const b = await box.getByRole("button", { name: "More Speed" }).boundingBox();
  expect(b!.width).toBeGreaterThanOrEqual(56);
  await expect(sheet.getByTestId("tm-finish")).toBeInViewport();
  await page.setViewportSize(vp);
  await expect(sheet.locator(".tm-portrait")).toBeVisible();
  expect(errors).toEqual([]);
});

const NAME = { en: "Treadmill", ms: "Treadmill", zh: "跑步机" };
for (const language of ["en", "ms", "zh"] as const) {
  test(`Designer (${language}): treadmill sheet, guided list, live hill, sideways and summary keep their spacing`, async ({ page }) => {
    const errors = await open(page, { language, sessions: [LAST_PYRAMID] }, pyramidWalk(820));
    const issues: Issue[] = [];
    await train(page);
    await expect(tile(page)).toContainText(NAME[language]);
    await tile(page).scrollIntoViewIfNeeded();
    await audit(page, `${language} · train tile`, issues);
    const sheet = top(page);
    await tile(page).click();
    const live = sheet.getByTestId("tm-live");
    await expect(live).toBeVisible();
    await page.waitForTimeout(400);
    await audit(page, `${language} · treadmill live`, issues);
    await snap(page, `${language}-3-live`);
    // Numbers stay on one line inside their cards.
    for (const el of await live.locator(".tm-now .stat-value, .tm-flame .stat-value, .tm-effort, .tm-row span").all()) {
      const fits = await el.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().height < 60);
      if (!fits) issues.push({ screen: `${language} · treadmill live`, kind: "overflow", detail: (await el.textContent()) ?? "" });
    }
    // Cards in a row don't overlap each other.
    const boxes = await live.locator(".tm-now > .card").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom })));
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]];
        expect(a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5).toBe(true);
      }
    const vp = page.viewportSize()!;
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await expect(sheet.locator(".tm-console-box").first()).toBeVisible();
    await audit(page, `${language} · treadmill sideways`, issues);
    await snap(page, `${language}-4-sideways`);
    await page.setViewportSize(vp);
    await live.getByTestId("tm-finish").click();
    await expect(sheet.getByTestId("tm-saved")).toBeVisible();
    await page.waitForTimeout(400);
    await audit(page, `${language} · treadmill saved`, issues);
    await snap(page, `${language}-5-saved`);
    await top(page).locator(".btn").last().click();
    await expect(page.locator(".scrim")).toHaveCount(0);

    await tile(page).click();
    await expect(top(page).getByTestId("tm-quick")).toBeVisible();
    await page.waitForTimeout(400);
    await audit(page, `${language} · treadmill quick log`, issues);
    await snap(page, `${language}-1-quick`);
    await top(page).getByTestId("tm-save-done").scrollIntoViewIfNeeded();
    await audit(page, `${language} · treadmill quick log end`, issues);
    await top(page).getByRole("tab").nth(1).click();
    await expect(top(page).getByTestId("tm-guided")).toBeVisible();
    await audit(page, `${language} · treadmill guided`, issues);
    await snap(page, `${language}-2-guided`);
    expect(issues).toEqual([]);
    expect(errors).toEqual([]);
  });
}
