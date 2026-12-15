import { describe, expect, it } from "vitest";
import { starterWeight } from "./records";
import { todayOrder } from "../components/TodayLayout";

describe("starterWeight", () => {
  const man = { weightKg: 80, sex: "male" as const };
  it("suggests a light, rounded first weight for barbell and dumbbell moves", () => {
    expect(starterWeight("Barbell Squat", man)).toBe(40); // 80 × 0.5
    expect(starterWeight("Deadlift", man)).toBe(47.5); // 80 × 0.6 = 48 → 47.5
    const curl = starterWeight("Dumbbell Bicep Curl", man)!;
    expect(curl % 2).toBe(0);
    expect(curl).toBeGreaterThan(0);
  });
  it("is lighter for women and heavier with experience", () => {
    expect(starterWeight("Barbell Squat", { ...man, sex: "female" })!).toBeLessThan(40);
    expect(starterWeight("Barbell Squat", { ...man, experience: "advanced" })!).toBeGreaterThan(starterWeight("Barbell Squat", { ...man, experience: "intermediate" })!);
  });
  it("never goes under an empty bar, and skips bodyweight or unknown moves", () => {
    expect(starterWeight("Barbell Squat", { weightKg: 40, sex: "female" })).toBe(20);
    expect(starterWeight("Squat", man)).toBeNull();
    expect(starterWeight("Not an exercise", man)).toBeNull();
    expect(starterWeight("Barbell Squat", { weightKg: 0, sex: "male" })).toBeNull();
  });
});

describe("todayOrder", () => {
  it("uses the default order with no layout", () => {
    expect(todayOrder(undefined)).toEqual(["log", "meals", "water", "workouts", "body", "checkin", "ideas", "limits"]);
  });
  it("keeps the saved order, hides turned-off cards but never the fixed ones", () => {
    const order = todayOrder({ order: ["workouts", "meals", "log", "water", "checkin", "ideas", "body", "limits"], hidden: ["ideas", "meals", "log"] });
    expect(order).toEqual(["workouts", "meals", "log", "water", "checkin", "body", "limits"]);
  });
  it("puts cards missing from an older saved order after the card they usually follow", () => {
    expect(todayOrder({ order: ["meals", "water", "log"], hidden: [] }, true)).toEqual(["meals", "water", "workouts", "body", "checkin", "ideas", "limits", "log"]);
  });
});
