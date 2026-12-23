"use client";

import { useState } from "react";
import { clipVerdict, firstBadIndex, seconds, summariseTimeline } from "@/lib/timeline";
import { ProofList, VERDICT } from "./ProofList";
import type { Frame } from "./types";

/**
 * The label checked along a clip: five stills with a verdict each, one sentence on
 * when the label drifts, and the proof of the still you point at or pick.
 */
export function Filmstrip({
  frame,
  pausedAt,
  onSeek,
  onRetry,
}: {
  frame: Frame;
  /** The checked instant the clip is paused on in the loupe, or -1: that still is the one pinned. */
  pausedAt: number;
  /** Pauses the clip in the loupe at this time (seconds). */
  onSeek: (t: number) => void;
  onRetry: (index: number) => void;
}) {
  const points = frame.timeline ?? [];
  const firstBad = firstBadIndex(points);
  const firstUnread = points.findIndex((p) => p.fidelity?.verdict === "unverified");
  const [hovered, setHovered] = useState<number | null>(null);
  const pinned = pausedAt >= 0 ? pausedAt : firstBad >= 0 ? firstBad : firstUnread >= 0 ? firstUnread : null;
  const shown = hovered ?? pinned;

  if (!frame.product?.visibleText.length)
    return <p className="text-[12.5px] text-ink-faint">No text on the product: nothing to check on the clip.</p>;
  if (frame.timelineState === "failed")
    return (
      <div className="rounded-lg border border-hair bg-print px-3 py-2.5 text-[12.5px] leading-snug text-ink-soft">
        <p className="font-medium text-ink">Clip not checked</p>
        <p className="mt-1">{frame.timelineError}</p>
      </div>
    );
  if (points.length === 0) return null;

  const verdict = clipVerdict(points);
  const v = verdict ? VERDICT[verdict] : null;
  const busy = frame.timelineState === "grabbing" || frame.timelineState === "checking";
  const summary = busy ? "" : summariseTimeline(points);
  const point = shown != null ? points[shown] : undefined;

  const seek = (i: number) => onSeek(points[i].t);

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-hair bg-print">
        <div className={`flex items-center justify-between rounded-t-[7px] px-3 py-2 ${v && !busy ? v.cls : "bg-ground text-ink-soft"}`}>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
            {v && !busy && <v.Icon className="size-4" aria-hidden />}
            {busy ? (frame.timelineState === "grabbing" ? "Grabbing frames…" : "Reading the label on each frame…") : (v?.label ?? "")}
          </span>
          <span className="tabular font-mono text-[12px]">{points.length} frames</span>
        </div>
        <ol className="grid grid-cols-5 gap-1.5 p-2" aria-label="Label check along the clip" onMouseLeave={() => setHovered(null)}>
          {points.map((p, i) => {
            const pv = p.fidelity ? VERDICT[p.fidelity.verdict] : null;
            return (
              <li key={p.t}>
                <button
                  type="button"
                  onClick={() => seek(i)}
                  onMouseEnter={() => setHovered(i)}
                  onFocus={() => setHovered(i)}
                  onBlur={() => setHovered(null)}
                  aria-pressed={pinned === i}
                  aria-label={`${seconds(p.t)}: ${p.checking ? "reading" : (pv?.label ?? "not checked")}. Show this moment.`}
                  className="group block w-full rounded-md p-0.5 text-left transition-colors hover:bg-ground aria-pressed:bg-accent-tint aria-pressed:ring-1 aria-pressed:ring-accent"
                >
                  <span className="relative block aspect-[4/5] overflow-hidden rounded-[4px] bg-ground">
                    {p.thumb && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumb} alt="" className="h-full w-full object-cover" />
                    )}
                    {p.checking && <span className="vt-scan absolute inset-0" aria-hidden />}
                    {pv && (
                      <span
                        className={`absolute right-0.5 bottom-0.5 inline-flex size-4 items-center justify-center rounded-full ring-1 ring-print ${pv.cls}`}
                        aria-hidden
                      >
                        <pv.Icon className="size-2.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </span>
                  <span className="tabular mt-1 block text-center font-mono text-[10.5px] whitespace-nowrap text-ink-faint">
                    {Number(p.t.toFixed(2))}s
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {summary && (
          <p className="border-t border-hair px-3 py-2 text-[12.5px] leading-snug text-ink" aria-live="polite">
            {summary}
          </p>
        )}
      </div>
      {point?.fidelity && (
        <div>
          <p className="mb-1.5 text-[12px] text-ink-faint">
            At <span className="tabular font-mono">{seconds(point.t)}</span>
            {hovered != null && hovered !== pinned && " · click to pause the clip here"}
          </p>
          <ProofList
            fidelity={point.fidelity}
            read={point.read}
            reader={point.reader}
            onRetry={point.url && point.fidelity.verdict === "unverified" ? () => onRetry(shown!) : undefined}
          />
        </div>
      )}
    </div>
  );
}
