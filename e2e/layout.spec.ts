import { devices, expect, test } from "./support/test";

// Regression: on a 320 px phone a long name plus the family avatar and streak chip pushed the
// greeting past the edge (only in the afternoon, and only with CI's wider fonts).
test("Today's title row never spills on a small phone, whatever the greeting or font", async ({ browser }, info) => {
  test.skip(info.project.name !== "iPhone 14", "checks several devices itself");
  for (const d of ["iPhone SE", "Galaxy S9+"]) {
    const ctx = await browser.newContext({ ...devices[d], baseURL: test.info().project.use.baseURL });
    const page = await ctx.newPage();
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.setItem("calories-detector:v1", JSON.stringify({ profile: { name: "Aisyah binti Abdullah", sex: "female", onboarded: true }, introDone: true, tourDone: true,
        log: [{ id: "l", date: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`, meal: "lunch", name: "x", grams: 1, nutrients: { kcal: 1, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, satFat: 0, sodium: 0 }, source: "db", createdAt: 1 }],
        personId: "me", people: [{ id: "mum", data: { profile: { name: "Mum", onboarded: true } } }] }));
      localStorage.setItem("calories-detector:account", JSON.stringify({ guest: true }));
    });
    await page.reload();
    await expect(page.locator(".streak-chip")).toBeVisible();
    // Wider than any real greeting, to stand in for wider fonts.
    await page.evaluate(() => {
      const h = document.querySelector(".title-row .large-title")!;
      h.firstChild!.textContent = "Selamat petang yang panjangnya";
    });
    const r = await page.evaluate(() => {
      const row = document.querySelector(".title-row") as HTMLElement;
      const chip = document.querySelector(".streak-chip")!.getBoundingClientRect();
      const av = document.querySelector('[aria-label="Switch person"]')!.getBoundingClientRect();
      return { spill: row.scrollWidth - row.clientWidth, chipRight: chip.right, avRight: av.right, vw: window.innerWidth };
    });
    expect(r.spill).toBeLessThanOrEqual(0);
    expect(r.chipRight).toBeLessThanOrEqual(r.vw);
    expect(r.avRight).toBeLessThanOrEqual(r.vw);
    await ctx.close();
  }
});

// Regression: Large and Extra large text zoom the interface, and sheets were sized in viewport
// units, which grow with the zoom: a long sheet's title and ✕ ended up above the screen.
test("Every sheet's title and close button stay on screen at every text size", async ({ page }) => {
  const { seedState } = await import("./support/audit");
  for (const textSize of ["normal", "large", "xlarge"]) {
    await page.goto("/");
    await page.evaluate((s) => localStorage.setItem("calories-detector:v1", s), JSON.stringify({ ...seedState(), textSize }));
    await page.reload();
    await expect(page.getByRole("navigation")).toBeVisible();
    const check = async (open: () => Promise<unknown>, name: string) => {
      await open();
      const sheet = page.getByRole("dialog").last();
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(600); // finished sliding up
      const r = await sheet.evaluate((el) => {
        const head = el.querySelector(".sheet-header")!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return { headTop: head.top, headBottom: head.bottom, top: box.top, bottom: box.bottom, vh: window.innerHeight };
      });
      expect(r.top, `${name} at ${textSize} text`).toBeGreaterThanOrEqual(0);
      expect(r.headTop, `${name} at ${textSize} text`).toBeGreaterThanOrEqual(0);
      expect(r.bottom, `${name} at ${textSize} text`).toBeLessThanOrEqual(r.vh + 1);
      await sheet.getByRole("button", { name: "Close", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    };
    await page.getByRole("navigation").getByRole("button", { name: /^Profile/ }).click();
    await check(() => page.locator(".page.current").getByTestId("open-settings").click(), "Settings");
    await page.getByRole("navigation").getByRole("button", { name: /^Train/ }).click();
    const add = page.getByRole("button", { name: "Add exercise" });
    await expect(add.or(page.locator("[data-tour=clock-in]")).first()).toBeVisible();
    if (!(await add.isVisible())) await page.locator("[data-tour=clock-in]").click();
    await check(async () => {
      await expect(async () => {
        if (!(await page.getByRole("dialog").count())) await add.click();
        await expect(page.getByRole("dialog", { name: "Exercises" })).toBeVisible({ timeout: 2000 });
      }).toPass();
    }, "Exercises");
  }
});
