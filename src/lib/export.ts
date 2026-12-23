import type { Fidelity, Verdict } from "./fidelity";
import { clipVerdict, firstDefect, summariseTimeline, type TimelinePoint } from "./timeline";

/**
 * What downloading a frame should look like. The whole product says "don't post a
 * label that changed", so the download button has to say it too: a frame that
 * didn't pass downloads only after a confirmation that names the defect, and its
 * file name carries the verdict.
 */
export type ExportPlan = {
  filename: string;
  /** The verdict the file is exported under; null if the label was never checked. */
  verdict: Verdict | null;
  /** Shown before downloading; null means download straight away. */
  warning: string | null;
};

const CLEAN: (Verdict | null)[] = ["faithful", "no-text"];

export function exportPlan(frame: {
  no: number;
  kind: "photo" | "video";
  fidelity?: Fidelity;
  timeline?: TimelinePoint[];
}): ExportPlan {
  const video = frame.kind === "video";
  const verdict = video ? clipVerdict(frame.timeline ?? []) : (frame.fidelity?.verdict ?? null);
  const tag = CLEAN.includes(verdict) ? "" : `-${verdict ?? "unchecked"}`;
  const filename = `vitrine-${String(frame.no).padStart(2, "0")}${tag}.${video ? "mp4" : "jpg"}`;
  const what = video ? "this clip" : "this photo";

  let warning: string | null = null;
  if (verdict === null) warning = `The label on ${what} wasn't checked.`;
  else if (verdict === "unverified") warning = `The label on ${what} couldn't be read, so it isn't verified.`;
  else if (verdict === "check" || verdict === "altered") {
    warning = video ? summariseTimeline(frame.timeline ?? []) : `${firstDefect(frame.fidelity!)}.`;
  }
  return { filename, verdict, warning };
}
