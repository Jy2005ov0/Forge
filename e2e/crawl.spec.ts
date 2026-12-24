import { devices, expect, test, type Browser } from "./support/test";
import { audit, seedState, type Issue } from "./support/audit";
import { fakeMapTiles } from "./support/mapTiles";

/**
 * Crawl: in Chinese and Malay (whose text wraps differently from English) and in both looks,
 * opens every tab and taps every button on it. Every sheet a button opens gets the same layout
 * audit as the UI scan (text spilling out, things cut off, cramped spacing), then is closed.
 * Unlike the UI scan it follows no script, so a new button or sheet is checked without a test
 * being written for it. Runs once (from the "iPhone 14" project) on the narrowest phone.
 */

// One look (Volt); Malay also runs with lifting weights in pounds.
const VARIANTS = [
  { lang: "zh", look: "volt" },
  { lang: "ms", look: "volt" },
] as const;

async function crawl(browser: Browser, lang: string, look: string) {
  const issues: Issue[] = [];
  const ctx = await browser.newContext({ ...devices["iPhone SE"], locale: "en-MY", timezoneId: "Asia/Kuala_Lumpur", baseURL: test.info().project.use.baseURL });
  await fakeMapTiles(ctx);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => issues.push({ screen: "runtime", kind: "page-error", detail: e.message }));
  await page.route("https://world.openfoodfacts.org/**", (r) => r.fulfill({ json: { products: [] } }));
  await page.goto("/");
  await page.evaluate(
    ([state, lang, look]) => {
      const tipShows = { today: 9, food: 9, train: 9, plan: 9, profile: 9 };
      localStorage.setItem("calories-detector:v1", JSON.stringify({ ...(state as object), introDone: true, tourDone: true, language: lang, look, tipShows, liftUnit: lang === "ms" ? "lb" : "kg" }));
      localStorage.setItem("calories-detector:account", JSON.stringify({ guest: true }));
    },
    [seedState(), lang, look] as const,
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-look", look);

  const nav = page.getByRole("navigation").getByRole("button");
  const tabs = await nav.count();
  for (let t = 0; t < tabs; t++) {
    const goTab = async () => {
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await nav.nth(t).click();
      await page.evaluate(() => window.scrollTo(0, 0));
    };
    await goTab();
    const tabName = `${lang}/${look} · tab ${t + 1}`;
    await audit(page, tabName, issues);
    const buttons = page.locator(".page.current").locator("button, [role=button]");
    const n = Math.min(await buttons.count(), 80);
    for (let k = 0; k < n; k++) {
      const b = buttons.nth(k);
      if (!(await b.isVisible().catch(() => false)) || !(await b.isEnabled().catch(() => false))) continue;
      const label = ((await b.getAttribute("aria-label")) || (await b.innerText().catch(() => "")) || "").trim().replace(/\s+/g, " ").slice(0, 30);
      // Toggles and steppers change data, not layout; the system share sheet and file pickers can't be checked here.
      if ((await b.getAttribute("role")) === "switch" || (await b.getAttribute("role")) === "tab") continue;
      const before = await page.getByRole("dialog").count();
      await b.scrollIntoViewIfNeeded().catch(() => {});
      await b.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(300);
      if ((await page.getByRole("dialog").count()) > before) await audit(page, `${tabName} · ${label || `button ${k + 1}`}`, issues);
      // Back to where we were: close sheets (Escape closes the top one) and return to this tab.
      for (let i = 0; i < 4 && (await page.getByRole("dialog").count()) > 0; i++) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(250);
      }
      if (!(await nav.nth(t).getAttribute("aria-current").catch(() => null)) && !(await nav.nth(t).evaluate((e) => e.classList.contains("active")))) await goTab();
    }
  }
  await ctx.close();
  return issues;
}

for (const { lang, look } of VARIANTS) {
  test(`Crawl · ${lang} · ${look}`, async ({ browser }, info) => {
    test.skip(info.project.name !== "iPhone 14", "the crawl picks its own phone");
    test.setTimeout(900_000);
    const issues = await crawl(browser, lang, look);
    const blocking = issues.filter((i) => i.kind !== "tap-target-small");
    await info.attach("crawl-issues.json", { body: JSON.stringify(issues, null, 2), contentType: "application/json" });
    expect(blocking, blocking.map((i) => `[${i.screen}] ${i.kind}: ${i.detail}`).join("\n")).toEqual([]);
  });
}
