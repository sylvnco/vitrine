/**
 * Hand-written cases for the label comparator (src/lib/fidelity.ts).
 *
 * Each case is a label as read on the original photo, a reading of a generated
 * image, and the verdict a careful person would give:
 * - faithful: publishable as is (reader quirks like case or line breaks don't count)
 * - check: a small edit someone must look at (one letter, a dropped accent, added text)
 * - altered: wrong content (a number, a word, a missing line)
 * - unverified: the reading says nothing about the label (nothing legible)
 *
 * These test the comparison logic, not the vision model: the readings are typed,
 * not produced by a model. They include cases the checker is known to get wrong.
 */

export type Truth = "faithful" | "check" | "altered" | "unverified";
export type Case = { name: string; expected: string[]; read: string[]; truth: Truth };

const HONEY = ["RUCHER DES COMBES", "Miel de", "Châtaignier", "Récolté en Ardèche", "250 g"];
const HONEY_READ = ["RUCHER DES COMBES", "Miel de Châtaignier", "Récolté en Ardèche", "250 g"];
const OIL = ["Domaine Lafon", "Extra Virgin Olive Oil", "500 ml"];
const GIN = ["Distillerie Marchal", "Gin Vieilli en fût de Chenin", "70 cl", "43% vol"];

export const CASES: Case[] = [
  // Reader quirks that must not raise an alarm
  { name: "identical reading", expected: HONEY, read: HONEY, truth: "faithful" },
  { name: "lines merged by the reader", expected: HONEY, read: HONEY_READ, truth: "faithful" },
  { name: "lines split by the reader", expected: GIN, read: ["Distillerie", "Marchal", "Gin Vieilli en", "fût de Chenin", "70 cl", "43% vol"], truth: "faithful" },
  { name: "small caps read as lower case", expected: HONEY, read: HONEY_READ.map((l) => l.toLowerCase()), truth: "faithful" },
  { name: "lines in another order", expected: OIL, read: ["500 ml", "Extra Virgin Olive Oil", "Domaine Lafon"], truth: "faithful" },
  { name: "curly vs straight apostrophe", expected: ["L'Atelier du Thé"], read: ["L’Atelier du Thé"], truth: "faithful" },
  { name: "unit glued to the number", expected: OIL, read: ["Domaine Lafon", "Extra Virgin Olive Oil", "500ml"], truth: "faithful" },
  { name: "decimal comma read as a point", expected: ["Huile de noix", "0,5 L"], read: ["Huile de noix", "0.5 L"], truth: "faithful" },
  { name: "stray one-letter noise", expected: OIL, read: [...OIL, "|", "x"], truth: "faithful" },
  { name: "trademark sign dropped", expected: ["Savon d'Alep™", "200 g"], read: ["Savon d'Alep", "200 g"], truth: "faithful" },
  { name: "hyphen read as a space", expected: ["Saint-Émilion Grand Cru"], read: ["Saint Émilion Grand Cru"], truth: "faithful" },

  // Small edits: a person must look
  { name: "dropped circumflex", expected: HONEY, read: ["RUCHER DES COMBES", "Miel de Chataignier", "Récolté en Ardèche", "250 g"], truth: "check" },
  { name: "dropped acute accent", expected: HONEY, read: ["RUCHER DES COMBES", "Miel de Châtaignier", "Recolté en Ardèche", "250 g"], truth: "check" },
  { name: "one letter swapped in a long word", expected: OIL, read: ["Domaine Lafon", "Extra Virgin Olive Oll", "500 ml"], truth: "check" },
  { name: "brand name one letter off", expected: ["Maison Dupont & Fils", "Moutarde"], read: ["Maison Dupond & Fils", "Moutarde"], truth: "check" },
  { name: "word added: BIO", expected: HONEY, read: [...HONEY_READ, "BIO"], truth: "check" },
  { name: "line added: since 1998", expected: OIL, read: [...OIL, "Since 1998"], truth: "check" },
  { name: "lid text invented", expected: ["Confiture", "Abricot"], read: ["TWIST", "Confiture", "Abricot"], truth: "check" },
  // Framing, not the label: a close-up cuts the first letters at the edge. The checker can't
  // tell a crop from a dropped letter, so a person must look; it must not say "altered".
  {
    name: "label cut by the frame edge (first letters)",
    expected: HONEY,
    read: ["UCHER DES COMBES", "Miel de", "hâtaignier", "Récolté en Ardèche", "250 g"],
    truth: "check",
  },
  // A whole line out of frame: the label isn't wrong, it just isn't all there. A careful
  // person says "look at it"; the checker says altered (a known limit, see the README).
  {
    name: "label cut by the frame edge (weight out of frame)",
    expected: HONEY,
    read: ["RUCHER DES COMBES", "Miel de", "Châtaignier", "Récolté en Ardèche"],
    truth: "check",
  },

  // Nothing legible: no verdict, not a false "altered"
  { name: "nothing legible", expected: HONEY, read: [], truth: "unverified" },
  { name: "only blank lines read", expected: OIL, read: ["", " "], truth: "unverified" },

  // Wrong content: can't be posted
  { name: "weight 250 g → 350 g", expected: HONEY, read: ["RUCHER DES COMBES", "Miel de Châtaignier", "Récolté en Ardèche", "350 g"], truth: "altered" },
  { name: "weight 250 g → 25 g", expected: HONEY, read: ["RUCHER DES COMBES", "Miel de Châtaignier", "Récolté en Ardèche", "25 g"], truth: "altered" },
  { name: "alcohol 43% → 48%", expected: GIN, read: ["Distillerie Marchal", "Gin Vieilli en fût de Chenin", "70 cl", "48% vol"], truth: "altered" },
  { name: "volume 70 cl → 75 cl", expected: GIN, read: ["Distillerie Marchal", "Gin Vieilli en fût de Chenin", "75 cl", "43% vol"], truth: "altered" },
  { name: "batch number digits swapped", expected: ["Lot 2026-12"], read: ["Lot 2026-21"], truth: "altered" },
  { name: "N°3 → N°8", expected: ["Eau de parfum", "N°3"], read: ["Eau de parfum", "N°8"], truth: "altered" },
  { name: "a line missing", expected: HONEY, read: ["RUCHER DES COMBES", "Miel de Châtaignier", "250 g"], truth: "altered" },
  { name: "flavour word replaced", expected: HONEY, read: ["RUCHER DES COMBES", "Miel de Chocolat", "Récolté en Ardèche", "250 g"], truth: "altered" },
  { name: "short word dropped", expected: HONEY, read: ["RUCHER DES COMBES", "Miel Châtaignier", "Récolté en Ardèche", "250 g"], truth: "altered" },
  { name: "brand words scrambled", expected: ["Rucher des Combes"], read: ["Combes des Rucher"], truth: "altered" },
  { name: "line printed once, expected twice", expected: ["250 g", "Miel", "250 g"], read: ["Miel", "250 g"], truth: "altered" },
  { name: "three typos in one line", expected: GIN, read: ["Distillerie Marchal", "Gin Vielli en fut de Chemin", "70 cl", "43% vol"], truth: "altered" },
  { name: "another product's label", expected: OIL, read: ["Domaine Lafon", "Vinaigre de Cidre", "500 ml"], truth: "altered" },
];
