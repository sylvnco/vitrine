import { compareFidelity, type Fidelity, type Verdict } from "./fidelity";

/**
 * What to do once a batch's labels are read. Pure, so the rules that decide whether
 * the visitor's money gets spent on a clip are tested, not buried in a component.
 *
 * - film: the best photo's label is exact (or it has no text); in video mode, film it.
 * - reread: no photo passed and some couldn't be read; read those once more (cheap) first.
 * - ask: the best photo has a small defect ("check"), or nothing could be read even on
 *   a second try. Film only if the visitor confirms, with the defect named.
 * - offer-more: every photo is altered (or none came back); offer to develop more,
 *   on a click, with its price. Never spent automatically.
 *
 * One policy everywhere: a dropped accent is a defect for the download button, so it
 * is one here too. Only "faithful" and "no-text" are filmed without asking or Kept.
 */
type PlanAction = "film" | "reread" | "ask" | "offer-more";

export type Checked<T> = { item: T; fidelity?: Fidelity };

export type Plan<T> = {
  action: PlanAction;
  /** The photo to film (film, ask) or the best of a bad batch (offer-more). */
  best: T | null;
  /** Its reading, to name the defect when asking. */
  bestFidelity?: Fidelity;
  /** Earns the Kept badge: best of a batch of several, and its label passed. */
  kept: T | null;
  /** Photos to read again (reread). */
  reread: T[];
  /** ask only: the best photo has a defect to accept, or nothing could be read. */
  why?: "defect" | "unread";
};

const PASSES: readonly Verdict[] = ["faithful", "no-text"];

const verdictOf = <T>(c: Checked<T>): Verdict => c.fidelity?.verdict ?? "unverified";

export function planAfterChecks<T>(checked: Checked<T>[], opts: { rereadDone: boolean }): Plan<T> {
  const sorted = [...checked].sort((a, b) => compareFidelity(a.fidelity, b.fidelity));
  const top = sorted[0];
  if (!top) return { action: "offer-more", best: null, kept: null, reread: [] };
  const verdict = verdictOf(top);
  const base = { best: top.item, bestFidelity: top.fidelity, kept: null, reread: [] };

  if (PASSES.includes(verdict)) {
    return { ...base, action: "film", kept: checked.length > 1 ? top.item : null };
  }
  const unread = sorted.filter((c) => verdictOf(c) === "unverified").map((c) => c.item);
  if (unread.length > 0 && !opts.rereadDone) return { ...base, action: "reread", reread: unread };
  if (verdict === "check") return { ...base, action: "ask", why: "defect" };
  if (verdict === "unverified") return { ...base, action: "ask", why: "unread" };
  return { ...base, action: "offer-more" };
}
