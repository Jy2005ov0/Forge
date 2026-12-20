import { describe, expect, it } from "vitest";
import { blockFactor, blockKg, blockRir, blockRirText, clampLoad, feedbackLoad } from "./block";
import { buildPlan } from "./fitness";

describe("block weights and reps in reserve", () => {
  it("reps in reserve go from 3 down to 0, then the deload is easy", () => {
    expect([1, 2, 3, 4].map((w) => blockRir(w, 4))).toEqual([3, 2, 0, 4]);
    expect([1, 2, 3, 4, 5].map((w) => blockRir(w, 5))).toEqual([3, 2, 1, 0, 4]);
    expect([1, 2, 3, 4, 5, 6].map((w) => blockRir(w, 6))).toEqual([3, 2, 2, 1, 0, 4]);
    expect(blockRirText(4, 4)).toBe("3–4");
    expect(blockRirText(1, 5)).toBe("3");
  });

  it("the deload is 10% lighter and weights stay on plates", () => {
    expect(blockKg(100, blockFactor(4, 4))).toBe(90);
    expect(blockKg(62.5, blockFactor(1, 4))).toBe(62.5);
    expect(blockKg(60, blockFactor(2, 4, 2))).toBe(62.5);
    expect(blockKg(60, blockFactor(2, 4, -4))).toBe(55);
    expect(blockKg(0, 0.9)).toBe(0);
  });

  it("feedback moves the weight, within limits", () => {
    expect(feedbackLoad("low", "none", "fine")).toBe(1);
    expect(feedbackLoad("good", "some", "fine")).toBe(0);
    expect(feedbackLoad("great", "very", "fine")).toBe(-1);
    expect(feedbackLoad("low", "none", "achy")).toBe(-1);
    expect(feedbackLoad("good", "none", "painful")).toBe(-2);
    expect(clampLoad(9)).toBe(2);
    expect(clampLoad(-9)).toBe(-4);
  });

  it("a plan in a block shows the week's reps in reserve and weight", () => {
    const p = { goal: "gain" as const, experience: "intermediate" as const, trainingDays: 4 };
    const plain = buildPlan(p, "auto");
    expect(plain.days[0].kgFactor).toBe(1);
    const tpl = plain.days[0].template;
    const wk3 = buildPlan(p, "auto", { block: { week: 3, weeks: 4, adjust: {}, load: { [tpl]: -2 } } });
    expect(wk3.days[0].exercises.every((e) => e.rir === "0")).toBe(true);
    expect(wk3.days[0].kgFactor).toBeCloseTo(0.95);
    const deload = buildPlan(p, "auto", { block: { week: 4, weeks: 4, adjust: {} } });
    expect(deload.days[0].exercises[0].rir).toBe("3–4");
    expect(deload.days[0].kgFactor).toBeCloseTo(0.9);
  });
});
