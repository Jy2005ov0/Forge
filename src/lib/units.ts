// Lifting weights in kilograms or pounds. Everything is stored in kg; this turns it into the
// person's unit for showing and typing, and rounds suggestions to plates you can actually load.

export type LiftUnit = "kg" | "lb";
export const KG_PER_LB = 0.45359237;

let unit: LiftUnit = "kg";
/** Set by the store whenever the setting (or the person using the app) changes. */
export function setLiftUnitNow(u: LiftUnit | undefined) {
  unit = u === "lb" ? "lb" : "kg";
}
export const liftUnit = () => unit;

const tidy = (n: number) => Math.round(n * 10) / 10;

/** A stored weight (kg) as a number in the person's unit, for showing or editing. */
export const wNum = (kg: number, u: LiftUnit = unit) => tidy(u === "lb" ? kg / KG_PER_LB : kg);
/** A number typed in the person's unit, back to kg for storing. */
export const fromUnit = (v: number, u: LiftUnit = unit) => (u === "lb" ? v * KG_PER_LB : v);
/** "42.5 kg" or "95 lb". */
export const fmtW = (kg: number, u: LiftUnit = unit) => `${wNum(kg, u).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${u}`;

/** Round to a weight plates make: steps of 2.5 kg, or 5 lb (2.5 lb for 1.25 kg steps, 10 lb for 5 kg). */
export function roundLoad(kg: number, stepKg = 2.5, u: LiftUnit = unit) {
  if (u === "kg") return Math.round(kg / stepKg) * stepKg;
  const stepLb = stepKg >= 5 ? 10 : stepKg >= 2 ? 5 : 2.5;
  return Math.round(kg / KG_PER_LB / stepLb) * stepLb * KG_PER_LB;
}
