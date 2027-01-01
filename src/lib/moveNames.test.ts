import { describe, expect, it } from "vitest";
import { EXERCISES, EXERCISE_BY_NAME } from "../data/exercises";
import { moveFor, PATTERNS } from "./moveFigure";
import { exerciseIconKey } from "./exerciseIcon";

const move = (name: string) => {
  const e = EXERCISE_BY_NAME.get(name);
  if (!e) throw new Error(`no exercise ${name}`);
  return moveFor(exerciseIconKey(e), e.kind, e.name, e.equipment);
};

describe("each kind of exercise has its own animation", () => {
  it("moves that used to borrow another's now have their own", () => {
    const want: Record<string, string> = {
      "Skull crusher": "skullCrusher",
      "Dumbbell kickback": "kickback",
      "Upright row": "uprightRow",
      "Dumbbell pullover": "pullover",
      "Straight-arm pulldown": "straightArm",
      "Hanging leg raise": "hangingLegRaise",
      "Lying leg curl": "lyingLegCurl",
      "Nordic hamstring curl": "nordicCurl",
      Burpees: "burpee",
      "Box jump": "boxJump",
      "Jump squat": "jumpSquat",
      "Good morning": "goodMorning",
      "Single-leg Romanian deadlift": "singleLegRdl",
      "Step-up": "stepUp",
      "Wall sit": "wallSit",
      "Fire hydrant": "gluteKickback",
      "Pallof press": "pallof",
      "Foam rolling": "foamRoll",
      "Dumbbell side bend": "sideBend",
      "Standing Leg Curl": "standingLegCurl",
      "Ab wheel rollout": "abRollout",
      "Leg raise (lying)": "legRaise",
      "Incline dumbbell curl": "curl",
      "Behind-the-neck press": "ohp",
      "Reverse pec deck": "facePull",
      "Rope Climb": "climb",
    };
    for (const [name, m] of Object.entries(want)) expect(move(name), name).toBe(m);
  });

  it("the ones that were right stay right", () => {
    expect(move("Barbell curl")).toBe("curl");
    expect(move("Seated leg curl")).toBe("legMachine");
    expect(move("Leg extension")).toBe("legMachine");
    expect(move("Deadlift")).toBe("deadlift");
    expect(move("Walking lunge")).toBe("lunge");
    expect(move("Jumping jacks")).toBe("jump");
    expect(move("Dumbbell lateral raise")).toBe("lateralRaise");
  });

  it("every animation is used, and none stands in for most of a muscle group", () => {
    const by = new Map<string, number>();
    for (const e of EXERCISES) {
      const k = moveFor(exerciseIconKey(e), e.kind, e.name, e.equipment);
      by.set(k, (by.get(k) ?? 0) + 1);
    }
    for (const k of Object.keys(PATTERNS)) expect(by.get(k), k).toBeGreaterThan(0);
    expect(Math.max(...by.values())).toBeLessThan(EXERCISES.length * 0.1);
  });
});
