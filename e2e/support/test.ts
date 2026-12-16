import { test as base } from "@playwright/test";
import { pinNodeDate, pinPageDate } from "./pinnedDate";

export * from "@playwright/test";

pinNodeDate();

/**
 * Playwright's test, with every page on the pinned day (see pinnedDate.ts). Tests that install
 * page.clock for a time of their own use test.use({ pinDate: false }).
 */
export const test = base.extend<{ pinDate: boolean }>({
  pinDate: [true, { option: true }],
  context: async ({ context, pinDate }, use) => {
    if (pinDate && !process.env.E2E_REAL_DATE) await context.addInitScript(pinPageDate, Date.now());
    await use(context);
  },
});
