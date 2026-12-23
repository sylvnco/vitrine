"use client";

import { ImageIcon, Video } from "lucide-react";
import { FORMATS, MOTIONS, SCENES, VIDEO_QUALITIES, developLabel, estimateVideoCost } from "@/lib/catalog";
import { usd } from "@/lib/client";
import type { Product } from "@/lib/prompts";
import { MotionDiagram, SetDiagram } from "./diagrams";
import { DropZone, ExampleStrip, ProductCard } from "./ProductInput";
import type { Mode, Notice, Source } from "./types";

export type Settings = {
  mode: Mode;
  sceneId: string;
  customScene: string;
  formatId: string;
  count: number;
  motionId: string;
  quality: "draft" | "final";
};

type Props = {
  source: Source | null;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onPhoto: (file: Blob) => void;
  onExample: () => void;
  onClear: () => void;
  onEditProduct: (p: Product) => void;
  onDevelop: () => void;
  /** What the click in progress is doing ("Filming #01…"): the button is locked until it's paid for. */
  busyStep: string | null;
  estimate: number;
  notice: Notice | null;
  onOpenKey: () => void;
  demo: boolean;
};

export function SetPanel(props: Props) {
  const { source, settings, onSettings, estimate, notice, busyStep } = props;
  const busy = busyStep != null;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onSettings({ ...settings, [k]: v });
  const ready = source?.stage === "ready" && Boolean(source.product);
  const customEmpty = settings.sceneId === "custom" && !settings.customScene.trim();
  const n = settings.count;

  const action = busyStep ?? developLabel(settings);

  return (
    <div className="border-hair bg-print lg:border-r">
    <aside className="flex flex-col lg:sticky lg:top-14 lg:h-[calc(100dvh-3.5rem)]">
      <div className="flex-1 space-y-8 px-5 pt-5 pb-8 sm:px-6 lg:overflow-y-auto lg:pt-6">
        {!source && <ExampleStrip />}
        <section aria-labelledby="h-product">
          <h2 id="h-product" className="mb-3 text-[15px] font-semibold tracking-[-0.01em]">
            Your product
          </h2>
          {source ? (
            <ProductCard source={source} onClear={props.onClear} onEdit={props.onEditProduct} onExample={props.onExample} />
          ) : (
            <DropZone onPhoto={props.onPhoto} onExample={props.onExample} demo={props.demo} />
          )}
        </section>

        <section aria-labelledby="h-output">
          <h2 id="h-output" className="mb-3 text-[15px] font-semibold tracking-[-0.01em]">
            Output
          </h2>
          <div role="radiogroup" aria-labelledby="h-output" className="grid grid-cols-2 gap-1 rounded-lg bg-ground p-1">
            {(
              [
                ["photo", "Photo", ImageIcon],
                ["video", "Video clip", Video],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={settings.mode === id}
                onClick={() => set("mode", id)}
                className="flex h-10 items-center justify-center gap-2 rounded-md text-sm font-medium text-ink-soft transition-all duration-200 hover:text-ink aria-checked:bg-print aria-checked:text-ink aria-checked:shadow-print"
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="h-setting">
          <h2 id="h-setting" className="mb-3 text-[15px] font-semibold tracking-[-0.01em]">
            Setting
          </h2>
          <div role="radiogroup" aria-labelledby="h-setting" className="grid grid-cols-3 gap-2">
            {[...SCENES, { id: "custom", name: "Your own", line: "Describe the setting" }].map((scene) => (
              <button
                key={scene.id}
                type="button"
                role="radio"
                aria-checked={settings.sceneId === scene.id}
                onClick={() => set("sceneId", scene.id)}
                title={scene.line}
                className="group flex flex-col items-stretch rounded-lg border border-hair bg-print p-1.5 text-left transition-all duration-200 hover:border-hair-strong aria-checked:border-accent aria-checked:bg-accent-tint aria-checked:ring-1 aria-checked:ring-accent"
              >
                <span className="flex aspect-[10/7] items-center justify-center rounded-md bg-ground/60 text-ink-faint transition-colors group-hover:text-ink-soft group-aria-checked:bg-print group-aria-checked:text-ink">
                  <SetDiagram id={scene.id} className="h-full w-full p-1" />
                </span>
                <span className="mt-1.5 px-0.5 pb-0.5 text-[12.5px] leading-tight font-medium">{scene.name}</span>
              </button>
            ))}
          </div>
          {settings.sceneId === "custom" ? (
            <textarea
              value={settings.customScene}
              onChange={(e) => set("customScene", e.target.value.slice(0, 400))}
              rows={3}
              placeholder="e.g. On a marble bar next to a cocktail, evening light"
              className="mt-3 w-full resize-none rounded-lg border border-hair bg-print px-3 py-2.5 text-sm placeholder:text-ink-faint focus:border-accent"
              aria-label="Describe your setting"
            />
          ) : (
            <p className="mt-2.5 text-[13px] text-ink-faint">{SCENES.find((s) => s.id === settings.sceneId)?.line}</p>
          )}
        </section>

        {settings.mode === "video" && (
          <section aria-labelledby="h-motion" className="vt-arrive">
            <h2 id="h-motion" className="mb-3 text-[15px] font-semibold tracking-[-0.01em]">
              Camera move
            </h2>
            <div role="radiogroup" aria-labelledby="h-motion" className="grid grid-cols-2 gap-2">
              {MOTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={settings.motionId === m.id}
                  onClick={() => set("motionId", m.id)}
                  className="flex items-start gap-2 rounded-lg border border-hair p-2 text-left transition-all duration-200 hover:border-hair-strong aria-checked:border-accent aria-checked:bg-accent-tint aria-checked:ring-1 aria-checked:ring-accent"
                >
                  <MotionDiagram id={m.id} className="mt-0.5 h-7 w-10 shrink-0 text-ink-soft" />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium">{m.name}</span>
                    <span className="block text-[12px] leading-snug text-ink-faint">{m.line}</span>
                  </span>
                </button>
              ))}
            </div>
            <h3 className="mt-5 mb-2 text-[13px] font-medium text-ink-soft">Quality</h3>
            <div role="radiogroup" aria-label="Video quality" className="grid grid-cols-2 gap-2">
              {VIDEO_QUALITIES.map((q) => {
                const format = FORMATS.find((f) => f.id === settings.formatId)!;
                return (
                  <button
                    key={q.id}
                    type="button"
                    role="radio"
                    aria-checked={settings.quality === q.id}
                    onClick={() => set("quality", q.id)}
                    className="rounded-lg border border-hair p-2.5 text-left transition-all duration-200 hover:border-hair-strong aria-checked:border-accent aria-checked:bg-accent-tint aria-checked:ring-1 aria-checked:ring-accent"
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[13px] font-medium">{q.name}</span>
                      <span className="tabular font-mono text-[12px] text-ink-soft">
                        ~{usd(estimateVideoCost(q.id, format))}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink-faint">{q.line}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section aria-labelledby="h-format">
          <h2 id="h-format" className="mb-3 text-[15px] font-semibold tracking-[-0.01em]">
            Format
          </h2>
          <div role="radiogroup" aria-labelledby="h-format" className="grid grid-cols-4 gap-2">
            {FORMATS.map((f) => {
              const max = 30;
              const w = f.w >= f.h ? max : (max * f.w) / f.h;
              const h = f.h >= f.w ? max : (max * f.h) / f.w;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={settings.formatId === f.id}
                  onClick={() => set("formatId", f.id)}
                  title={f.use}
                  className="group flex flex-col items-center gap-2 rounded-lg border border-hair px-1 pt-3 pb-2 transition-all duration-200 hover:border-hair-strong aria-checked:border-accent aria-checked:bg-accent-tint aria-checked:ring-1 aria-checked:ring-accent"
                >
                  <span className="flex h-[30px] items-center">
                    <span
                      className="rounded-[2px] border-[1.5px] border-ink-soft group-aria-checked:border-accent group-aria-checked:bg-accent/15"
                      style={{ width: w, height: h }}
                    />
                  </span>
                  <span className="text-center leading-tight">
                    <span className="block text-[12.5px] font-medium">{f.name}</span>
                    <span className="tabular block font-mono text-[11px] text-ink-faint">{f.ratio}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2.5 text-[13px] text-ink-faint">{FORMATS.find((f) => f.id === settings.formatId)?.use}</p>
        </section>

        <section aria-labelledby="h-count">
          <div className="flex items-center justify-between">
            <h2 id="h-count" className="text-[15px] font-semibold tracking-[-0.01em]">
              {settings.mode === "photo" ? "Variants" : "Photos to choose from"}
            </h2>
            <div className="flex items-center rounded-lg border border-hair" role="group" aria-labelledby="h-count">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={settings.count === n}
                  onClick={() => set("count", n)}
                  className="tabular h-9 w-10 font-mono text-sm text-ink-soft transition-colors first:rounded-l-[7px] last:rounded-r-[7px] hover:text-ink aria-pressed:bg-ink aria-pressed:text-print"
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-2.5 text-[13px] text-ink-faint">
            {settings.mode === "video"
              ? "Each photo gets its label check; the clip is filmed only from one whose label is exact. Otherwise nothing is filmed until you say so."
              : n > 1
                ? "Each one gets its label check; the best exact one is marked Kept."
                : "One photo, with its label check."}
          </p>
        </section>
      </div>

      <div className="sticky bottom-0 z-10 border-t border-hair bg-print/95 px-5 py-4 backdrop-blur-sm sm:px-6">
        {notice && (
          <div
            role={notice.tone === "info" ? "status" : "alert"}
            className={`mb-3 rounded-lg px-3 py-2.5 text-[13px] leading-snug ${
              notice.tone === "info" ? "border border-hair bg-ground/60 text-ink" : "bg-altered-tint text-altered"
            }`}
          >
            {notice.text}
            {(notice.code === "missing_key" || notice.code === "bad_key") && (
              <button type="button" onClick={props.onOpenKey} className="ml-1 font-medium underline underline-offset-2">
                Add a key
              </button>
            )}
            {notice.actions?.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={a.run}
                disabled={busy}
                className="mt-2 flex h-9 w-full items-center justify-between gap-3 rounded-md border border-hair-strong bg-print px-3 text-left text-[13px] font-medium text-ink transition-colors first-of-type:mt-2.5 hover:border-ink-soft disabled:cursor-not-allowed disabled:text-ink-faint"
              >
                <span className="truncate">{a.label}</span>
                <span className="tabular shrink-0 font-mono text-[12px] text-ink-soft">~{usd(a.cost)}</span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={props.onDevelop}
          disabled={!ready || customEmpty || busy}
          aria-busy={busy || undefined}
          className="flex h-12 w-full items-center justify-between rounded-lg bg-accent px-4 font-medium text-white shadow-print transition-all duration-200 hover:bg-accent-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-ground-deep disabled:text-ink-soft disabled:shadow-none"
        >
          <span>{action}</span>
          <span className="tabular font-mono text-[13px] opacity-85">~{usd(estimate)}</span>
        </button>
        <p className="mt-2 text-center text-[12px] text-ink-faint">
          {!source
            ? "Add a photo to start."
            : source.stage === "failed"
              ? source.errorCode === "demo_photo"
                ? "Use the honey jar to try the demo."
                : "Try another photo to start."
              : !ready
              ? "Reading your product first…"
              : customEmpty
                ? "Describe your setting first."
                : busy
                  ? "Waiting for this batch before the next one."
                  : `Estimate incl. ${settings.mode === "video" ? "label checks on photos and clip" : "label checks"}, billed by fal.ai to your key.`}
        </p>
      </div>
    </aside>
    </div>
  );
}
