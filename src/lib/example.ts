import { z } from "zod";
import run from "../../demo/run.json";
import { checkFidelity } from "./fidelity";
import { ProductSchema } from "./prompts";

/**
 * The built-in example: a synthetic product run through Vitrine once. The raw
 * outputs live in demo/run.json; every verdict shown for them is computed here by
 * the same comparison as a live run, never written by hand.
 */
const ClipFrames = z.array(z.object({ t: z.number(), read: z.array(z.string()), note: z.string().optional() })).length(5);

const DemoRun = z.object({
  date: z.string(),
  source: z.object({ url: z.string() }),
  analyze: z.object({ product: ProductSchema, cost: z.number() }),
  photo: z.object({
    url: z.string(),
    scene: z.string(),
    formatId: z.string(),
    width: z.number(),
    height: z.number(),
    cost: z.number(),
  }),
  check: z.object({ cost: z.number(), read: z.array(z.string()), readNote: z.string() }),
  clip: z.object({
    url: z.string(),
    motion: z.string(),
    quality: z.string(),
    estimate: z.number(),
    framesNote: z.string(),
    frames: ClipFrames,
  }),
  retouched: z.object({ url: z.string(), read: z.array(z.string()), note: z.string() }),
  retouchedClip: z.object({ url: z.string(), note: z.string(), framesNote: z.string(), frames: ClipFrames }),
});

export const DEMO_RUN = DemoRun.parse(run);

export const EXAMPLE_PRODUCT = DEMO_RUN.analyze.product;
export const EXAMPLE_SOURCE = DEMO_RUN.source.url;
export const EXAMPLE_FIDELITY = checkFidelity(EXAMPLE_PRODUCT.visibleText, DEMO_RUN.check.read);
export const EXAMPLE_COSTS = {
  read: DEMO_RUN.analyze.cost,
  photo: DEMO_RUN.photo.cost,
  check: DEMO_RUN.check.cost,
  clip: DEMO_RUN.clip.estimate,
};

/**
 * Name the browser gives a still grabbed from a clip, so demo mode can tell which
 * recorded reading belongs to it: "honey-counter-push@3.75s.jpg". Live, the name is
 * only cosmetic.
 */
export function stillName(videoUrl: string, t: number): string {
  let base = "clip";
  try {
    base = new URL(videoUrl, "http://x").pathname.split("/").pop()?.replace(/\.[^.]+$/, "") || "clip";
  } catch {}
  return `${base.replace(/[^\w.-]/g, "_").slice(0, 60)}@${Number(t.toFixed(2))}s.jpg`;
}

/** Parses a still's name back: { clip: "honey-counter-push", t: 3.75 }, or null. */
export function parseStillName(name: string): { clip: string; t: number } | null {
  const m = /([\w.-]+)@(\d+(?:\.\d+)?)s\.jpg$/.exec(name);
  return m ? { clip: m[1], t: Number(m[2]) } : null;
}
