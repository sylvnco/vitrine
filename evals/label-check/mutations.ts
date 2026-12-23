/**
 * Metamorphic cases for the label comparator: start from a reading identical to the
 * label, apply one known edit, and the right verdict follows from the edit. Every
 * applicable position of every edit is generated on six base labels, so the eval
 * measures each rule by edit type instead of on a few hand-picked examples.
 *
 * Like cases.ts, this tests the comparison, not the vision model: the readings are
 * generated, not produced by a model. The base labels are made up for the eval.
 */
import type { Truth } from "./cases";

export const BASES: Record<string, string[]> = {
  honey: ["RUCHER DES COMBES", "Miel de", "Châtaignier", "Récolté en Ardèche", "250 g"],
  oil: ["Domaine Lafon", "Extra Virgin Olive Oil", "500 ml"],
  gin: ["Distillerie Marchal", "Gin Vieilli en fût de Chenin", "70 cl", "43% vol"],
  tea: ["L'Atelier du Thé", "Thé vert Sencha", "Origine Japon", "100 g"],
  soap: ["Savon d'Alep", "Huile de laurier 20 %", "Saint-Rémy", "200 g"],
  jam: ["Confiture Extra", "Abricot du Roussillon", "Cuit au chaudron", "0,37 kg"],
  // One long line (47 characters): where a ratio threshold tolerates the most.
  wine: ["Château Belle-Rive", "Côtes de Bordeaux Supérieur Appellation Contrôlée", "75 cl", "13,5% vol"],
};

export type MutationKind =
  // Reader quirks: the label is intact, the reading just differs in form.
  | "case"
  | "merged lines"
  | "split line"
  | "line order"
  | "unit glued"
  | "decimal sign"
  | "hyphen"
  | "stray mark"
  | "trailing period"
  // Small edits: a person must look.
  | "accent dropped"
  | "letter changed"
  | "O read as 0"
  | "l read as 1"
  | "first letter cut"
  | "word added"
  // Wrong content.
  | "digit changed"
  | "word dropped"
  | "line dropped";

export const TRUTH: Record<MutationKind, Truth> = {
  case: "faithful",
  "merged lines": "faithful",
  "split line": "faithful",
  "line order": "faithful",
  "unit glued": "faithful",
  "decimal sign": "faithful",
  hyphen: "faithful",
  "stray mark": "faithful",
  "trailing period": "faithful",
  "accent dropped": "check",
  "letter changed": "check",
  "O read as 0": "check",
  "l read as 1": "check",
  "first letter cut": "check",
  "word added": "check",
  "digit changed": "altered",
  "word dropped": "altered",
  "line dropped": "altered",
};

export type Mutant = { kind: MutationKind; base: string; expected: string[]; read: string[]; truth: Truth };

const ADDED = ["BIO", "Nouveau", "Since 1998", "Édition limitée"];
const ACCENTED = /[àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ]/g;
const isAccented = (c: string) => /[àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ]/.test(c);
const stripAccent = (c: string) => c.normalize("NFD").replace(/\p{M}/gu, "");
/** The next letter, same case, never the same letter and never an accented one. */
const otherLetter = (c: string) => {
  const lower = c.toLowerCase();
  const next = lower === "z" ? "a" : String.fromCharCode(lower.charCodeAt(0) + 1);
  return c === lower ? next : next.toUpperCase();
};

/** Each match of `re` in each line, replaced one at a time. */
function eachMatch(lines: string[], re: RegExp, replace: (m: string) => string): string[][] {
  const out: string[][] = [];
  lines.forEach((line, i) => {
    for (const m of line.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))) {
      const changed = line.slice(0, m.index) + replace(m[0]) + line.slice(m.index! + m[0].length);
      out.push(lines.map((l, j) => (j === i ? changed : l)));
    }
  });
  return out;
}

const GENERATORS: Record<MutationKind, (lines: string[]) => string[][]> = {
  case: (ls) => [ls.map((l) => l.toLowerCase()), ls.map((l) => l.toUpperCase())],
  "merged lines": (ls) => ls.slice(0, -1).map((_, i) => [...ls.slice(0, i), `${ls[i]} ${ls[i + 1]}`, ...ls.slice(i + 2)]),
  "split line": (ls) => eachMatch(ls, / /, () => "\n").map((r) => r.flatMap((l) => l.split("\n"))),
  "line order": (ls) => [[...ls].reverse(), [...ls.slice(1), ls[0]]],
  "unit glued": (ls) => eachMatch(ls, /\d (?=g|ml|cl|kg|%)/, (m) => m.trimEnd()),
  "decimal sign": (ls) => eachMatch(ls, /\d[.,]\d/, (m) => m.replace(/[.,]/, (s) => (s === "," ? "." : ","))),
  hyphen: (ls) => eachMatch(ls, /-/, () => " "),
  "stray mark": (ls) => [[...ls, "|"], [...ls, "x"], ["*", ...ls]],
  "trailing period": (ls) => ls.map((l, i) => ls.map((x, j) => (j === i ? `${l}.` : x))),
  "accent dropped": (ls) => eachMatch(ls, ACCENTED, stripAccent),
  // Letters of words of 4+ letters; accented letters are the accent rule's.
  "letter changed": (ls) =>
    ls.flatMap((line, i) =>
      [...line.matchAll(/\p{L}{4,}/gu)].flatMap((w) =>
        [...w[0]].flatMap((c, k) => {
          if (isAccented(c)) return [];
          const at = w.index! + k;
          const changed = line.slice(0, at) + otherLetter(c) + line.slice(at + 1);
          return [ls.map((l, j) => (j === i ? changed : l))];
        }),
      ),
    ),
  "O read as 0": (ls) => eachMatch(ls, /[oO]/, () => "0"),
  "l read as 1": (ls) => eachMatch(ls, /l/, () => "1"),
  "first letter cut": (ls) => ls.map((l, i) => ls.map((x, j) => (j === i ? l.slice(1) : x))),
  "word added": (ls) => ADDED.map((w) => [...ls, w]),
  "digit changed": (ls) => eachMatch(ls, /\d/, (d) => String((Number(d) + 1) % 10)),
  "word dropped": (ls) =>
    ls.flatMap((line, i) => {
      const words = line.split(" ");
      if (words.length < 2) return [];
      return words.map((_, k) => ls.map((l, j) => (j === i ? words.filter((__, m) => m !== k).join(" ") : l)));
    }),
  "line dropped": (ls) => ls.map((_, i) => ls.filter((__, j) => j !== i)),
};

export const KINDS = Object.keys(TRUTH) as MutationKind[];

/** Every mutant of every base label, in a stable order. */
export function mutants(): Mutant[] {
  return Object.entries(BASES).flatMap(([base, expected]) =>
    KINDS.flatMap((kind) =>
      GENERATORS[kind](expected)
        .filter((read) => read.join("\n") !== expected.join("\n"))
        .map((read) => ({ kind, base, expected, read, truth: TRUTH[kind] })),
    ),
  );
}
