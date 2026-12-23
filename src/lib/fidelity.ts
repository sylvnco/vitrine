/**
 * Label fidelity: compare the text read on the original photo with the text read
 * on a generated image. Pure functions, no model calls, fully unit-tested.
 *
 * Matching is case-insensitive (a label set in small caps reads either way) but
 * accent-sensitive: "Chataignier" for "Châtaignier" is a real defect on a label.
 * Numbers are stricter still: "350 g" for "250 g" is never "close", it is wrong.
 */

export type LineStatus = "exact" | "close" | "wrong" | "missing";

export type LineCheck = {
  expected: string;
  /** Closest text found on the generated image, or null. */
  found: string | null;
  /** 0..1, 1 = identical after normalisation. */
  similarity: number;
  /**
   * exact: read back identically · close: a small edit (dropped accent, one letter) ·
   * wrong: the line is there but a number differs · missing: nothing close enough.
   */
  status: LineStatus;
};

export type Verdict = "faithful" | "check" | "altered" | "no-text" | "unverified";

export type Fidelity = {
  lines: LineCheck[];
  /** Words read on the image that match no expected line: text the model added. */
  extra: string[];
  /** Mean similarity, 0..1. */
  score: number;
  verdict: Verdict;
  /** Unverified only: why there is no verdict, in a few words a person can read. */
  reason?: string;
};

/** Why a reading that came back empty is not a verdict. */
const NOTHING_LEGIBLE = "no text could be read on this frame (blur, glare, motion or framing)";

/**
 * "Exact" means identical once normalised: no edit is tolerated. It used to be 0.97,
 * which let one changed letter through on any line over 33 characters; the mutation
 * eval (evals/label-check/mutations.ts) found it on a 47-character line.
 */
export const EXACT = 1;
export const CLOSE = 0.75;
/** Unmatched readings shorter than this (stray letters, "&") are treated as noise. */
const EXTRA_MIN_LENGTH = 2;

/**
 * Removes what readers vary on and labels don't: case, punctuation noise, hyphens
 * vs spaces ("Saint-Émilion"), a unit glued to its number ("500ml"), a decimal
 * comma vs point. Keeps accents, letters and digits exactly.
 */
export function normalise(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/[^\p{L}\p{N}'%&+.,/]+/gu, " ")
    // A point or comma is kept only inside a number ("0.5"); elsewhere it's punctuation ("Ardèche.").
    .replace(/[.,](?!\d)|(?<!\d)[.,]/g, " ")
    .replace(/(\d)\s+(?=[\p{L}%])/gu, "$1")
    .trim()
    .replace(/\s+/g, " ");
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}

/** The numbers in a string, in order: "250 g" → ["250"], "1,5 L" → ["1.5"]. */
export function numbersIn(s: string): string[] {
  return (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", "."));
}

const sameNumbers = (a: string, b: string) => numbersIn(a).join("|") === numbersIn(b).join("|");

type Word = { raw: string; norm: string };

type Candidate = { start: number; size: number; text: string; sim: number; numbersMatch: boolean };

/**
 * Every window of consecutive unused words whose length is close to the expected
 * line's. Models split or merge lines differently ("Miel de" + "Châtaignier" vs one
 * line), so windows run across the reader's line breaks.
 */
function candidates(expected: string, words: Word[], used: boolean[]): Candidate[] {
  const target = normalise(expected);
  const n = target.split(" ").length;
  const out: Candidate[] = [];
  for (let size = Math.max(1, n - 1); size <= n + 1; size++) {
    for (let i = 0; i + size <= words.length; i++) {
      if (used.slice(i, i + size).some(Boolean)) continue;
      const slice = words.slice(i, i + size);
      const norm = normalise(slice.map((w) => w.raw).join(" "));
      out.push({
        start: i,
        size,
        text: slice.map((w) => w.raw).join(" "),
        sim: similarity(target, norm),
        numbersMatch: sameNumbers(target, norm),
      });
    }
  }
  return out;
}

/** Ranks a candidate: a window whose numbers match always beats one whose don't. */
const rank = (c: Candidate) => (c.numbersMatch ? 1 : 0) + c.sim;

function toWords(found: string[]): Word[] {
  return found
    .join(" ")
    .split(/\s+/)
    .map((raw) => ({ raw, norm: normalise(raw) }))
    .filter((w) => w.norm.length > 0);
}

export type Thresholds = { exact: number; close: number };
const DEFAULT_THRESHOLDS: Thresholds = { exact: EXACT, close: CLOSE };

function statusOf(c: Candidate | undefined, t: Thresholds): LineStatus {
  if (!c || c.sim < t.close) return "missing";
  if (!c.numbersMatch) return "wrong";
  return c.sim >= t.exact ? "exact" : "close";
}

/**
 * Assigns each expected line to its own words on the image, best matches first,
 * so one word read once can't satisfy two lines. Whatever is left over is `extra`.
 * `thresholds` exists for the eval's sweep (`pnpm eval`); the app uses the defaults.
 */
export function checkFidelity(expected: string[], found: string[], thresholds: Thresholds = DEFAULT_THRESHOLDS): Fidelity {
  const wanted = expected.map((e) => e.trim()).filter((e) => normalise(e).length > 0);
  if (wanted.length === 0) return { lines: [], extra: [], score: 1, verdict: "no-text" };

  const words = toWords(found);
  // Nothing read at all is a failed reading (blurred frame, glare, a still caught mid-motion),
  // not proof that every line vanished: no verdict rather than a false "altered".
  if (words.length === 0) return unverified(NOTHING_LEGIBLE);
  const used = words.map(() => false);
  const result: (LineCheck | undefined)[] = wanted.map(() => undefined);

  // Greedy global assignment: at each step, settle the line with the strongest match.
  for (let step = 0; step < wanted.length; step++) {
    let pick: { line: number; c?: Candidate } | null = null;
    for (let li = 0; li < wanted.length; li++) {
      if (result[li]) continue;
      const best = candidates(wanted[li], words, used).sort((a, b) => rank(b) - rank(a))[0];
      if (!pick || (best && (!pick.c || rank(best) > rank(pick.c)))) pick = { line: li, c: best };
    }
    if (!pick) break;
    const status = statusOf(pick.c, thresholds);
    const c = pick.c;
    if (c && status !== "missing") for (let k = c.start; k < c.start + c.size; k++) used[k] = true;
    result[pick.line] = {
      expected: wanted[pick.line],
      found: status === "missing" || !c ? null : c.text,
      similarity: c ? c.sim : 0,
      status,
    };
  }

  const lines = result as LineCheck[];
  const extra = words
    .filter((w, i) => !used[i] && (w.norm.replace(/[^\p{L}\p{N}]/gu, "").length >= EXTRA_MIN_LENGTH || /\d/.test(w.norm)))
    .map((w) => w.raw);

  const score = lines.reduce((sum, l) => sum + (l.status === "wrong" ? 0 : l.similarity), 0) / lines.length;
  const verdict = lines.some((l) => l.status === "missing" || l.status === "wrong")
    ? "altered"
    : lines.some((l) => l.status === "close") || extra.length > 0
      ? "check"
      : "faithful";
  return { lines, extra, score, verdict };
}

/** The reading itself failed (model off-format, network, nothing legible): no verdict, never "altered". */
export function unverified(reason?: string): Fidelity {
  return { lines: [], extra: [], score: 0, verdict: "unverified", ...(reason ? { reason } : {}) };
}

const VERDICT_RANK: Record<Verdict, number> = { faithful: 4, "no-text": 3, check: 2, unverified: 1, altered: 0 };

/**
 * Orders frames for "which one do we keep?": verdict first, then score. A frame not
 * yet verified ranks below one that passed and above one known to be altered.
 */
export function compareFidelity(a: Fidelity | undefined, b: Fidelity | undefined): number {
  const ra = a ? VERDICT_RANK[a.verdict] : VERDICT_RANK.unverified;
  const rb = b ? VERDICT_RANK[b.verdict] : VERDICT_RANK.unverified;
  if (ra !== rb) return rb - ra;
  return (b?.score ?? 0) - (a?.score ?? 0);
}

/**
 * Two readings of the same frame. A reader isn't deterministic, so reading a defect
 * again until it "passes" would be shopping for a verdict: the worse reading stands.
 * Only a reading with no verdict (unverified) is replaced by a new one.
 */
export function mergeReadings<T extends { fidelity: Fidelity }>(prev: T | undefined, next: T): T {
  if (!prev || prev.fidelity.verdict === "unverified") return next;
  if (next.fidelity.verdict === "unverified") return prev;
  return compareFidelity(prev.fidelity, next.fidelity) >= 0 ? prev : next;
}
