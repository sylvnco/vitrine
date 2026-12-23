import { describe, expect, it } from "vitest";
import { normalise } from "./fidelity";
import { CATEGORIES, READ_TEXT_PROMPT, categoryOf, type Product } from "./prompts";
import { EXAMPLE_PRODUCT } from "./example";

const OIL: Product = {
  name: "Domaine Lafon Extra Virgin Olive Oil",
  category: "food",
  description: "Tall dark green glass bottle with a cream label.",
  visibleText: ["Domaine Lafon", "Extra Virgin Olive Oil", "500 ml"],
  colors: [],
  transparent: false,
};
const GIN: Product = {
  name: "Marchal Barrel-Aged Gin",
  category: "drink",
  description: "Squat clear bottle with a copper stopper.",
  visibleText: ["Distillerie Marchal", "Gin Vieilli en fût de Chenin", "70 cl", "43% vol"],
  colors: [],
  transparent: true,
};

/** Words of 3+ characters, normalised the way the checker compares them. */
const words = (s: string) => new Set(normalise(s).split(" ").filter((w) => w.length >= 3));

describe("READ_TEXT_PROMPT is blind", () => {
  for (const product of [EXAMPLE_PRODUCT, OIL, GIN]) {
    it(`leaks no word of the label or the name of “${product.name}”`, () => {
      const prompt = words(READ_TEXT_PROMPT(categoryOf(product.category)));
      const label = [...product.visibleText, product.name].flatMap((l) => [...words(l)]);
      expect(label.filter((w) => prompt.has(w))).toEqual([]);
    });
  }

  it("only ever names a category from the fixed list", () => {
    expect(categoryOf("honey jar")).toBe("other");
    for (const c of CATEGORIES) expect(categoryOf(c)).toBe(c);
  });
});
