/**
 * `pnpm eval`, part 2: the comparator on generated mutations (mutations.ts), by edit
 * type, then the same cases under a grid of thresholds, to see whether EXACT and CLOSE
 * sit on a plateau or on an edge. Runs in CI; if a number changes, update the README.
 */
import { describe, expect, it } from "vitest";
import { CLOSE, EXACT, checkFidelity, type Thresholds } from "../../src/lib/fidelity";
import type { Truth } from "./cases";
import { BASES, KINDS, TRUTH, mutants, type Mutant } from "./mutations";

const CASES = mutants();
const VERDICTS: Truth[] = ["faithful", "check", "altered", "unverified"];
const verdict = (m: Mutant, t?: Thresholds) => checkFidelity(m.expected, m.read, t).verdict as Truth;
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : "—");

function byKind() {
  return KINDS.map((kind) => {
    const cases = CASES.filter((m) => m.kind === kind);
    const counts = Object.fromEntries(VERDICTS.map((v) => [v, 0])) as Record<Truth, number>;
    for (const m of cases) counts[verdict(m)]++;
    return { kind, truth: TRUTH[kind], n: cases.length, counts };
  });
}

const scores = new Map<string, ReturnType<typeof computeScore>>();
const score = (t: Thresholds) => {
  const key = `${t.exact}|${t.close}`;
  if (!scores.has(key)) scores.set(key, computeScore(t));
  return scores.get(key)!;
};

/** Over all mutants: defects passed as faithful, intact labels flagged, and verdicts that match the truth. */
function computeScore(t: Thresholds) {
  let missed = 0;
  let falseAlarms = 0;
  let agree = 0;
  for (const m of CASES) {
    const v = verdict(m, t);
    if (m.truth !== "faithful" && v === "faithful") missed++;
    if (m.truth === "faithful" && v !== "faithful") falseAlarms++;
    if (v === m.truth) agree++;
  }
  return { missed, falseAlarms, agree };
}

const EXACTS = [0.9, 0.95, 0.97, 0.98, 0.99, 1];
const CLOSES = [0.6, 0.7, 0.75, 0.8, 0.85, 0.9];

describe(`label checker on ${CASES.length} generated mutations of ${Object.keys(BASES).length} labels`, { timeout: 60_000 }, () => {
  const rows = byKind();

  it("prints the detection table by edit type", () => {
    const head = `${"edit".padEnd(17)} ${"truth".padEnd(8)} ${"n".padStart(4)}  ${VERDICTS.map((v) => v.padStart(11)).join("")}   as truth`;
    const lines = rows.map(
      (r) =>
        `${r.kind.padEnd(17)} ${r.truth.padEnd(8)} ${String(r.n).padStart(4)}  ${VERDICTS.map((v) => String(r.counts[v]).padStart(11)).join("")}   ${pct(r.counts[r.truth], r.n).padStart(8)}`,
    );
    console.log(["", head, ...lines, ""].join("\n"));
  });

  it("prints the threshold sweep (defects passed as faithful / intact labels flagged)", () => {
    const head = `exact \\ close ${CLOSES.map((c) => String(c).padStart(9)).join("")}`;
    const lines = EXACTS.map(
      (e) =>
        `${String(e).padEnd(13)} ${CLOSES.map((c) => {
          const s = score({ exact: e, close: c });
          const cell = `${s.missed}/${s.falseAlarms}`;
          return (e === EXACT && c === CLOSE ? `[${cell}]` : cell).padStart(9);
        }).join("")}`,
    );
    const agreement = EXACTS.map(
      (e) => `${String(e).padEnd(13)} ${CLOSES.map((c) => pct(score({ exact: e, close: c }).agree, CASES.length).padStart(9)).join("")}`,
    );
    console.log(["", head, ...lines, "", "verdict = truth", head, ...agreement, ""].join("\n"));
  });

  it("never passes a generated defect as faithful, and never flags an intact label, at the app's thresholds", () => {
    expect(score({ exact: EXACT, close: CLOSE })).toMatchObject({ missed: 0, falseAlarms: 0 });
  });

  it("matches the published results (update README if this changes)", () => {
    // [faithful, check, altered, unverified] per edit type.
    expect(Object.fromEntries(rows.map((r) => [r.kind, VERDICTS.map((v) => r.counts[v])]))).toEqual({
      case: [14, 0, 0, 0],
      "merged lines": [21, 0, 0, 0],
      "split line": [45, 0, 0, 0],
      "line order": [14, 0, 0, 0],
      "unit glued": [8, 0, 0, 0],
      "decimal sign": [2, 0, 0, 0],
      hyphen: [2, 0, 0, 0],
      "stray mark": [21, 0, 0, 0],
      "trailing period": [28, 0, 0, 0],
      "accent dropped": [0, 13, 0, 0],
      "letter changed": [0, 250, 0, 0],
      "O read as 0": [0, 2, 17, 0],
      "l read as 1": [0, 2, 23, 0],
      "first letter cut": [0, 19, 9, 0],
      "word added": [0, 28, 0, 0],
      "digit changed": [0, 0, 26, 0],
      "word dropped": [0, 22, 49, 0],
      "line dropped": [0, 0, 28, 0],
    });
    expect(score({ exact: 0.97, close: CLOSE }).missed).toBe(43); // the old threshold, kept as a witness
  });
});
