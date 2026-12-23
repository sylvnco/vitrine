import { describe, expect, it } from "vitest";
import { checkFidelity, compareFidelity, normalise, numbersIn, similarity, unverified } from "./fidelity";

const LABEL = ["RUCHER DES COMBES", "Miel de", "Châtaignier", "Récolté en Ardèche", "250 g"];
const CLEAN = ["Rucher des Combes", "Miel de Châtaignier", "Récolté en Ardèche", "250 g"];

describe("normalise", () => {
  it("ignores case, punctuation noise and extra spaces", () => {
    expect(normalise("  RUCHER  des—Combes ")).toBe("rucher des combes");
  });
  it("absorbs reader quirks: hyphen vs space, glued unit, decimal comma", () => {
    expect(normalise("Saint-Émilion")).toBe(normalise("Saint Émilion"));
    expect(normalise("500 ml")).toBe(normalise("500ml"));
    expect(normalise("0,5 L")).toBe(normalise("0.5 L"));
  });
  it("keeps accents", () => {
    expect(normalise("Châtaignier")).not.toBe(normalise("Chataignier"));
  });
});

describe("similarity", () => {
  it("is 1 for identical strings and drops with edits", () => {
    expect(similarity("miel", "miel")).toBe(1);
    expect(similarity("miel", "mial")).toBe(0.75);
  });
});

describe("numbersIn", () => {
  it("extracts numbers, decimal comma or point", () => {
    expect(numbersIn("250 g")).toEqual(["250"]);
    expect(numbersIn("1,5 L · 40% vol")).toEqual(["1.5", "40"]);
  });
});

describe("checkFidelity", () => {
  it("is faithful when every line is read back", () => {
    const f = checkFidelity(LABEL, CLEAN);
    expect(f.verdict).toBe("faithful");
    expect(f.score).toBe(1);
    expect(f.extra).toEqual([]);
  });

  it("asks for a check on a dropped accent", () => {
    const f = checkFidelity(LABEL, ["RUCHER DES COMBES", "Miel de Chataignier", "Récolté en Ardèche", "250 g"]);
    expect(f.verdict).toBe("check");
    expect(f.lines.find((l) => l.expected === "Châtaignier")).toMatchObject({ status: "close", found: "Chataignier" });
  });

  it("flags a missing line as altered", () => {
    const f = checkFidelity(LABEL, ["RUCHER DES COMBES", "Miel de Châtaignier", "250 g"]);
    expect(f.verdict).toBe("altered");
    expect(f.lines.find((l) => l.expected === "Récolté en Ardèche")?.status).toBe("missing");
  });

  it("flags misspelt words", () => {
    const f = checkFidelity(["Gin Vieilli en fût de Chenin"], ["Gin Vielli en fut de Chemin"]);
    expect(f.verdict).not.toBe("faithful");
  });

  it("never lets a wrong number pass as close: 350 g for 250 g is altered", () => {
    const f = checkFidelity(LABEL, ["RUCHER DES COMBES", "Miel de Châtaignier", "Récolté en Ardèche", "350 g"]);
    expect(f.verdict).toBe("altered");
    expect(f.lines.find((l) => l.expected === "250 g")).toMatchObject({ status: "wrong", found: "350 g" });
  });

  it("accepts a number the reader glued to its unit", () => {
    expect(checkFidelity(["250 g"], ["250g"]).lines[0].status).not.toBe("wrong");
  });

  it("reports text the model added, and does not call it faithful", () => {
    const f = checkFidelity(LABEL, [...CLEAN, "BIO"]);
    expect(f.verdict).toBe("check");
    expect(f.extra).toEqual(["BIO"]);
  });

  it("ignores one-letter noise in the reading", () => {
    expect(checkFidelity(LABEL, [...CLEAN, "|", "x"]).verdict).toBe("faithful");
  });

  it("can't satisfy one expected line twice with a single occurrence", () => {
    const f = checkFidelity(["250 g", "Miel", "250 g"], ["Miel", "250 g"]);
    expect(f.lines.map((l) => l.status)).toEqual(["exact", "exact", "missing"]);
    expect(f.verdict).toBe("altered");
  });

  it("matches a line split differently by the reader", () => {
    expect(checkFidelity(["Miel de Châtaignier"], ["Miel", "de", "Châtaignier"]).verdict).toBe("faithful");
  });

  it("gives no verdict on an empty reading: nothing legible is not proof the label changed", () => {
    const f = checkFidelity(LABEL, []);
    expect(f.verdict).toBe("unverified");
    expect(f.reason).toMatch(/no text could be read/);
    expect(checkFidelity(LABEL, ["  ", ""]).verdict).toBe("unverified");
  });

  it("still calls a partial reading with a line gone altered", () => {
    expect(checkFidelity(LABEL, ["Miel de Châtaignier"]).verdict).toBe("altered");
  });

  it("has nothing to check on a product without text", () => {
    expect(checkFidelity([], ["anything"]).verdict).toBe("no-text");
  });
});

describe("compareFidelity", () => {
  it("ranks faithful, then check, then unverified, then altered", () => {
    const faithful = checkFidelity(LABEL, CLEAN);
    const check = checkFidelity(LABEL, [...CLEAN, "BIO"]);
    const altered = checkFidelity(LABEL, ["250 g"]);
    const sorted = [altered, unverified(), check, faithful].sort(compareFidelity);
    expect(sorted.map((f) => f.verdict)).toEqual(["faithful", "check", "unverified", "altered"]);
  });
});
