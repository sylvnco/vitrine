import { describe, expect, it } from "vitest";
import { charDiff, rulesOf, type DiffPart } from "./diff";

/** Compact notation for assertions: Ch[â→a]taignier, [-x] missing, [+x] added. */
const show = (parts: DiffPart[]) =>
  parts
    .map((p) =>
      p.op === "same" ? p.text : p.op === "change" ? `[${p.from}→${p.to}]` : p.op === "missing" ? `[-${p.from}]` : `[+${p.to}]`,
    )
    .join("");

describe("charDiff", () => {
  it("pinpoints a dropped accent", () => {
    const d = charDiff("Châtaignier", "Chataignier");
    expect(show(d)).toBe("Ch[â→a]taignier");
    expect(rulesOf(d)).toEqual(["accent"]);
  });

  it("pinpoints a changed digit", () => {
    const d = charDiff("250 g", "350 g");
    expect(show(d)).toBe("[2→3]50 g");
    expect(rulesOf(d)).toEqual(["number"]);
  });

  it("shows letters missing at the edge of a cropped frame", () => {
    expect(show(charDiff("RUCHER DES COMBES", "UCHER DES COMBES"))).toBe("[-R]UCHER DES COMBES");
  });

  it("shows added letters, and a swapped one", () => {
    expect(show(charDiff("Olive Oil", "Olive Oill"))).toBe("Olive Oil[+l]");
    const d = charDiff("Maison Dupont", "Maison Dupond");
    expect(show(d)).toBe("Maison Dupon[t→d]");
    expect(rulesOf(d)).toEqual(["letter"]);
  });

  it("ignores what the checker ignores: case, hyphen vs space, apostrophes", () => {
    expect(charDiff("RUCHER des Combes", "Rucher DES combes")).toEqual([{ op: "same", text: "RUCHER des Combes" }]);
    expect(charDiff("Saint-Émilion", "Saint Émilion")).toEqual([{ op: "same", text: "Saint-Émilion" }]);
    expect(charDiff("L'Atelier", "L’Atelier")).toEqual([{ op: "same", text: "L'Atelier" }]);
  });

  it("lists every kind of edit once, in order", () => {
    expect(rulesOf(charDiff("Récolté 250 g", "Recolte 350 g"))).toEqual(["accent", "number"]);
  });

  it("handles an empty side", () => {
    expect(charDiff("", "BIO")).toEqual([{ op: "added", to: "BIO", rule: "letter" }]);
    expect(charDiff("250 g", "")).toEqual([{ op: "missing", from: "250 g", rule: "number" }]);
  });
});
