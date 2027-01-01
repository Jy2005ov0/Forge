import { describe, expect, it } from "vitest";
import { ALL_EXERCISES, EXERCISES, EXERCISE_BY_NAME, listedName } from "../data/exercises";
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
      "Standing neutral-grip dumbbell overhead press": "ohp",
      "Standing Barbell Press Behind Neck": "ohp",
      "Decline dumbbell crunch": "crunch",
      "Glute drive (plate-loaded)": "bridge",
      "Overhead squat": "squat",
      "Wall ball": "throwBall",
      "Walking, 3.2 km/h on level surface": "walk",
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

describe("no exercise is listed twice", () => {
  const shown = new Set(EXERCISES.map((e) => e.name));

  it("paused, slow-tempo and 1½-rep copies are not listed, but old workouts still find them", () => {
    expect(EXERCISES.some((e) => /, (paused|slow tempo|1½ reps)$/.test(e.name))).toBe(false);
    expect(shown.has("Barbell bench press")).toBe(true);
    expect(EXERCISE_BY_NAME.get("Glute bridge, paused")?.muscles?.length).toBeGreaterThan(0);
    expect(ALL_EXERCISES.length).toBeGreaterThan(EXERCISES.length);
  });

  it("the same exercise under two names is listed once", () => {
    expect(shown.has("Push-up")).toBe(true);
    expect(shown.has("Pushups")).toBe(false);
    expect(shown.has("Mountain climber")).toBe(true);
    expect(shown.has("Mountain Climbers")).toBe(false);
    expect(listedName("Pushups")).toBe("Push-up");
    expect(EXERCISE_BY_NAME.get("Pushups")).toBeTruthy();
    // Different moves that only share words stay.
    expect(shown.has("High-to-low cable fly") && shown.has("Low-to-high cable fly")).toBe(true);
  });

  it("every duplicate points at an exercise that is listed", () => {
    for (const e of ALL_EXERCISES) if (listedName(e.name) !== e.name) expect(shown.has(listedName(e.name)), e.name).toBe(true);
  });
});
