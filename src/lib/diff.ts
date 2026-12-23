/**
 * Character diff between a label line and what was read on the image, so a verdict
 * can be checked at a glance: Ch[â→a]taignier, [2→3]50 g. Pure and tested.
 *
 * Characters are compared the way the checker compares lines: case doesn't count
 * (small caps), nor hyphen vs space or curly vs straight apostrophes. Accents and
 * digits do. "same" parts show the label's own text.
 */

export type EditRule = "accent" | "number" | "letter";

export type DiffPart =
  | { op: "same"; text: string }
  /** Printed `from` on the label, read `to` on the image. */
  | { op: "change"; from: string; to: string; rule: EditRule }
  /** On the label, not read on the image. */
  | { op: "missing"; from: string; rule: EditRule }
  /** Read on the image, not on the label. */
  | { op: "added"; to: string; rule: EditRule };

const fold = (c: string) => {
  const l = c.toLowerCase();
  if (l === "-" || /\s/.test(l)) return " ";
  if (l === "\u2019" || l === "\u2018") return "'";
  return l;
};
const bare = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function ruleOf(from: string, to: string): EditRule {
  if (/\d/.test(from + to)) return "number";
  if (from && to && bare(from) === bare(to)) return "accent";
  return "letter";
}

export function charDiff(expected: string, found: string): DiffPart[] {
  const a = [...expected.normalize("NFC")];
  const b = [...found.normalize("NFC")];
  const fa = a.map(fold);
  const fb = b.map(fold);
  // Edit distance table, then walk back to recover the edits.
  const d = Array.from({ length: a.length + 1 }, (_, i) => {
    const row = new Array<number>(b.length + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (fa[i - 1] === fb[j - 1] ? 0 : 1));

  type Step = { op: "same" | "sub" | "del" | "ins"; x: string; y: string };
  const steps: Step[] = [];
  let i = a.length;
  let j = b.length;
  // Walking back from the end, an insertion or deletion is taken as soon as it is optimal,
  // so among equivalent alignments the edit sits as far right as possible ("Oil[+l]").
  while (i > 0 || j > 0) {
    if (j > 0 && d[i][j] === d[i][j - 1] + 1) {
      steps.push({ op: "ins", x: "", y: b[--j] });
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      steps.push({ op: "del", x: a[--i], y: "" });
    } else if (fa[i - 1] === fb[j - 1]) {
      steps.push({ op: "same", x: a[--i], y: b[--j] });
    } else {
      steps.push({ op: "sub", x: a[--i], y: b[--j] });
    }
  }
  steps.reverse();

  // Group runs: consecutive equal characters, and consecutive edits into one change.
  const parts: DiffPart[] = [];
  let k = 0;
  while (k < steps.length) {
    if (steps[k].op === "same") {
      let text = "";
      while (k < steps.length && steps[k].op === "same") text += steps[k++].x;
      parts.push({ op: "same", text });
      continue;
    }
    let from = "";
    let to = "";
    while (k < steps.length && steps[k].op !== "same") {
      from += steps[k].x;
      to += steps[k].y;
      k++;
    }
    const rule = ruleOf(from, to);
    parts.push(!to ? { op: "missing", from, rule } : !from ? { op: "added", to, rule } : { op: "change", from, to, rule });
  }
  return parts;
}

/** The kinds of edit in a diff, once each, in the order they appear. */
export function rulesOf(parts: DiffPart[]): EditRule[] {
  const out: EditRule[] = [];
  for (const p of parts) if (p.op !== "same" && !out.includes(p.rule)) out.push(p.rule);
  return out;
}
