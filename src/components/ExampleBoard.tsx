import { ArrowRight } from "lucide-react";
import { SCENES } from "@/lib/catalog";
import { usd } from "@/lib/client";
import { DEMO_RUN, EXAMPLE_COSTS, EXAMPLE_FIDELITY, EXAMPLE_PRODUCT } from "@/lib/example";
import { checkFidelity } from "@/lib/fidelity";
import { summariseTimeline } from "@/lib/timeline";
import { ProofList } from "./ProofList";

/** The example clip's five instants, checked by the same code from their hand transcriptions. */
const EXAMPLE_CLIP_SUMMARY = summariseTimeline(
  DEMO_RUN.clip.frames.map((f) => ({ t: f.t, fidelity: checkFidelity(EXAMPLE_PRODUCT.visibleText, f.read) })),
);

/** Before any frame exists: the worked example, from phone photo to shop photo and clip. */
export function ExampleBoard() {
  return (
    <section className="min-w-0 px-4 py-6 sm:px-6 lg:px-8" aria-labelledby="h-example">
      <div className="max-w-3xl">
        <h1 id="h-example" className="scroll-mt-16 text-[26px] leading-[1.15] font-semibold tracking-[-0.03em] text-balance sm:text-[34px]">
          A phone photo becomes a shop photo, and the label stays word for word.
        </h1>
        <p className="mt-3 max-w-[62ch] text-[15px] leading-relaxed text-ink-soft">
          Vitrine reads the text on your product first, places it in a real-looking merchant setting, then reads the
          label again on every photo, and on five frames of every clip, and tells you what changed. Every frame shows what
          it cost.
        </p>
      </div>

      <figure className="mt-8 rounded-2xl bg-ground-deep/60 p-3 sm:p-5">
        <div className="grid grid-cols-3 items-start gap-2 sm:gap-4 md:grid-cols-[minmax(0,0.8fr)_auto_minmax(0,1fr)_minmax(0,1fr)]">
          <Print caption="Phone photo" note={`read ${usd(EXAMPLE_COSTS.read, 3)}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEMO_RUN.source.url} alt="Phone photo of a honey jar on a kitchen counter" className="aspect-[3/4] w-full object-cover" />
          </Print>
          <ArrowRight className="mx-auto mt-[40%] hidden size-5 text-ink-faint md:block" aria-hidden />
          <Print caption={`${DEMO_RUN.photo.scene} · ${DEMO_RUN.photo.formatId}`} note={usd(EXAMPLE_COSTS.photo, 3)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DEMO_RUN.photo.url} alt="The same jar on an oak shop counter" className="aspect-[4/5] w-full object-cover" />
          </Print>
          <Print caption={`${DEMO_RUN.clip.motion} · ${DEMO_RUN.clip.quality} clip`} note={`~${usd(EXAMPLE_COSTS.clip)}`}>
            <video
              src={DEMO_RUN.clip.url}
              poster={DEMO_RUN.photo.url}
              className="aspect-[4/5] w-full object-cover"
              autoPlay
              muted
              loop
              playsInline
              aria-label="Five-second clip pushing in on the jar"
            />
          </Print>
        </div>
        <figcaption className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <ProofList fidelity={EXAMPLE_FIDELITY} />
          <div className="space-y-3 text-[13px] leading-relaxed text-ink-soft">
            <p>
              <span className="font-medium text-ink">Example run.</span> The jar and its label are a synthetic product
              made for this demo. The photo, the clip, the product reading and the costs are the raw outputs of one
              Vitrine run (<code className="font-mono text-[12px]">demo/run.json</code>). The raw reading of the shop
              photo&apos;s check wasn&apos;t kept, so it was transcribed by hand; the verdict on the left is computed from
              that transcription by the same code as a live run.
            </p>
            <p>
              The clip, transcribed by hand at the five instants a live run reads: {EXAMPLE_CLIP_SUMMARY}
            </p>
            <p>
              Read on the original: {EXAMPLE_PRODUCT.visibleText.map((t) => `“${t}”`).join(", ")}. The reading model is
              never told what to expect, only that the photo shows a {EXAMPLE_PRODUCT.category} product, so it can&apos;t
              just echo the label back.
            </p>
            <p className="tabular font-mono text-[12px] text-ink-faint">
              Total {usd(EXAMPLE_COSTS.read + EXAMPLE_COSTS.photo + EXAMPLE_COSTS.check + EXAMPLE_COSTS.clip)} · fal.ai list
              prices
            </p>
          </div>
        </figcaption>
      </figure>

      <ol className="mt-10 grid max-w-4xl gap-6 text-[14px] sm:grid-cols-3">
        {[
          ["Drop a photo", "Any phone shot. Vitrine reads the product name, its colours and every line printed on it."],
          ["Pick a setting", `${SCENES.length} merchant settings, or describe your own. Photo, or a 5 s clip.`],
          ["Keep what passes", "Each photo comes back with its label check, the best one marked. Clips are checked at five instants."],
        ].map(([t, d]) => (
          <li key={t}>
            <p className="font-medium">{t}</p>
            <p className="mt-1 leading-relaxed text-ink-soft">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Print({ children, caption, note }: { children: React.ReactNode; caption: string; note: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-print p-1 pb-1.5 shadow-print sm:p-1.5 sm:pb-2">
      <div className="overflow-hidden rounded-[5px] bg-ground">{children}</div>
      <div className="mt-1.5 flex flex-col gap-0.5 px-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
        <span className="truncate text-[11.5px] font-medium sm:text-[12px]">{caption}</span>
        <span className="tabular shrink-0 font-mono text-[11px] text-ink-faint">{note}</span>
      </div>
    </div>
  );
}
