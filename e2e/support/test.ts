import { test as base } from "@playwright/test";
import { pinNodeDate, pinPageDate } from "./pinnedDate";

export * from "@playwright/test";

pinNodeDate();

/**
 * Playwright's test, with every page on the pinned day (see pinnedDate.ts), including pages in
 * contexts a test opens itself with browser.newContext. Tests that install page.clock for a time
 * of their own use test.use({ pinDate: false }).
 */
export const test = base.extend<{ pinDate: boolean; pinContexts: void }>({
  pinDate: [true, { option: true }],
  pinContexts: [
    async ({ pinDate, browser }, use) => {
      pinNodeDate(pinDate);
      const on = pinDate && !process.env.E2E_REAL_DATE;
      const newContext = browser.newContext;
      if (on)
        browser.newContext = async function (this: typeof browser, ...a: Parameters<typeof newContext>) {
          const c = await newContext.apply(this, a);
          await c.addInitScript(pinPageDate, Date.now());
          return c;
        };
      await use();
      browser.newContext = newContext;
    },
    { auto: true },
  ],
  context: async ({ context, pinDate }, use) => {
    if (pinDate && !process.env.E2E_REAL_DATE) await context.addInitScript(pinPageDate, Date.now());
    await use(context);
  },
});
