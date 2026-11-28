import { expect, test } from "@playwright/test";
import { seedState } from "./support/audit";
const seed = (extra: object = {}) => ({ ...(seedState() as any), ...extra });
async function open(page: any, s: object, scheme: "dark" | "light" = "dark") {
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript((j: string) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("calories-detector:v1", j); sessionStorage.setItem("seeded", "1"); } }, JSON.stringify(s));
  await page.goto("/");
}
test("DESIGN programs", async ({ page }, info) => {
  test.skip(info.project.name !== "iPhone 14");
  await open(page, seed());
  await page.getByRole("navigation").getByRole("button", { name: "Plan", exact: true }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "designs/p3-plan.png" });
  await page.getByTestId("program-card").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "designs/p3-library.png" });
  await page.getByRole("dialog").last().getByRole("button", { name: /5\/3\/1 Boring But Big/ }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "designs/p3-531.png" });
  await page.getByRole("dialog").last().getByRole("button", { name: /^Close$/ }).click();
  await page.waitForTimeout(500);
  await page.getByRole("dialog").last().getByRole("button", { name: /StrongLifts/ }).click();
  await page.waitForTimeout(500);
  await page.getByTestId("start-program").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "designs/p3-sl-start.png" });
  await page.getByTestId("start-program").click();
  await page.waitForTimeout(700);
  await page.getByRole("navigation").getByRole("button", { name: "Train", exact: true }).click();
  await page.getByTestId("program-today").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 120));
  await page.waitForTimeout(500);
  await page.screenshot({ path: "designs/p3-train-program.png" });
});
test("DESIGN block", async ({ page }, info) => {
  test.skip(info.project.name !== "iPhone 14");
  const d = new Date(Date.now() - 15 * 86400000);
  const start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  await open(page, seed({ block: { start, weeks: 5, adjust: {} } }), "light");
  await page.getByRole("navigation").getByRole("button", { name: "Plan", exact: true }).click();
  await page.getByTestId("block-card").click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: "designs/p3-block.png" });
});
