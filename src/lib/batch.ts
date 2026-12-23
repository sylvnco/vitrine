import type { Fidelity } from "./fidelity";
import { planAfterChecks, type Checked, type Plan } from "./plan";
import { firstDefect } from "./timeline";

/**
 * One click of the main button, from photos to (in video mode) a submitted clip.
 * It decides what gets paid for, so it is a plain async function with everything
 * it touches injected: tested with a fake API, while the hook only wires it to state.
 *
 * The lock (`release`): one click is one purchase. In photo mode that purchase is the
 * photos and their checks, so the button frees up once the photos are in and labels
 * are read in the background. In video mode it includes the clip, so the button stays
 * locked until the clip is submitted, or until the batch stops on a question
 * (ask, offer-more): a second click can't buy a second batch and clip by accident.
 */
export type BatchStep = "developing" | "reading" | "rereading" | "filming";

export type BatchDeps<P> = {
  /** Develops the photos; resolves with those that came back. Throws if the batch failed. */
  develop: () => Promise<P[]>;
  /** Reads one photo's label. Never throws: a failed reading is "unverified". */
  read: (photo: P) => Promise<Fidelity | undefined>;
  /** Submits the clip of a photo; resolves once it is submitted (or failed), not when it is done. */
  film: (photo: P) => Promise<void>;
  keep: (photo: P) => void;
  /** Frees the main button. May be called more than once. */
  release: () => void;
  step: (step: BatchStep, photo?: P) => void;
  signal: AbortSignal;
};

export type BatchResult<P> =
  | { aborted: true }
  | { aborted: false; plan: Plan<P> };

export async function runBatch<P>(deps: BatchDeps<P>, mode: "photo" | "video"): Promise<BatchResult<P>> {
  const { signal } = deps;
  deps.step("developing");
  const photos = await deps.develop();
  if (signal.aborted) return { aborted: true };
  if (mode === "photo") deps.release();

  const readAll = (ps: P[]) => Promise.all(ps.map(async (item) => ({ item, fidelity: await deps.read(item) })));
  deps.step("reading");
  let checked: Checked<P>[] = await readAll(photos);
  if (signal.aborted) return { aborted: true };
  // In photo mode the visitor reads again themselves ("Read again"), nothing is spent for them.
  let plan = planAfterChecks(checked, { rereadDone: mode === "photo" });
  if (plan.action === "reread") {
    // A reading costs ~$0.005, a clip $0.18 or more: read the unread ones once more before deciding.
    deps.step("rereading");
    const again = await readAll(plan.reread);
    if (signal.aborted) return { aborted: true };
    checked = checked.map((c) => again.find((a) => a.item === c.item) ?? c);
    plan = planAfterChecks(checked, { rereadDone: true });
  }
  if (plan.kept) deps.keep(plan.kept);

  if (mode === "video" && plan.action === "film" && plan.best) {
    deps.step("filming", plan.best);
    await deps.film(plan.best);
  }
  return { aborted: false, plan };
}

/**
 * What the panel says after a batch, and which choices it offers (each with its
 * price on the button, decided by the caller). Null when there is nothing to say.
 */
export type NextStep<P> = { text: string; film: P | null; more: boolean };

export function nextStep<P>(result: BatchResult<P>, mode: "photo" | "video", name: (p: P) => string): NextStep<P> | null {
  if (result.aborted) return null;
  const { plan } = result;
  if (plan.action === "offer-more")
    return {
      text:
        mode === "video"
          ? "No photo passed the label check, so no clip was filmed. Each try is a new draw from the model."
          : "No photo passed the label check. Each try is a new draw from the model.",
      film: null,
      more: true,
    };
  if (plan.action !== "ask" || !plan.best) return null;
  if (plan.why === "defect") {
    const defect = plan.bestFidelity ? `${firstDefect(plan.bestFidelity)}` : "its label needs a look";
    return mode === "video"
      ? {
          text: `No photo's label is exact, so nothing was filmed. Best: ${name(plan.best)}, where ${defect}.`,
          film: plan.best,
          more: true,
        }
      : { text: `No photo's label is exact. Best: ${name(plan.best)}, where ${defect}.`, film: null, more: true };
  }
  // Nothing could be read. In photo mode each frame has its own "Read again".
  if (mode === "photo") return null;
  return {
    text: `No photo's label could be read, even on a second try, so nothing was filmed. You can film ${name(plan.best)} without a verified label.`,
    film: plan.best,
    more: false,
  };
}
