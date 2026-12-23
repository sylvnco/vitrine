"use client";

import { useState } from "react";
import { Film } from "lucide-react";
import { FORMATS, MOTIONS, VIDEO_QUALITIES, estimateClip, estimateVideoCost } from "@/lib/catalog";
import { usd } from "@/lib/client";
import { firstDefect } from "@/lib/timeline";
import type { Frame } from "./types";

const TONE = {
  altered: { note: "bg-altered-tint text-altered", button: "border-altered text-altered hover:bg-altered-tint" },
  check: { note: "bg-check-tint text-check", button: "border-check text-check hover:bg-check-tint" },
  neutral: { note: "bg-ground text-ink-soft", button: "border-hair-strong text-ink hover:border-ink-soft" },
};

/** "Turn into a clip" for one photo, naming the defect first when its label didn't pass. */
export function AnimatePanel({
  frame,
  onAnimate,
}: {
  frame: Frame;
  onAnimate: (photo: Frame, motionId: string, quality: "draft" | "final") => void;
}) {
  const [open, setOpen] = useState(false);
  const [motion, setMotion] = useState(MOTIONS[0].id);
  const [quality, setQuality] = useState<"draft" | "final">("draft");
  const format = FORMATS.find((f) => f.id === frame.formatId)!;
  const verdict = frame.fidelity?.verdict;
  // Same rule as the download and video mode: only an exact label (or none) is filmed without a word.
  const warn =
    verdict === "altered" || verdict === "check"
      ? `On this photo, ${firstDefect(frame.fidelity!)}. A clip made from it will carry the same defect.`
      : verdict === "unverified"
        ? "This photo's label wasn't verified. Read it again first, or film it without a check."
        : !frame.fidelity && frame.product?.visibleText.length
          ? "This photo's label hasn't been checked yet."
          : null;
  const tone = verdict === "altered" ? "altered" : verdict === "check" ? "check" : "neutral";
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-hair-strong bg-print px-4 text-sm font-medium transition-colors hover:border-ink-soft"
      >
        <Film className="size-4" aria-hidden /> Turn into a clip
      </button>
    );
  return (
    <div className="vt-arrive space-y-3 rounded-lg border border-hair bg-print p-3">
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Camera move">
        {MOTIONS.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={motion === m.id}
            onClick={() => setMotion(m.id)}
            className="rounded-md border border-hair px-2 py-1.5 text-[12.5px] transition-colors hover:border-hair-strong aria-checked:border-accent aria-checked:bg-accent-tint"
          >
            {m.name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Clip quality">
        {VIDEO_QUALITIES.map((q) => (
          <button
            key={q.id}
            type="button"
            role="radio"
            aria-checked={quality === q.id}
            onClick={() => setQuality(q.id)}
            className="flex justify-between rounded-md border border-hair px-2 py-1.5 text-[12.5px] transition-colors hover:border-hair-strong aria-checked:border-accent aria-checked:bg-accent-tint"
          >
            {q.name}
            <span className="tabular font-mono text-ink-faint">~{usd(estimateVideoCost(q.id, format))}</span>
          </button>
        ))}
      </div>
      {warn && (
        <p role="note" className={`rounded-md px-2.5 py-2 text-[12.5px] leading-snug ${TONE[tone].note}`}>
          {warn}
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          onAnimate(frame, motion, quality);
        }}
        className={`flex h-10 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors ${
          warn ? `border bg-print ${TONE[tone].button}` : "bg-accent text-white hover:bg-accent-hover"
        }`}
      >
        <span>{warn ? "Film it anyway" : "Film it"}</span>
        <span className={`tabular font-mono text-[12px] ${warn ? "" : "opacity-85"}`} title="Clip and its 5 label checks">
          ~{usd(estimateClip(quality, format))}
        </span>
      </button>
    </div>
  );
}
