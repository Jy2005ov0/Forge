import { scale, sum } from "./nutrition";
import type { CustomMeal, Food, Nutrients } from "./types";

// A recipe cooked at home: the raw ingredients, how many portions it makes and, optionally, what
// the pot weighs once cooked (water boils off or rice soaks it up). Saved as a food of its own, so
// a portion (or any weight of it) logs in one tap.

export interface Recipe {
  name: string;
  items: CustomMeal["items"];
  portions: number;
  /** The cooked weight in grams; unset means the ingredients' total. */
  cookedG?: number;
}

export function recipeTotals(r: Recipe): { total: Nutrients; rawG: number; cookedG: number; portionG: number; perPortion: Nutrients } {
  const total = sum(r.items.map((i) => scale(i.per100, i.grams)));
  const rawG = r.items.reduce((a, i) => a + i.grams, 0);
  const cookedG = r.cookedG && r.cookedG > 0 ? r.cookedG : rawG;
  const portions = Math.max(1, r.portions);
  const f = 1 / portions;
  const perPortion = Object.fromEntries(Object.entries(total).map(([k, v]) => [k, v * f])) as unknown as Nutrients;
  return { total, rawG, cookedG, portionG: cookedG / portions, perPortion };
}

/** The recipe as a food: nutrition per 100 g of the cooked dish, served by the portion. */
export function recipeFood(r: Recipe, id: string): Food {
  const { total, cookedG, portionG } = recipeTotals(r);
  const per100 = Object.fromEntries(Object.entries(total).map(([k, v]) => [k, cookedG ? (v * 100) / cookedG : 0])) as unknown as Nutrients;
  return {
    id,
    name: r.name,
    category: "My Recipes",
    per100,
    servings: [
      { label: "1 portion", grams: Math.round(portionG) },
      { label: "100 g", grams: 100 },
    ],
    source: "custom",
    aliases: r.items.map((i) => i.name).join(", "),
  };
}
