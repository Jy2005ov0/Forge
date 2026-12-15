import { describe, expect, it } from "vitest";
import { firstName } from "./names";

describe("firstName", () => {
  it("drops titles and the parent's name", () => {
    expect(firstName("Puan Rohana binti Ismail (Mum)")).toBe("Rohana");
    expect(firstName("Aisyah binti Abdullah")).toBe("Aisyah");
    expect(firstName("Tan Sri Ahmad Faisal bin Omar")).toBe("Ahmad Faisal");
    expect(firstName("Kavitha a/p Raman")).toBe("Kavitha");
  });
  it("keeps names with no title as written, Tan included", () => {
    expect(firstName("Mei Ling")).toBe("Mei Ling");
    expect(firstName("Tan Wei Ming")).toBe("Tan Wei Ming");
    expect(firstName("Dr. Lim Wei")).toBe("Lim Wei");
  });
  it("keeps a lone title and copes with empty names", () => {
    expect(firstName("Puan")).toBe("Puan");
    expect(firstName("  ")).toBe("");
    expect(firstName(undefined)).toBe("");
  });
});
