/**
 * Every test run is on the same day: a Wednesday at 10:30 am, Malaysian time. Without it, what
 * Today and Plan show depends on the weekday and hour the suite happens to run (a training day
 * or a rest day, breakfast or dinner), and a test can pass on Monday and fail on Thursday.
 *
 * Only the wall clock is moved: time still runs, and timers and animation frames are the real
 * ones (Playwright's page.clock stalls animations after a reload). Tests that install page.clock
 * for a time of their own turn this off with test.use({ pinDate: false }): the two don't mix.
 */
export const PINNED = new Date("2026-10-14T10:30:00+08:00").getTime();

const RealDate = Date;

/**
 * Moves this process's Date to the pinned day (time keeps running from there), or back to the
 * real one with on = false. Playwright's page.clock reads this process's clock, so tests that
 * install it run with the real one.
 */
export function pinNodeDate(on = true) {
  if (process.env.E2E_REAL_DATE) return;
  (globalThis as { Date: DateConstructor }).Date = on ? shiftedDate(PINNED - RealDate.now()) : RealDate;
}

/** A Date that reads `off` ms ahead of the real one (with or without new, and for instanceof). */
function shiftedDate(off: number): DateConstructor {
  const Real = RealDate;
  function Shifted(this: unknown, ...a: unknown[]) {
    if (!new.target) return new Real(Real.now() + off).toString();
    return a.length ? new Real(...(a as [string])) : new Real(Real.now() + off);
  }
  Shifted.prototype = Real.prototype;
  Object.assign(Shifted, { now: () => Real.now() + off, parse: Real.parse, UTC: Real.UTC });
  return Shifted as unknown as DateConstructor;
}

/** The same for a page: its wall clock starts at `at` (the test's own now), and keeps it across reloads. */
export function pinPageDate(at: number) {
  const g = globalThis as { __pinned?: boolean };
  if (g.__pinned) return; // added twice (the context's own script and the test's)
  g.__pinned = true;
  const Real = Date;
  let off = 0;
  try {
    off = Number(sessionStorage.getItem("__pinOff")) || 0;
  } catch {
    // about:blank has no storage
  }
  if (!off) {
    off = at - Real.now();
    try {
      sessionStorage.setItem("__pinOff", String(off));
    } catch {
      // about:blank
    }
  }
  const shift = () => off;
  // Inlined (not shiftedDate): this function is sent to the page on its own.
  function Shifted(this: unknown, ...a: unknown[]) {
    if (!new.target) return new Real(Real.now() + shift()).toString();
    return a.length ? new Real(...(a as [string])) : new Real(Real.now() + shift());
  }
  Shifted.prototype = Real.prototype;
  Object.assign(Shifted, { now: () => Real.now() + shift(), parse: Real.parse, UTC: Real.UTC });
  (globalThis as { Date: DateConstructor }).Date = Shifted as unknown as DateConstructor;
}
