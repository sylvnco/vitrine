"use client";

import { useCallback, useSyncExternalStore, type RefObject } from "react";
import { Play } from "lucide-react";
import { VIDEO_SECONDS } from "@/lib/catalog";
import { pointAt, pointCaption, seconds, summariseTimeline, timelineSegments, type SegmentTone } from "@/lib/timeline";
import { VERDICT } from "./ProofList";
import type { ClipCheckPoint } from "./types";

export type VideoClock = { t: number; duration: number; paused: boolean };

const EVENTS = ["timeupdate", "play", "pause", "seeked", "loadedmetadata", "durationchange"] as const;
const IDLE = "0|NaN|1";

/**
 * The video's time, length and play state, read from the element and refreshed on its
 * own events. `key` changes when another video is mounted under the same ref.
 */
export function useVideoClock(ref: RefObject<HTMLVideoElement | null>, key: string): VideoClock {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const el = ref.current;
      if (!el || !key) return () => {};
      EVENTS.forEach((e) => el.addEventListener(e, onChange));
      return () => EVENTS.forEach((e) => el.removeEventListener(e, onChange));
    },
    [ref, key],
  );
  const snapshot = useSyncExternalStore(
    subscribe,
    () => {
      const el = ref.current;
      return el ? `${el.currentTime}|${el.duration}|${el.paused ? 1 : 0}` : IDLE;
    },
    () => IDLE,
  );
  const [t, duration, paused] = snapshot.split("|");
  return { t: Number(t), duration: Number(duration), paused: paused === "1" };
}

const SEGMENT: Record<SegmentTone, string> = {
  exact: "bg-exact",
  check: "bg-check",
  altered: "bg-altered",
  unknown: "bg-hair-strong",
  between: "vt-between",
};

const LEGEND: { tone: SegmentTone; label: string }[] = [
  { tone: "exact", label: "exact" },
  { tone: "between", label: "changed between checks" },
];

/**
 * The verdict laid on the clip itself: a bar the length of the clip, coloured between
 * its checked instants, with the playhead running along it. Clicking the bar pauses
 * the clip on the nearest checked instant. Keyboard and screen-reader users get the
 * same moments from the filmstrip's buttons; the bar is their visual summary.
 */
export function ClipTrack({
  points,
  clock,
  onSeek,
  onPlay,
}: {
  points: ClipCheckPoint[];
  clock: VideoClock;
  onSeek: (t: number) => void;
  onPlay: () => void;
}) {
  const duration = Number.isFinite(clock.duration) && clock.duration > 0 ? clock.duration : VIDEO_SECONDS;
  const segments = timelineSegments(points, duration);
  const at = clock.paused ? pointAt(points, clock.t) : -1;
  const pct = (t: number) => `${((100 * Math.min(Math.max(t, 0), duration)) / duration).toFixed(3)}%`;
  const tones = new Set(segments.map((s) => s.tone));
  const legend = [
    ...LEGEND.filter((l) => tones.has(l.tone)),
    ...(tones.has("check") ? [{ tone: "check" as const, label: "check" }] : []),
    ...(tones.has("altered") ? [{ tone: "altered" as const, label: "altered" }] : []),
  ];

  const seekNearest = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * duration;
    const i = points.reduce((best, p, j) => (Math.abs(p.t - t) < Math.abs(points[best].t - t) ? j : best), 0);
    onSeek(points[i].t);
  };

  return (
    <div className="w-full">
      <div
        role="img"
        aria-label={`Label along the clip: ${summariseTimeline(points) || "being checked"}`}
        onClick={seekNearest}
        className="relative h-5 cursor-pointer"
        data-testid="clip-track"
      >
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-ground">
          {segments.map((s) => (
            <span
              key={s.from}
              className={`absolute inset-y-0 ${SEGMENT[s.tone]}`}
              style={{ left: pct(s.from), width: `calc(${pct(s.to)} - ${pct(s.from)})` }}
            />
          ))}
        </div>
        {points.map((p, i) => {
          const v = p.fidelity ? VERDICT[p.fidelity.verdict] : null;
          return (
            <span
              key={p.t}
              className={`absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-print ${
                p.checking ? "bg-hair-strong" : (v?.dot ?? "bg-hair-strong")
              } ${at === i ? "outline-2 outline-offset-1 outline-ink" : ""}`}
              style={{ left: pct(p.t) }}
            />
          );
        })}
        <span
          className="vt-playhead pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-ink"
          style={{ left: pct(clock.t) }}
          aria-hidden
        />
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-ink-faint">
        {at >= 0 ? (
          <span className="inline-flex items-center gap-2">
            <span className="tabular font-mono text-ink">Paused at {seconds(points[at].t)}</span>
            <button
              type="button"
              onClick={onPlay}
              className="inline-flex h-6 items-center gap-1 rounded px-1.5 font-medium text-accent hover:bg-accent-tint"
            >
              <Play className="size-3" aria-hidden /> Play
            </button>
          </span>
        ) : (
          <span className="tabular font-mono">
            {Math.min(clock.t, duration).toFixed(1)} s / {duration.toFixed(1)} s
          </span>
        )}
        {legend.length > 0 && (
          <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1" aria-hidden>
            {legend.map((l) => (
              <span key={l.tone} className="inline-flex items-center gap-1">
                <span className={`inline-block h-1.5 w-3 rounded-full ${SEGMENT[l.tone]}`} />
                {l.label}
              </span>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

/** On the paused video, what the label is at that instant: “3.75 s · “Châtaignier” reads “Chataignier””. */
export function ClipCaption({ points, clock }: { points: ClipCheckPoint[]; clock: VideoClock }) {
  const i = clock.paused ? pointAt(points, clock.t) : -1;
  const p = i >= 0 ? points[i] : undefined;
  if (!p?.fidelity) return null;
  const v = VERDICT[p.fidelity.verdict];
  return (
    <p
      className="vt-arrive pointer-events-none absolute top-2 left-2 max-w-[calc(100%-1rem)] rounded-md bg-print/95 px-2.5 py-1.5 text-[12.5px] leading-snug text-ink shadow-print"
      aria-live="polite"
    >
      <span className={`mr-1.5 inline-flex size-4 items-center justify-center rounded-full align-[-3px] ${v.cls}`} aria-hidden>
        <v.Icon className="size-2.5" strokeWidth={2.5} />
      </span>
      {pointCaption(p)}
    </p>
  );
}
