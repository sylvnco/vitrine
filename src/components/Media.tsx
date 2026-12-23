"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Star } from "lucide-react";
import type { Frame } from "./types";

/** A photo or clip, or its developing / failed state. */
export function Media({
  frame,
  controls,
  videoRef,
}: {
  frame: Frame;
  controls?: boolean;
  videoRef?: React.Ref<HTMLVideoElement>;
}) {
  const cls = "h-full w-full object-cover";
  if (frame.status === "developing") return <Developing frame={frame} />;
  if (frame.status === "failed" || !frame.url)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-[12.5px] text-altered">
        <AlertTriangle className="size-5" aria-hidden />
        <span className="line-clamp-4">{frame.error ?? "This frame failed."}</span>
      </div>
    );
  if (frame.kind === "video")
    return (
      <video
        ref={videoRef}
        src={frame.url}
        poster={frame.still}
        className={`vt-develop ${cls}`}
        autoPlay
        loop
        muted
        playsInline
        controls={controls}
      />
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={frame.url} alt={`${frame.scene}, frame ${frame.no}`} className={`vt-develop ${cls}`} />;
}

function Developing({ frame }: { frame: Frame }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.round((now - frame.startedAt) / 1000));
  const typical = frame.kind === "video" ? 90 : 30;
  const behind = frame.still ?? frame.ghost;
  const progress = Math.min(0.95, s / typical);
  return (
    <div className="vt-grain relative flex h-full w-full flex-col items-center justify-center gap-1 p-3 text-center" role="status">
      {behind && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={behind} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20 blur-[2px] grayscale" />
      )}
      <span className="relative flex max-w-full flex-col items-center gap-0.5 rounded-md bg-print/90 px-3 py-2 shadow-print">
        <span className="text-[12.5px] font-medium text-ink">
          {frame.position != null ? "Waiting in the queue…" : frame.kind === "video" ? "Filming…" : "Developing…"}
        </span>
        <span className="hidden truncate text-[12px] text-ink-soft sm:block">{frame.scene}</span>
        <span className="tabular font-mono text-[11px] text-ink-faint">
          {s}s · usually ~{typical}s
        </span>
      </span>
      <span className="absolute inset-x-0 bottom-0 h-0.5 bg-ink/10" aria-hidden>
        <span className="block h-full bg-accent transition-[width] duration-1000 ease-linear" style={{ width: `${progress * 100}%` }} />
      </span>
    </div>
  );
}

export function KeptBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-[11px] font-medium text-white"
      title="Best label check of its batch"
    >
      <Star className="size-3" aria-hidden /> Kept
    </span>
  );
}
