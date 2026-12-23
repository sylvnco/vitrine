/**
 * `pnpm eval`: scores the label comparator on hand-labelled cases and prints a
 * confusion matrix. Runs in CI with the unit tests; if you change a threshold or
 * the matching, update the expected table here and in the README.
 */
import { describe, expect, it } from "vitest";
import { CLOSE, EXACT, checkFidelity } from "../../src/lib/fidelity";
import { CASES, type Truth } from "./cases";

const CLASSES: Truth[] = ["faithful", "check", "altered", "unverified"];

function run() {
  const matrix = Object.fromEntries(CLASSES.map((t) => [t, Object.fromEntries(CLASSES.map((p) => [p, 0]))])) as Record<
    Truth,
    Record<Truth, number>
  >;
  const misses: string[] = [];
  for (const c of CASES) {
    const v = checkFidelity(c.expected, c.read).verdict;
    if (!(CLASSES as string[]).includes(v)) throw new Error(`${c.name}: unexpected verdict ${v}`);
    matrix[c.truth][v as Truth]++;
    if (v !== c.truth) misses.push(`  ${c.name}: truth ${c.truth}, checker ${v}`);
  }
  return { matrix, misses };
}

const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : "—");

describe(`label checker on ${CASES.length} hand-labelled cases (exact ≥ ${EXACT}, close ≥ ${CLOSE})`, () => {
  const { matrix, misses } = run();
  const col = (p: Truth) => CLASSES.reduce((s, t) => s + matrix[t][p], 0);
  const row = (t: Truth) => CLASSES.reduce((s, p) => s + matrix[t][p], 0);
  const notAltered = CLASSES.filter((t) => t !== "altered");

  it("prints the confusion matrix", () => {
    const lines = [
      "",
      `truth \\ checker   ${CLASSES.join("  ")}`,
      ...CLASSES.map((t) => `${t.padEnd(17)} ${CLASSES.map((p) => String(matrix[t][p]).padStart(p.length)).join("  ")}`),
      "",
      `altered: precision ${pct(matrix.altered.altered, col("altered"))}, recall ${pct(matrix.altered.altered, row("altered"))}`,
      `defects passed as faithful: ${matrix.check.faithful + matrix.altered.faithful}`,
      `false alarms on faithful labels: ${row("faithful") - matrix.faithful.faithful}`,
      `"altered" said of a label that isn't: ${notAltered.reduce((s, t) => s + matrix[t].altered, 0)}`,
      ...(misses.length ? ["", "disagreements:", ...misses] : []),
      "",
    ];
    console.log(lines.join("\n"));
  });

  it("never passes a defective label as faithful", () => {
    expect(matrix.check.faithful + matrix.altered.faithful).toBe(0);
  });

  it("never calls an empty reading altered", () => {
    expect(matrix.unverified.altered).toBe(0);
  });

  it("matches the published results (update README if this changes)", () => {
    expect(matrix).toEqual({
      faithful: { faithful: 11, check: 0, altered: 0, unverified: 0 },
      check: { faithful: 0, check: 8, altered: 1, unverified: 0 },
      altered: { faithful: 0, check: 1, altered: 12, unverified: 0 },
      unverified: { faithful: 0, check: 0, altered: 0, unverified: 2 },
    });
  });
});
