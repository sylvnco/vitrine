"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Camera, Check, Plus, RotateCcw, X } from "lucide-react";
import { DEMO_RUN, EXAMPLE_FIDELITY, EXAMPLE_SOURCE } from "@/lib/example";
import type { Product } from "@/lib/prompts";
import type { Source } from "./types";

/* ---------- Mobile: the proof first, before the form ---------- */

export function ExampleStrip() {
  const exact = EXAMPLE_FIDELITY.lines.filter((l) => l.status === "exact").length;
  return (
    <a
      href="#h-example"
      className="flex items-center gap-3 rounded-xl bg-ground/70 p-2 pr-3 transition-colors hover:bg-ground lg:hidden"
      aria-label={`See the example: a phone photo of a honey jar becomes a shop counter photo, label exact on ${exact} of ${EXAMPLE_FIDELITY.lines.length} lines`}
    >
      <span className="flex shrink-0 items-center gap-1.5" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={EXAMPLE_SOURCE} alt="" className="h-[72px] w-[54px] rounded-[5px] object-cover shadow-print" />
        <ArrowRight className="size-3.5 text-ink-faint" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={DEMO_RUN.photo.url} alt="" className="h-[72px] w-[58px] rounded-[5px] object-cover shadow-print" />
      </span>
      <span className="min-w-0" aria-hidden>
        <span className="block text-[13.5px] leading-snug font-medium">Phone photo in, shop photo out, label checked.</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center gap-1 rounded bg-exact-tint px-1.5 py-0.5 text-[11px] font-medium text-exact">
            <Check className="size-3" />
            Label exact {exact}/{EXAMPLE_FIDELITY.lines.length}
          </span>
          <span className="text-[12px] text-accent underline underline-offset-2">See the example</span>
        </span>
      </span>
    </a>
  );
}

/* ---------- Drop zone ---------- */

export function DropZone({ onPhoto, onExample, demo }: { onPhoto: (f: Blob) => void; onExample: () => void; demo: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f) onPhoto(f);
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          pick(e.dataTransfer.files);
        }}
        data-over={over || undefined}
        className="relative flex flex-col items-center rounded-xl border-[1.5px] border-dashed border-hair-strong bg-ground/50 px-6 pt-7 pb-6 text-center transition-all duration-200 data-over:border-accent data-over:bg-accent-tint"
      >
        <PhoneSketch />
        <p className="mt-4 text-[15px] font-medium">Add a photo of your product</p>
        <p className="mt-1 max-w-[30ch] text-[13px] leading-snug text-ink-faint">
          A plain phone shot on a table is enough. Keep the label facing the camera.
        </p>
        <div className="mt-5 flex w-full flex-col gap-2 sm:flex-row">
          {demo && (
            <button
              type="button"
              onClick={onExample}
              className="h-10 rounded-lg bg-ink px-4 text-sm font-medium text-print transition-colors hover:bg-ink-soft sm:flex-1"
            >
              Use the honey jar
            </button>
          )}
          <button
            type="button"
            onClick={() => input.current?.click()}
            className={`h-10 rounded-lg px-4 text-sm font-medium transition-colors sm:flex-1 ${
              demo ? "border border-hair-strong bg-print hover:border-ink-soft" : "bg-ink text-print hover:bg-ink-soft"
            }`}
          >
            Choose a photo
          </button>
          <button
            type="button"
            onClick={() => camera.current?.click()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-hair-strong bg-print px-4 text-sm font-medium transition-colors hover:border-ink-soft sm:hidden"
          >
            <Camera className="size-4" aria-hidden /> Take one
          </button>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          aria-label="Choose a photo"
          className="sr-only"
          onChange={(e) => pick(e.target.files)}
          tabIndex={-1}
        />
        <input
          ref={camera}
          type="file"
          accept="image/*"
          capture="environment"
          aria-label="Take a photo"
          className="sr-only"
          onChange={(e) => pick(e.target.files)}
          tabIndex={-1}
        />
      </div>
      {demo ? (
        <p className="mt-3 text-[13px] leading-snug text-ink-faint">
          Demo mode replays one recorded run: it can read the honey jar, not your own photo.
        </p>
      ) : (
        <button
          type="button"
          onClick={onExample}
          className="mt-3 text-[13px] text-ink-soft underline decoration-hair-strong underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
        >
          No photo at hand? Use the honey jar from the example
        </button>
      )}
    </div>
  );
}

function PhoneSketch() {
  return (
    <svg viewBox="0 0 120 84" className="h-[72px] w-auto text-ink-soft" fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" aria-hidden>
      <path d="M6 76h108" opacity={0.4} />
      <rect x={50} y={40} width={20} height={36} rx={3} className="fill-accent" stroke="none" />
      <rect x={54} y={52} width={12} height={12} rx={0.5} fill="white" stroke="none" opacity={0.9} />
      <rect x={18} y={6} width={34} height={58} rx={5} transform="rotate(-12 35 35)" className="fill-print" />
      <circle cx={30} cy={13} r={1.6} transform="rotate(-12 35 35)" />
      <path d="M44 30l14 12" strokeDasharray="2 3" opacity={0.6} />
    </svg>
  );
}

/* ---------- Product card: photo, what was read, editable label ---------- */

/** The product name, editable, wrapping onto as many lines as it needs (never cut off). */
function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      value={value}
      rows={1}
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
      onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      aria-label="Product name"
      className="-mx-1 block w-[calc(100%+0.5rem)] resize-none overflow-hidden rounded px-1 text-[15px] leading-snug font-semibold tracking-[-0.01em] hover:bg-ground/60 focus:bg-ground/60"
    />
  );
}

export function ProductCard({
  source,
  onClear,
  onEdit,
  onExample,
}: {
  source: Source;
  onClear: () => void;
  onEdit: (p: Product) => void;
  onExample: () => void;
}) {
  const [adding, setAdding] = useState("");
  const busy = source.stage !== "ready" && source.stage !== "failed";
  const p = source.product;
  const status = {
    preparing: "Preparing the photo…",
    uploading: "Uploading…",
    reading: "Reading the label…",
    ready: null,
    failed: null,
  }[source.stage];

  return (
    <div className="rounded-xl border border-hair bg-print shadow-print">
      <div className="flex gap-4 p-3">
        <div className="relative aspect-[3/4] w-[104px] shrink-0 overflow-hidden rounded-lg bg-ground">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={source.preview} alt="Your product photo" className="h-full w-full object-cover" />
          {busy && <div className="vt-scan absolute inset-0" aria-hidden />}
        </div>
        <div className="min-w-0 flex-1 py-0.5">
          {p ? (
            <>
              <NameField value={p.name} onChange={(name) => onEdit({ ...p, name })} />
              <div className="mt-1.5 flex items-center gap-1.5">
                {p.colors.slice(0, 3).map((c) => (
                  <span key={c} className="size-3.5 rounded-full ring-1 ring-black/10" style={{ background: c }} title={c} />
                ))}
                <span className="ml-1 text-[12px] text-ink-faint capitalize">
                  {p.category}
                  {p.transparent ? " · glass" : ""}
                </span>
              </div>
              <p className="mt-2 line-clamp-3 text-[12px] leading-snug text-ink-faint">{p.description}</p>
            </>
          ) : source.stage === "failed" && source.errorCode === "demo_photo" ? (
            <div role="status">
              <p className="text-[14px] font-medium">Not read: demo mode</p>
              <p className="mt-1 text-[12.5px] leading-snug text-ink-soft">{source.error}</p>
              <button
                type="button"
                onClick={onExample}
                className="mt-2.5 h-8 rounded-md bg-ink px-3 text-[12.5px] font-medium text-print transition-colors hover:bg-ink-soft"
              >
                Use the honey jar
              </button>
            </div>
          ) : source.stage === "failed" ? (
            <p className="text-[13px] leading-snug text-altered">{source.error}</p>
          ) : (
            <div aria-live="polite">
              <p className="text-[14px] font-medium">{status}</p>
              <div className="mt-3 space-y-2" aria-hidden>
                <div className="h-2.5 w-4/5 rounded bg-ground" />
                <div className="h-2.5 w-3/5 rounded bg-ground" />
                <div className="h-2.5 w-2/3 rounded bg-ground" />
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClear}
          className="-mt-1 -mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-faint transition-colors hover:bg-ground hover:text-ink"
          aria-label={source.stage === "failed" ? "Try another photo" : "Use another photo"}
        >
          {source.stage === "failed" ? <RotateCcw className="size-4" /> : <X className="size-4" />}
        </button>
      </div>

      {p && (
        <div className="border-t border-hair px-3 pt-3 pb-3">
          <p className="text-[12.5px] font-medium text-ink-soft">
            Read on the label <span className="font-normal text-ink-faint">· checked on every photo and clip</span>
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {p.visibleText.map((line, i) => (
              <li
                key={`${line}-${i}`}
                className="vt-arrive group inline-flex items-center gap-1 rounded-md border border-hair bg-ground/50 py-1 pr-1 pl-2 text-[12.5px]"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                {line}
                <button
                  type="button"
                  onClick={() => onEdit({ ...p, visibleText: p.visibleText.filter((_, j) => j !== i) })}
                  className="inline-flex size-5 items-center justify-center rounded text-ink-faint hover:bg-ground-deep hover:text-ink"
                  aria-label={`Don't check "${line}"`}
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
            <li>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = adding.trim();
                  if (v) onEdit({ ...p, visibleText: [...p.visibleText, v] });
                  setAdding("");
                }}
                className="inline-flex items-center rounded-md border border-dashed border-hair-strong focus-within:border-accent"
              >
                <Plus className="ml-1.5 size-3.5 text-ink-faint" aria-hidden />
                <input
                  value={adding}
                  onChange={(e) => setAdding(e.target.value)}
                  placeholder="Add a line"
                  aria-label="Add a line of label text"
                  className="w-24 rounded-r-md bg-transparent px-1.5 py-1 text-[12.5px] placeholder:text-ink-faint focus-visible:outline-offset-0"
                />
              </form>
            </li>
          </ul>
          {p.visibleText.length === 0 && (
            <p className="mt-2 text-[12px] text-ink-faint">No text found on the product: frames won&apos;t get a label check.</p>
          )}
        </div>
      )}
    </div>
  );
}
