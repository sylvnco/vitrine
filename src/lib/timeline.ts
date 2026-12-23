import type { Fidelity, Verdict } from "./fidelity";
import { CLIP_CHECK_FRAMES, VIDEO_SECONDS } from "./catalog";

/**
 * Label check over time, for clips. Video models are worst at keeping text stable:
 * a label can be perfect on frame one and drift by the last. So a clip is checked
 * at a few evenly spaced instants, and the result reads as a timeline.
 */

export type TimelinePoint = { t: number; fidelity?: Fidelity };

/** Evenly spaced instants from the first to the last frame: 0, 1.25, 2.5, 3.75, 5. */
export function checkTimes(): number[] {
  return Array.from({ length: CLIP_CHECK_FRAMES }, (_, i) => Number(((VIDEO_SECONDS * i) / (CLIP_CHECK_FRAMES - 1)).toFixed(2)));
}

export const seconds = (t: number) => `${Number(t.toFixed(2))} s`;

const SEVERITY: Record<Verdict, number> = { altered: 4, check: 3, unverified: 2, faithful: 1, "no-text": 0 };

/** The clip's verdict is its worst checked frame. Unreadable frames count only if nothing else was read. */
export function clipVerdict(points: TimelinePoint[]): Verdict | null {
  const verdicts = points.map((p) => p.fidelity?.verdict).filter((v): v is Verdict => Boolean(v));
  if (verdicts.length === 0) return null;
  const read = verdicts.filter((v) => v !== "unverified");
  if (read.length === 0) return "unverified";
  return read.reduce((worst, v) => (SEVERITY[v] > SEVERITY[worst] ? v : worst));
}

const isGood = (f?: Fidelity) => f?.verdict === "faithful" || f?.verdict === "no-text";
const isBad = (f?: Fidelity) => f?.verdict === "check" || f?.verdict === "altered";

/** What went wrong on one frame, in a few words: “Châtaignier” reads “Chataignier”. */
export function firstDefect(f: Fidelity): string {
  const line = f.lines.find((l) => l.status !== "exact");
  if (line) return line.found ? `“${line.expected}” reads “${line.found}”` : `“${line.expected}” is missing`;
  if (f.extra.length) return `“${f.extra.join(" ")}” appears`;
  return "the label changes";
}

/** The first instant whose label didn't pass (check or altered), or -1. Where the clip pauses once checked. */
export function firstBadIndex(points: TimelinePoint[]): number {
  return points.findIndex((p) => isBad(p.fidelity));
}

/** The checked instant the video is paused on (within 0.1 s), or -1. */
export function pointAt(points: TimelinePoint[], t: number): number {
  return points.findIndex((p) => Math.abs(p.t - t) < 0.1);
}

export type SegmentTone = "exact" | "check" | "altered" | "unknown" | "between";
export type Segment = { from: number; to: number; tone: SegmentTone };

const toneOf = (f?: Fidelity): SegmentTone =>
  isGood(f) ? "exact" : f?.verdict === "check" ? "check" : f?.verdict === "altered" ? "altered" : "unknown";

/**
 * The clip's duration split at its checked instants, for the bar under the player.
 * Between two instants with the same verdict, that verdict. Between two that differ,
 * "between": the label changed somewhere in there, and five checks can't say where,
 * so the bar doesn't pretend to. Next to an unread instant, "unknown".
 */
export function timelineSegments(points: TimelinePoint[], duration: number): Segment[] {
  const sorted = [...points].sort((a, b) => a.t - b.t);
  if (sorted.length === 0 || !(duration > 0)) return [];
  const out: Segment[] = [];
  const first = sorted[0];
  if (first.t > 0) out.push({ from: 0, to: Math.min(first.t, duration), tone: toneOf(first.fidelity) });
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = toneOf(sorted[i].fidelity);
    const b = toneOf(sorted[i + 1].fidelity);
    const tone = a === b ? a : a === "unknown" || b === "unknown" ? "unknown" : "between";
    out.push({ from: sorted[i].t, to: Math.min(sorted[i + 1].t, duration), tone });
  }
  const last = sorted[sorted.length - 1];
  if (last.t < duration) out.push({ from: last.t, to: duration, tone: toneOf(last.fidelity) });
  return out.filter((s) => s.to > s.from);
}

/** What the label is at one checked instant, for the caption on the paused video. */
export function pointCaption(p: TimelinePoint): string {
  const what = !p.fidelity
    ? "not read yet"
    : isBad(p.fidelity)
      ? firstDefect(p.fidelity)
      : p.fidelity.verdict === "unverified"
        ? "couldn't be read"
        : p.fidelity.verdict === "no-text"
          ? "no text to check"
          : "label exact";
  return `${seconds(p.t)} · ${what}`;
}

/** One sentence a person can act on, e.g. "Label exact until 2.5 s; at 3.75 s “Châtaignier” reads “Chataignier”." */
export function summariseTimeline(points: TimelinePoint[]): string {
  const checked = points.filter((p) => p.fidelity);
  if (checked.length === 0) return "";
  const unreadable = checked.filter((p) => p.fidelity!.verdict === "unverified").length;
  const tail = unreadable ? ` ${unreadable} frame${unreadable > 1 ? "s" : ""} couldn't be read.` : "";
  if (checked.every((p) => p.fidelity!.verdict === "no-text")) return "No text to check on this product.";

  const bad = checked.filter((p) => isBad(p.fidelity));
  if (bad.length === 0) {
    const good = checked.length - unreadable;
    return good === 0
      ? `No frame could be read.`
      : `Label exact on ${good === points.length ? `all ${good}` : `${good} of ${points.length}`} frames, ${seconds(points[0].t)} to ${seconds(points[points.length - 1].t)}.${tail}`;
  }

  const first = bad[0];
  const defect = firstDefect(first.fidelity!);
  const before = checked.filter((p) => p.t < first.t);
  const cleanBefore = before.length > 0 && before.every((p) => isGood(p.fidelity) || p.fidelity!.verdict === "unverified");
  const recovers = checked.some((p) => p.t > first.t && isGood(p.fidelity));

  let text: string;
  if (cleanBefore) {
    const lastGood = before.filter((p) => isGood(p.fidelity)).pop();
    text = lastGood
      ? `Label exact until ${seconds(lastGood.t)}; at ${seconds(first.t)} ${defect}.`
      : `At ${seconds(first.t)} ${defect}.`;
  } else {
    text = `From the first frame, ${defect}.`;
  }
  if (recovers) text += ` It comes back on ${bad.length === 1 ? "the next frames" : "some frames"}: ${bad.length} of ${points.length} frames affected.`;
  return text + tail;
}
