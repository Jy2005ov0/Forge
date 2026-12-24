import { expect, test, type Page } from "./support/test";
import { closeSettings, dayKey, openSettings, seedState } from "./support/audit";

// Watch & band: Apple Health / Health Connect sync (a stand-in health app with a Xiaomi band's data),
// a heart-rate band over Bluetooth (a stand-in band), live heart rate in a workout, and zones after.

const IGNORED_CONSOLE = /openfoodfacts|ERR_TUNNEL|ERR_INTERNET|Failed to load resource/;
const tab = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name: new RegExp(`^${name}`) }).click();
const top = (page: Page) => page.getByRole("dialog").last();
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("calories-detector:v1") ?? "{}"));

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !IGNORED_CONSOLE.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  // A workout in progress for 10 minutes (a treadmill session).
  const startedAt = Date.now() - 10 * 60_000;
  const live = { id: "live", date: dayKey(0), title: "Workout", startedAt, kcal: 0, exercises: [{ id: "tm", exerciseId: "Treadmill", name: "Treadmill", kind: "cardio", met: 8, minutes: 10 }] };
  const state = { ...seedState(), sessions: [live], activeSessionId: "live", days: [] };
  await page.addInitScript((s) => {
    if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
      localStorage.setItem("calories-detector:v1", s);
      sessionStorage.setItem("seeded", "1");
    }
  }, JSON.stringify(state));
  // A health app holding what Mi Fitness wrote: today's steps, last night's sleep, a resting heart
  // rate, and a 30-minute run with heart rate.
  await page.addInitScript(() => {
    const now = new Date();
    const at = (h: number, m = 0, dayOffset = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, h, m).toISOString();
    const runStart = Date.now() - 3 * 3600_000;
    (window as unknown as { __forgeHealth: object }).__forgeHealth = {
      queryAggregated: async () => ({ samples: [{ startDate: at(0), endDate: at(23, 59), value: 9876 }] }),
      readSamples: async ({ dataType }: { dataType: string }) => {
        if (dataType === "sleep") return { samples: [{ dataType, value: 0, unit: "minute", startDate: at(23, 0, -1), endDate: at(6, 30), sleepState: "asleep" }] };
        if (dataType === "restingHeartRate") return { samples: [{ dataType, value: 58, unit: "bpm", startDate: at(8), endDate: at(8) }] };
        if (dataType === "heartRate") return { samples: Array.from({ length: 180 }, (_, i) => ({ dataType, value: 150, unit: "bpm", startDate: new Date(runStart + i * 10_000).toISOString(), endDate: new Date(runStart + i * 10_000).toISOString() })) };
        return { samples: [] };
      },
      queryWorkouts: async () => ({
        workouts: [{ workoutType: "running", duration: 1800, totalEnergyBurned: 310, totalDistance: 5020, startDate: new Date(runStart).toISOString(), endDate: new Date(runStart + 1800_000).toISOString(), sourceName: "Mi Fitness", platformId: "mi-run-1" }],
      }),
    };
    (window as unknown as { __forgeHr: object }).__forgeHr = { name: "Xiaomi Smart Band 10" };
  });
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();
  return errors;
}

test("Watch & band: train with live heart rate from a band, and sync a Xiaomi band through the health app", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Profile");
  await openSettings(page);
  await page.getByTestId("devices-row").click();
  const sheet = top(page);
  await expect(sheet).toContainText("How to connect a Xiaomi band");

  // Pair the band, and set a max heart rate.
  await sheet.getByTestId("pair-band").click();
  await expect(sheet.getByTestId("band-status")).toContainText("Xiaomi Smart Band 10");
  await sheet.getByRole("button", { name: "More Max heart rate" }).click();
  await expect(sheet.getByTestId("zone-legend")).toBeVisible();
  await sheet.getByRole("button", { name: /^Close$/ }).click();
  await expect(page.getByTestId("devices-row")).toContainText("Xiaomi Smart Band 10");
  await closeSettings(page);

  // The workout in progress shows the heart rate live, and keeps it when it ends.
  await page.evaluate(() => {
    const push = (window as unknown as { __forgeHrPush: (bpm: number, msAgo?: number) => void }).__forgeHrPush;
    for (let i = 60; i >= 0; i--) push(i > 30 ? 128 : 165, i * 1000);
  });
  await tab(page, "Train");
  await expect(page.getByTestId("live-heart")).toContainText("165");
  await expect(page.getByTestId("live-heart")).toContainText("Zone 4");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await top(page).getByRole("button", { name: "Finish workout" }).click();
  await expect.poll(async () => (await stored(page)).sessions[0]?.hr?.max).toBe(165);
  // After a block or program the app may ask how it went; close anything left open.
  while (await page.getByRole("dialog").count()) await top(page).getByRole("button", { name: /^Close$|^Skip$|^Done$/ }).first().click();

  // Sync with the health app: steps, sleep, resting heart rate and the run come in.
  await tab(page, "Profile");
  await openSettings(page);
  await page.getByTestId("devices-row").click();
  await top(page).getByRole("switch", { name: /Sync with/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "9,876 steps today" })).toBeVisible();
  await expect(top(page).getByTestId("health-sync")).toContainText("Last synced");
  await expect.poll(async () => (await stored(page)).days.some((d: { id: string }) => d.id === dayKey(0))).toBe(true);
  let s = await stored(page);
  const today = s.days.find((d: { id: string }) => d.id === dayKey(0));
  expect(today.steps).toBe(9876);
  expect(today.sleepH).toBe(7.5);
  expect(today.sleepFrom).toBe("health");
  expect(today.restingHr).toBe(58);
  const run = s.sessions.find((x: { source?: string }) => x.source === "Mi Fitness");
  expect(run.title).toBe("Run");
  expect(run.hr.avg).toBe(150);
  // Syncing again doesn't add the run twice.
  await top(page).getByTestId("health-sync").click();
  await expect(page.getByRole("status").filter({ hasText: "Synced" })).toBeVisible();
  expect((await stored(page)).sessions.filter((x: { source?: string }) => x.source === "Mi Fitness")).toHaveLength(1);
  await top(page).getByRole("button", { name: /^Close$/ }).click();
  await closeSettings(page);

  // Train: the run from the watch is in the history with its heart rate, and opens with zones.
  await tab(page, "Train");
  await expect(page.getByTestId("heart-week")).toContainText("Cardio points");
  await expect(page.getByTestId("heart-week")).toContainText("Resting heart rate 58 bpm");
  await page.getByRole("button", { name: "Details of Run" }).click();
  await expect(top(page).getByTestId("workout-hr")).toContainText("150");
  await expect(top(page)).toContainText("From Mi Fitness");
  await expect(top(page).getByTestId("zone-bar")).toBeVisible();
  await top(page).getByRole("button", { name: /^Close$/ }).click();

  // Turning sync off stops it; the band can be forgotten.
  await tab(page, "Profile");
  await openSettings(page);
  await page.getByTestId("devices-row").click();
  await top(page).getByRole("switch", { name: /Sync with/ }).click();
  await top(page).getByRole("button", { name: "Forget this band" }).click();
  await expect(top(page).getByTestId("pair-band")).toBeVisible();
  await expect.poll(async () => (await stored(page)).devices.health).toBe(false);
  s = await stored(page);
  expect(s.devices.band).toBeUndefined();
  expect(errors).toEqual([]);
});

test("On iPhone there's no Apple Health: only Bluetooth, and a Xiaomi Smart Band 9 Pro connected to Mi Fitness is listed and explained", async ({ page }) => {
  const errors = await open(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __forgeIos: boolean; __forgeHr: object };
    w.__forgeIos = true;
    w.__forgeHr = {
      name: "unused",
      devices: [
        { id: "b9p", name: "Xiaomi Smart Band 9 Pro A1B2", hr: false, connected: true },
        { id: "strap", name: "Polar H10", hr: true, connected: false, rssi: -60 },
      ],
    };
  });
  await page.reload();
  await tab(page, "Profile");
  await openSettings(page);
  await page.getByTestId("devices-row").click();
  const sheet = top(page);
  await expect(sheet).toContainText("Pair a band, watch or chest strap that broadcasts heart rate");
  await expect(sheet.getByRole("switch", { name: /Sync with/ })).toHaveCount(0);
  await expect(sheet).not.toContainText("Apple Health");
  await sheet.getByTestId("pair-band").click();
  const picker = top(page);
  await expect(picker.getByTestId("band-list").locator(".row-title")).toHaveText(["Polar H10", "Xiaomi Smart Band 9 Pro A1B2"]);
  await expect(picker.getByTestId("band-list")).toContainText("No heart rate broadcast · Connected to this phone");
  if (process.env.SH) await page.screenshot({ path: `${process.env.SH}/iphone-picker.png` });
  await picker.getByRole("button", { name: /Xiaomi Smart Band 9 Pro/ }).click();
  await expect(picker.getByTestId("band-problem")).toContainText("doesn't have Heart rate broadcast, so it only sends heart rate to Mi Fitness");
  await picker.getByRole("button", { name: /Polar H10/ }).click();
  await expect(top(page).getByTestId("band-status")).toContainText("Polar H10");
  expect(errors).toEqual([]);
});

test("Pairing lists bands already connected to the phone, puts the ones sending heart rate first, and explains a band that can't", async ({ page }) => {
  const errors = await open(page);
  await page.addInitScript(() => {
    (window as unknown as { __forgeHr: object }).__forgeHr = {
      name: "unused",
      devices: [
        { id: "spk", name: "JBL Flip 6", hr: false, connected: false, rssi: -40 },
        { id: "b9", name: "Xiaomi Smart Band 9", hr: false, connected: true },
        { id: "b10", name: "Xiaomi Smart Band 10", hr: true, connected: true },
      ],
    };
  });
  await page.reload();
  await tab(page, "Profile");
  await openSettings(page);
  await page.getByTestId("devices-row").click();
  await top(page).getByTestId("pair-band").click();
  const picker = top(page);
  await expect(picker).toContainText("Bands already connected to this phone are listed too");
  const rows = picker.getByTestId("band-list").locator(".row-title");
  await expect(rows).toHaveText(["Xiaomi Smart Band 10", "Xiaomi Smart Band 9", "JBL Flip 6"]);
  await expect(picker.getByTestId("band-list")).toContainText("Sends heart rate · Connected to this phone");
  if (process.env.SH) await page.screenshot({ path: `${process.env.SH}/band-picker.png` });
  // The Band 9 connects to Mi Fitness but doesn't share heart rate: say so, and stay on the list.
  await picker.getByRole("button", { name: /Xiaomi Smart Band 9/ }).click();
  await expect(picker.getByTestId("band-problem")).toContainText("Xiaomi Smart Band 9 doesn't have Heart rate broadcast, so it can't send heart rate live");
  await picker.getByRole("button", { name: /Xiaomi Smart Band 10/ }).click();
  await expect(top(page).getByTestId("band-status")).toContainText("Xiaomi Smart Band 10");
  await expect(page.getByTestId("band-list")).toHaveCount(0);
  expect(errors).toEqual([]);
});
