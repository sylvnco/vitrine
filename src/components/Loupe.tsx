"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { CHECK_COST_ESTIMATE } from "@/lib/catalog";
import { download, usd } from "@/lib/client";
import { exportPlan } from "@/lib/export";
import { firstBadIndex, pointAt } from "@/lib/timeline";
import { AnimatePanel } from "./AnimatePanel";
import { ClipCaption, ClipTrack, useVideoClock } from "./ClipTrack";
import { Filmstrip } from "./Filmstrip";
import { KeptBadge, Media } from "./Media";
import { Proof } from "./ProofList";
import { no, type Frame, type Source } from "./types";

export type LoupeActions = {
  onSelect: (id: string) => void;
  onAnimate: (photo: Frame, motionId: string, quality: "draft" | "final") => void;
  onRetryCheck: (frame: Frame) => void;
  onRetryPoint: (frame: Frame, index: number) => void;
};

/** The selected frame, large, with its proof, cost and actions. */
export function Loupe({
  frame,
  parent,
  source,
  onSelect,
  onAnimate,
  onRetryCheck,
  onRetryPoint,
}: { frame: Frame; parent?: Frame; source: Source | null } & LoupeActions) {
  const [view, setView] = useState<"frame" | "compare">("frame");
  const video = useRef<HTMLVideoElement>(null);
  const canCompare = frame.kind === "photo" && frame.status === "done" && Boolean(source?.preview);
  const comparing = canCompare && view === "compare";
  const [w, h] = frame.ratio;
  const box = { aspectRatio: `${w} / ${h}` };
  const isClip = frame.kind === "video" && frame.status === "done" && Boolean(frame.url);
  const points = frame.timeline ?? [];
  const clock = useVideoClock(video, isClip ? `${frame.id}:${frame.url}` : "");
  const seekTo = useCallback((t: number) => {
    const el = video.current;
    if (!el) return;
    el.pause();
    // The very last instant often has no decodable frame; stay just inside the clip.
    el.currentTime = Math.min(t, Math.max(0, (el.duration || t) - 0.05));
  }, []);

  // Once the clip is checked, show the first instant where the label fails: the image
  // then says what the proof says, instead of looping past it.
  const firstBad = firstBadIndex(points);
  const firstBadT = firstBad >= 0 ? points[firstBad].t : null;
  const shownDefect = useRef(false);
  useEffect(() => {
    if (frame.timelineState !== "done" || firstBadT == null || shownDefect.current) return;
    shownDefect.current = true;
    seekTo(firstBadT);
  }, [frame.timelineState, firstBadT, seekTo]);

  return (
    <article className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col items-center gap-3 rounded-xl bg-ground-deep/60 p-3 sm:p-5">
        {comparing ? (
          <div className="grid w-full grid-cols-2 gap-3" style={{ maxWidth: `min(100%, calc(140dvh * ${w / h}))` }}>
            {[
              { label: "Your photo", src: source!.preview },
              { label: `${no(frame.no)} · ${frame.scene}`, src: frame.url! },
            ].map((p) => (
              <figure key={p.label} className="min-w-0">
                <div className="overflow-hidden rounded-md bg-ground shadow-print" style={{ ...box, maxHeight: "70dvh" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.src} alt={p.label} className="h-full w-full object-contain" />
                </div>
                <figcaption className="mt-1.5 truncate text-[12px] text-ink-soft">{p.label}</figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <div className="flex w-full flex-col items-center gap-2" style={{ maxWidth: `min(100%, calc(70dvh * ${w / h}))` }}>
            <div className="relative w-full overflow-hidden rounded-md bg-ground shadow-lift" style={box}>
              <Media frame={frame} controls videoRef={video} />
              {isClip && <ClipCaption points={points} clock={clock} />}
            </div>
            {isClip && points.length > 0 && (
              <ClipTrack points={points} clock={clock} onSeek={seekTo} onPlay={() => void video.current?.play()} />
            )}
          </div>
        )}
        {canCompare && (
          <div role="radiogroup" aria-label="View" className="inline-flex gap-1 rounded-lg bg-ground p-1">
            {(
              [
                ["frame", "This frame"],
                ["compare", "Side by side with your photo"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={view === id}
                onClick={() => setView(id)}
                className="h-8 rounded-md px-3 text-[12.5px] font-medium text-ink-soft transition-colors hover:text-ink aria-checked:bg-print aria-checked:text-ink aria-checked:shadow-print"
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-6">
        <header>
          <p className="tabular flex items-center gap-2 font-mono text-xs text-ink-faint">
            {no(frame.no)} · {frame.kind === "video" ? "Clip" : "Photo"} · {frame.formatId}
            {frame.kept && <KeptBadge />}
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em]">{frame.scene}</h2>
          {frame.kind === "video" && frame.motion && (
            <p className="mt-0.5 text-sm text-ink-soft">
              {frame.motion} · {frame.quality}
              {parent && (
                <>
                  {" · "}
                  <button
                    type="button"
                    onClick={() => onSelect(parent.id)}
                    className="rounded-sm underline decoration-hair-strong underline-offset-4 hover:text-accent hover:decoration-accent"
                  >
                    from photo {no(parent.no)}
                  </button>
                </>
              )}
            </p>
          )}
        </header>

        {frame.note && (
          <p className="rounded-lg border border-dashed border-hair-strong px-3 py-2 text-[12.5px] leading-snug text-ink-soft">
            {frame.note}
          </p>
        )}

        {frame.kind === "photo" && <Proof frame={frame} onRetry={() => onRetryCheck(frame)} />}
        {frame.kind === "video" && frame.status === "done" && (
          <Filmstrip
            frame={frame}
            pausedAt={clock.paused ? pointAt(points, clock.t) : -1}
            onSeek={seekTo}
            onRetry={(i) => onRetryPoint(frame, i)}
          />
        )}

        <CostLines frame={frame} />

        {frame.status === "done" && frame.url && (
          <div className="flex flex-col gap-2">
            <DownloadButton frame={frame} />
            {frame.kind === "photo" && frame.product && <AnimatePanel frame={frame} onAnimate={onAnimate} />}
          </div>
        )}

        {frame.prompt && (
          <details className="group rounded-lg border border-hair bg-print">
            <summary className="cursor-pointer list-none rounded-lg px-3 py-2.5 text-[13px] text-ink-soft select-none hover:text-ink">
              <span className="inline-block transition-transform group-open:rotate-90">›</span> Prompt sent to the model
            </summary>
            <p className="border-t border-hair px-3 py-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink-soft">
              {frame.prompt}
            </p>
          </details>
        )}
      </div>
    </article>
  );
}

/**
 * Download, weighted by the verdict: a frame that passed downloads in one click; any
 * other asks first, naming the defect, and its file name says what it is.
 */
function DownloadButton({ frame }: { frame: Frame }) {
  const [confirming, setConfirming] = useState(false);
  /** Focus lands on Cancel, not on the override: Enter twice mustn't download a defect. */
  const cancelRef = useRef<HTMLButtonElement>(null);
  const plan = exportPlan(frame);
  const busy = frame.checking || frame.timelineState === "grabbing" || frame.timelineState === "checking";
  const what = frame.kind === "video" ? "clip" : "photo";
  const save = () => {
    setConfirming(false);
    void download(frame.url!, plan.filename);
  };
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  if (!plan.warning)
    return (
      <button
        type="button"
        onClick={save}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-ink px-4 text-sm font-medium text-print transition-colors hover:bg-ink-soft"
      >
        <Download className="size-4" aria-hidden /> Download {what}
      </button>
    );

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setConfirming((c) => !c)}
        aria-expanded={confirming}
        disabled={busy}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-hair-strong bg-print px-4 text-sm font-medium text-ink transition-colors hover:border-ink-soft disabled:cursor-wait disabled:text-ink-faint"
      >
        <Download className="size-4" aria-hidden /> {busy ? "Reading the label first…" : `Download ${what}…`}
      </button>
      {confirming && (
        <div role="group" aria-labelledby={`dl-${frame.id}`} className="vt-arrive rounded-lg border border-hair bg-print p-3">
          <p id={`dl-${frame.id}`} className="text-[12.5px] leading-snug text-ink">
            {plan.warning} Download it anyway?
          </p>
          <p className="tabular mt-1 font-mono text-[11.5px] text-ink-faint">{plan.filename}</p>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={save}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ink px-3 text-[12.5px] font-medium text-print hover:bg-ink-soft"
            >
              <Download className="size-3.5" aria-hidden /> Download anyway
            </button>
            <button
              ref={cancelRef}
              type="button"
              onClick={() => setConfirming(false)}
              className="h-8 rounded-md px-3 text-[12.5px] font-medium text-ink-soft hover:bg-ground hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CostLines({ frame }: { frame: Frame }) {
  const real = frame.cost != null;
  return (
    <dl className="space-y-1 text-[13px]">
      <div className="flex justify-between">
        <dt className="text-ink-soft">{frame.kind === "video" ? "Clip" : "Photo"}</dt>
        <dd className="tabular font-mono">
          {real ? usd(frame.cost, 3) : `~${usd(frame.estimate, 3)}`}
          {!real && frame.status === "done" && <span className="text-ink-faint"> est.</span>}
        </dd>
      </div>
      {frame.checkCost != null && (
        <div className="flex justify-between">
          <dt className="text-ink-soft">{(frame.reads ?? 1) > 1 ? `Label checks · ${frame.reads} readings` : "Label check"}</dt>
          <dd className="tabular font-mono">{usd(frame.checkCost, 3)}</dd>
        </div>
      )}
      {frame.kind === "video" && (frame.timeline?.length ?? 0) > 0 && (
        <div className="flex justify-between">
          <dt className="text-ink-soft">Label checks · {frame.timeline!.length} frames</dt>
          <dd className="tabular font-mono">
            ~{usd(frame.timeline!.length * CHECK_COST_ESTIMATE, 3)}
            <span className="text-ink-faint"> est.</span>
          </dd>
        </div>
      )}
    </dl>
  );
}
