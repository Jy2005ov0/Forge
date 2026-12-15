import { describe, expect, it } from "vitest";
import { firstName } from "./names";

describe("firstName", () => {
  it("skips titles", () => {
    expect(firstName("Puan Rohana binti Ismail (Mum)")).toBe("Rohana");
    expect(firstName("Dr. Lim Wei")).toBe("Lim");
    expect(firstName("Aisyah binti Abdullah")).toBe("Aisyah");
  });
  it("keeps a lone title and copes with empty names", () => {
    expect(firstName("Puan")).toBe("Puan");
    expect(firstName("  ")).toBe("");
    expect(firstName(undefined)).toBe("");
  });
});
