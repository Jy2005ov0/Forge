import { devices, expect, test, type Browser } from "./support/test";
import { audit, closeSettings, dayKey, openMeal, openSettings, seedState, type Issue } from "./support/audit";
import { fakeMapTiles } from "./support/mapTiles";

/**
 * Deep UI scan: visits every screen and sheet on small, regular and large iPhones and
 * Android phones, in light and dark mode, and checks each one for layout, touch and
 * accessibility problems. Runs once (from the "iPhone 14" project) and fans out itself.
 */

const DEVICES = ["iPhone SE", "iPhone 14", "iPhone 15 Pro Max", "Pixel 7", "Galaxy S9+"] as const;
const SCHEMES = ["light", "dark"] as const;
// Forge has one look, Volt.
const LOOKS = ["volt"] as const;

async function scan(browser: Browser, device: (typeof DEVICES)[number], scheme: (typeof SCHEMES)[number], look: (typeof LOOKS)[number] = "volt") {
  const issues: Issue[] = [];
  const ctx = await browser.newContext({ ...devices[device], colorScheme: scheme, locale: "en-MY", timezoneId: "Asia/Kuala_Lumpur", baseURL: test.info().project.use.baseURL });
  if (look !== "volt")
    await ctx.addInitScript((l) => {
      try {
        if (!localStorage.getItem("calories-detector:v1")) localStorage.setItem("calories-detector:v1", JSON.stringify({ look: l }));
      } catch {
        // about:blank and other frames without storage
      }
    }, look);
  // The run map's street tiles, as on a phone with internet (stand-ins here).
  await fakeMapTiles(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => issues.push({ screen: "runtime", kind: "page-error", detail: e.message }));
  page.on("console", (m) => {
    if (m.type() === "error" && !/openfoodfacts|ERR_TUNNEL|Failed to load resource: the server responded with a status of 503/.test(m.text())) issues.push({ screen: "runtime", kind: "console-error", detail: m.text().slice(0, 200) });
  });
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  const tab = (name: string) => page.getByRole("navigation").getByRole("button", { name, exact: true }).click();
  const dialog = () => page.getByRole("dialog").last();
  const close = async () => {
    await dialog().getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };

  // ── First launch ───────────────────────────────────
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-look", look);
  await audit(page, "Onboarding · about you (empty)", issues);
  await page.getByRole("tab", { name: "Male", exact: true }).filter({ visible: true }).first().click();
  await page.getByLabel("Age").filter({ visible: true }).fill("30");
  await page.getByLabel("Height").filter({ visible: true }).fill("172");
  await page.getByLabel("Weight", { exact: true }).filter({ visible: true }).fill("75");
  await audit(page, "Onboarding · about you", issues);
  for (const s of ["goal", "activity", "training"]) {
    if (s === "activity") await page.getByRole("button", { name: /Lose fat/ }).filter({ visible: true }).click();
    if (s === "training") await page.getByRole("button", { name: /Lightly active/ }).filter({ visible: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await audit(page, `Onboarding · ${s}`, issues);
  }
  await page.getByRole("button", { name: "Build my plan" }).click();
  await audit(page, "Today · first day", issues);
  await page.getByRole("button", { name: "How to use the app" }).click();
  await audit(page, "Quick tour · step 1", issues);
  await page.getByRole("button", { name: "Skip" }).click();

  // ── A real user's data ─────────────────────────────
  // Seeded before the app starts: the app saves its own state when the page is left, which would
  // overwrite anything written into storage behind its back.
  await page.addInitScript((state) => {
    try {
      if (location.protocol.startsWith("http") && !sessionStorage.getItem("seeded")) {
        localStorage.setItem("calories-detector:v1", state);
        sessionStorage.setItem("seeded", "1");
      }
    } catch {
      // about:blank has no storage
    }
  }, JSON.stringify(seedState()));
  await page.goto("about:blank");
  await page.goto("/");

  // ── Today ──────────────────────────────────────────
  await audit(page, "Today", issues);
  await page.getByRole("button", { name: /Body check · BMI/ }).click();
  await audit(page, "Body check", issues);
  await page.locator(".sheet-body").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await audit(page, "Body check · recommendations", issues);
  await close();
  // Barcode (no camera in the test browser → the typed-number fallback)
  await page.route("https://world.openfoodfacts.org/api/v2/product/**", (r) =>
    r.fulfill({
      json: {
        status: 1,
        product: {
          code: "9556001234567",
          product_name: "Milo 3in1 Activ-Go Kurang Manis with an extra long product name",
          brands: "Nestlé",
          serving_quantity: 33,
          serving_size: "1 sachet (33 g)",
          nutriments: { "energy-kcal_100g": 412, proteins_100g: 7.5, carbohydrates_100g: 74, fat_100g: 9, sugars_100g: 50, fiber_100g: 3, "saturated-fat_100g": 5, sodium_100g: 0.2 },
        },
      },
    }),
  );
  await page.getByRole("button", { name: /Scan barcode/ }).click();
  await audit(page, "Barcode scanner", issues);
  await dialog().getByLabel("Barcode number").filter({ visible: true }).fill("9556001234567");
  await dialog().getByRole("button", { name: "Look up" }).click();
  await expect(dialog()).toContainText("Milo 3in1");
  await audit(page, "Barcode · product", issues);
  await close();

  // Water and progress
  await page.getByRole("button", { name: /^Add \d+ ml of water$/ }).click();
  await page.getByTestId("your-week").filter({ visible: true }).click();
  await page.getByTestId("open-progress").click();
  await audit(page, "Progress · weight", issues);
  await page.locator(".sheet-body").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await audit(page, "Progress · water", issues);
  await close();
  await page.getByRole("button", { name: /^Cup size \d+ ml, change$/ }).click();
  await audit(page, "Water · cup size", issues);
  await close();
  await page.getByTestId("cycle-card").getByRole("button", { name: "Period calendar" }).click();
  await audit(page, "Period calendar", issues);
  await close();
  await openMeal(page);
  await page.locator(".log-edit").first().click();
  await audit(page, "Edit a logged food", issues);
  await close();

  await page.getByRole("button", { name: "Switch person" }).click();
  await audit(page, "Switch person", issues);
  await close();

  // ── Food ───────────────────────────────────────────
  await tab("Food");
  await audit(page, "Food · recent", issues);
  for (const v of ["My Meals", "My Foods", "Browse"]) {
    await page.getByRole("tab", { name: v }).click();
    await audit(page, `Food · ${v}`, issues);
  }
  await page.getByLabel("Search foods").filter({ visible: true }).fill("chicken");
  await audit(page, "Food · search results", issues);
  await page.getByLabel("Search foods").filter({ visible: true }).fill("general tso");
  await page.locator(".row:visible", { hasText: "General Tso's chicken" }).first().click();
  await audit(page, "Food detail", issues);
  await page.locator(".sheet-body").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await audit(page, "Food detail · nutrition", issues);
  await close();
  await page.getByLabel("Search foods").filter({ visible: true }).fill("nasi lemak");
  await page.locator(".row:visible", { hasText: "Nasi lemak ayam goreng" }).first().click();
  await audit(page, "Dish editor (What's in it)", issues);
  await page.getByTestId("dish-parts").getByRole("button", { name: "More Fried egg" }).click();
  await page.getByTestId("dish-parts").getByRole("button", { name: "Add an ingredient" }).click();
  await audit(page, "Dish editor · add ingredient", issues);
  await page.getByRole("dialog", { name: "Add food" }).locator(".row:visible").first().click();
  await audit(page, "Dish editor · customised", issues);
  await close();
  // Halal: pork dishes are hidden until shown, then flagged
  await page.getByLabel("Search foods").filter({ visible: true }).fill("pork");
  await audit(page, "Food · avoid filter", issues);
  await page.getByRole("button", { name: /Hiding foods you avoid/ }).click();
  await audit(page, "Food · avoid flags", issues);
  await page.locator(".row:visible", { hasText: /pork/i }).first().click();
  await audit(page, "Food detail · not halal", issues);
  await close();
  await page.getByRole("button", { name: /Showing all foods/ }).click();
  await page.getByLabel("Clear search").filter({ visible: true }).click();
  await page.getByRole("button", { name: "Build meal" }).click();
  await page.getByRole("button", { name: "Add food" }).first().click();
  await audit(page, "Food picker", issues);
  await dialog().locator(".row:visible").first().click();
  await audit(page, "Meal builder", issues);
  await close();
  await page.getByRole("button", { name: "New food" }).first().click();
  await audit(page, "New food", issues);
  await dialog().getByRole("button", { name: "Cancel" }).click();

  // ── Train ──────────────────────────────────────────
  await tab("Train");
  await audit(page, "Train", issues);
  await page.getByRole("button", { name: /Exercise library/ }).click();
  await audit(page, "Exercise library · strength", issues);
  await dialog().getByRole("tab", { name: "Cardio & Sports" }).click();
  await audit(page, "Exercise library · cardio", issues);
  await dialog().locator(".row:visible").first().click();
  await audit(page, "Exercise detail", issues);
  await dialog().getByRole("button", { name: "Close", exact: true }).click();
  // A gym exercise's page, with its photos.
  await dialog().getByRole("tab", { name: "Strength" }).click();
  await dialog().locator(".row:visible").first().click();
  await expect(page.getByTestId("move-figure-3d")).toBeVisible();
  await audit(page, "Exercise detail · 3D", issues);
  await dialog().getByRole("tab", { name: "Animation" }).click();
  await expect(page.getByTestId("move-figure")).toBeVisible();
  await audit(page, "Exercise detail · animation", issues);
  await dialog().getByRole("tab", { name: "Photos" }).click();
  await expect(page.getByTestId("exercise-picture")).toBeVisible();
  await audit(page, "Exercise detail · photos", issues);
  await dialog().getByRole("button", { name: "Close", exact: true }).click();
  await close();
  await page.locator('[data-tour="clock-in"]').click();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await dialog().locator(".row:visible", { hasText: "Barbell squat" }).or(dialog().locator(".row:visible").first()).first().click();
  await dialog().getByRole("button", { name: /Add to workout/ }).click();
  await audit(page, "Workout · live", issues);
  await page.getByRole("button", { name: "Mark set done" }).first().click();
  await audit(page, "Workout · rest timer", issues);
  await page.getByRole("timer", { name: "Rest timer" }).getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await audit(page, "Workout summary", issues);
  await page.getByRole("button", { name: "Finish workout" }).click();
  await audit(page, "Train · done, records", issues);

  // ── Plan ───────────────────────────────────────────
  await tab("Plan");
  await audit(page, "Plan · training", issues);
  await page.getByRole("button", { name: "Body-part split" }).click();
  await audit(page, "Plan · body-part split", issues);
  await page.getByRole("tab", { name: "Nutrition" }).click();
  await audit(page, "Plan · nutrition", issues);

  // ── Goal challenges: the list, two goals, and the goal's card on Train (kept on for later screens) ──
  await page.getByRole("tab", { name: "Training" }).click();
  await page.getByTestId("goals-card").filter({ visible: true }).click();
  await audit(page, "Goal challenges", issues);
  await dialog().getByRole("button", { name: /^50 push-ups/ }).click();
  await audit(page, "Goal · 50 push-ups", issues);
  await dialog().getByRole("button", { name: /^Close$/ }).click();
  await dialog().getByRole("button", { name: /^Visible abs/ }).click();
  await audit(page, "Goal · visible abs", issues);
  await dialog().getByTestId("start-goal").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tab("Train");
  await audit(page, "Train · goal challenge", issues);

  // ── New in 1.1: camera coach, recipe, watch & band, buddies ──
  await tab("Train");
  await page.getByTestId("more-tools").filter({ visible: true }).scrollIntoViewIfNeeded();
  await audit(page, "Train · More tools", issues);
  await page.getByTestId("camera-coach").filter({ visible: true }).click();
  await audit(page, "Camera coach", issues);
  await page.getByRole("dialog").last().getByRole("button", { name: /^Close$/ }).click();
  await page.getByTestId("buddies-row").filter({ visible: true }).click();
  await audit(page, "Workout buddies", issues);
  await page.getByRole("dialog").last().getByRole("button", { name: /^Close$/ }).click();
  await tab("Food");
  await page.getByTestId("recipe-tile").click();
  await audit(page, "Cook a recipe", issues);
  await page.getByRole("dialog").last().getByRole("button", { name: /^Close$/ }).click();

  // ── Profile ────────────────────────────────────────
  await tab("Profile");
  await audit(page, "Profile", issues);
  await page.locator(".section-header", { hasText: "Allergies" }).first().scrollIntoViewIfNeeded();
  await audit(page, "Profile · Allergies", issues);
  await openSettings(page);
  for (const section of ["Appearance", "Reminders", "Language", "Data"]) {
    await page.getByTestId("settings").locator(".section-header", { hasText: section }).first().scrollIntoViewIfNeeded();
    await audit(page, `Settings · ${section}`, issues);
  }
  await page.getByTestId("devices-row").click();
  await audit(page, "Watch & band", issues);
  await page.getByRole("dialog").last().getByRole("button", { name: /^Close$/ }).click();
  await closeSettings(page);
  await page.getByRole("tab", { name: "Ramadan" }).click();
  await audit(page, "Profile · Ramadan times", issues);
  await tab("Today");
  await audit(page, "Today · Ramadan", issues);
  await tab("Plan");
  await page.getByRole("tab", { name: "Nutrition" }).click();
  await audit(page, "Plan · Ramadan nutrition", issues);

  // Other languages: longer words must still fit
  const nav = page.getByRole("navigation").getByRole("button");
  for (const [lang, label] of [["Malay", "Bahasa Melayu"], ["Chinese", "中文"]] as const) {
    await nav.last().click();
    await openSettings(page);
    await page.getByRole("button", { name: label }).click();
    await audit(page, `${lang} · Settings`, issues);
    await closeSettings(page);
    await audit(page, `${lang} · Profile`, issues);
    for (let i = 0; i < 4; i++) {
      await nav.nth(i).click();
      await audit(page, `${lang} · tab ${i + 1}`, issues);
    }
  }
  await nav.last().click();
  await openSettings(page);
  await page.getByRole("button", { name: "English" }).click();
  // Settings with the backup rows.
  await page.getByTestId("settings").locator(".section-header", { hasText: "Data" }).scrollIntoViewIfNeeded();
  await audit(page, "Settings · data and backup", issues);
  await closeSettings(page);
  await page.getByRole("tab", { name: "Off" }).click();
  // (Let that change save before the stored data is edited below.)
  await page.waitForTimeout(800);

  // A late period: the advice on Today, with reasons from her logs (she's now fasting 16:8).
  await page.evaluate((periods) => {
    const s = JSON.parse(localStorage.getItem("calories-detector:v1")!);
    s.periods = periods;
    s.profile = { ...s.profile, fasting: "16:8" };
    localStorage.setItem("calories-detector:v1", JSON.stringify(s));
  }, [-81, -53].map((d, i) => ({ id: `late${i}`, date: dayKey(d), createdAt: i })));
  await page.reload();
  await tab("Today");
  await page.getByTestId("cycle-card").scrollIntoViewIfNeeded();
  await audit(page, "Today · period late", issues);
  await page.getByTestId("cycle-card").getByRole("button", { name: "What to do" }).click();
  await audit(page, "Period late · advice", issues);
  await page.locator(".sheet-body").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await audit(page, "Period late · advice (end)", issues);
  await close();

  // ── Everyday extras ────────────────────────────────
  await tab("Today");
  for (const [name, title] of [["Quick add", "Quick add"], ["Say it", "Say what you ate"], ["Your week", "Your week"]] as const) {
    await page.getByRole("button", { name: new RegExp(name) }).first().click();
    await expect(page.getByRole("dialog", { name: title })).toBeVisible();
    await audit(page, `Today · ${name}`, issues);
    await close();
  }
  const ideas = page.getByTestId("meal-ideas");
  await ideas.scrollIntoViewIfNeeded();
  await audit(page, "Today · meal ideas", issues);
  await ideas.getByRole("button", { name: "Meal idea settings" }).click();
  await audit(page, "Meal ideas · settings", issues);
  await page.locator(".sheet-body").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await audit(page, "Meal ideas · settings (end)", issues);
  await close();
  await tab("Food");
  await page.getByRole("tab", { name: "Favourites" }).click();
  await audit(page, "Food · Favourites", issues);
  await tab("Train");
  for (const [name, title] of [["Track a run", "Track a run"], ["Gym tools", "Gym tools"], ["Strength progress", "Strength progress"]] as const) {
    await page.getByRole("button", { name: new RegExp(name) }).first().click();
    await expect(page.getByRole("dialog", { name: title })).toBeVisible();
    await audit(page, `Train · ${name}`, issues);
    await close();
  }
  await page.locator(".section-header", { hasText: "My routines" }).getByRole("button", { name: "New" }).click();
  await audit(page, "Train · new routine", issues);
  await close();
  await tab("Plan");
  await page.getByRole("tab", { name: "Meal planner" }).click();
  await audit(page, "Plan · meal planner", issues);
  await page.getByRole("button", { name: "Grocery list for the week" }).click();
  await audit(page, "Plan · grocery list", issues);
  await close();
  await tab("Profile");
  for (const name of ["Supplements & medicine", "Badges & challenges"]) {
    await page.getByRole("button", { name: new RegExp(name) }).first().click();
    await audit(page, `Profile · ${name}`, issues);
    await close();
  }
  await page.getByRole("radio", { name: "Pregnant · 2nd trimester" }).click();
  await audit(page, "Profile · pregnancy", issues);
  await page.getByRole("radio", { name: "Off" }).click();
  await openSettings(page);
  await page.getByRole("tab", { name: "Extra large" }).click();
  await closeSettings(page);
  await tab("Today");
  await audit(page, "Today · extra large text", issues);
  await page.getByTestId("meal-ideas").scrollIntoViewIfNeeded();
  await audit(page, "Today · meal ideas, extra large text", issues);
  await tab("Profile");
  await openSettings(page);
  await page.getByRole("tab", { name: "Normal" }).click();
  await closeSettings(page);
  // The new screens in Chinese and Malay.
  for (const [lang, label, settings] of [["Chinese", "中文", "餐点建议设置"], ["Malay", "Bahasa Melayu", "Tetapan idea hidangan"]] as const) {
    await openSettings(page);
    await page.getByRole("button", { name: label }).click();
    await closeSettings(page);
    await page.getByRole("navigation").getByRole("button").first().click();
    await page.getByTestId("meal-ideas").scrollIntoViewIfNeeded();
    await audit(page, `${lang} · meal ideas`, issues);
    await page.getByTestId("meal-ideas").getByRole("button", { name: settings }).click();
    await audit(page, `${lang} · meal idea settings`, issues);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("navigation").getByRole("button").last().click();
  }
  await openSettings(page);
  await page.getByRole("button", { name: "English" }).click();
  await closeSettings(page);

  await ctx.close();
  return issues;
}

for (const look of LOOKS)
for (const device of DEVICES) {
  for (const scheme of SCHEMES) {
    test(`UI scan · ${device} · ${scheme}${look === "volt" ? "" : ` · ${look}`}`, async ({ browser }, info) => {
      test.skip(info.project.name !== "iPhone 14", "the scan covers every device itself");
      test.setTimeout(600_000);
      const issues = await scan(browser, device, scheme, look);
      const blocking = issues.filter((i) => i.kind !== "tap-target-small");
      await info.attach("ui-issues.json", { body: JSON.stringify(issues, null, 2), contentType: "application/json" });
      if (process.env.SCAN_REPORT) {
        const fs = await import("node:fs");
        fs.mkdirSync(process.env.SCAN_REPORT, { recursive: true });
        fs.writeFileSync(`${process.env.SCAN_REPORT}/${device.replace(/\W/g, "")}-${scheme}-${look}.json`, JSON.stringify(issues, null, 2));
      }
      expect(blocking, blocking.map((i) => `[${i.screen}] ${i.kind}: ${i.detail}`).join("\n")).toEqual([]);
    });
  }
}
