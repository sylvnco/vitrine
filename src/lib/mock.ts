import "server-only";
import { DEMO_RUN, EXAMPLE_PRODUCT, parseStillName } from "./example";
import { unverified } from "./fidelity";
import { readAndCheck, type VisionAnswer } from "./reading";

/**
 * Demo mode (VITRINE_MOCK=1): every route answers from the recorded example run
 * (demo/run.json), so the UI can be tried, developed and screenshotted without a
 * fal.ai key or credit. Answers depend only on the request (image URL, job id,
 * file name), never on what other visitors did.
 *
 * The demo never invents a reading: an image that has no recorded reading in
 * demo/run.json gets no verdict ("Not verified"), never a perfect one.
 *
 * VITRINE_MOCK_FAIL (comma-separated) shows the failure paths:
 * - verify: the first reading of each frame comes back off-format → "Not verified";
 *   reading it again goes through.
 * - verify-always: every reading comes back off-format (nothing is ever verified).
 * - flaky: job status polls fail for a few seconds → the browser retries and recovers.
 */
export const MOCK = process.env.VITRINE_MOCK === "1";
const FAIL = new Set((process.env.VITRINE_MOCK_FAIL ?? "").split(",").map((s) => s.trim()));

/** Demo mode has no model behind a reading: the proof says where the text came from instead. */
export const DEMO_READER = "hand transcription (demo/run.json)";

export const NO_RECORDING = "demo mode has no recorded reading for this image";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Keeps the file name the browser sent, so a clip still can be matched to its recorded reading. */
export async function mockUpload(name?: string) {
  await wait(600);
  const safe = (name ?? "upload.jpg").replace(/[^\w.@-]/g, "_").slice(0, 80);
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return { url: `https://example.invalid/mock-upload/${id}/${safe}` };
}

/** File name the browser gives the example photo when it uploads it ("Use the honey jar"). */
export const EXAMPLE_UPLOAD_NAME = DEMO_RUN.source.url.split("/").pop()!;

export const DEMO_CANT_READ =
  "Demo mode replays one recorded run, so it can only read the honey jar, not your photo. Use the honey jar, or run Vitrine with a fal.ai key.";

/**
 * /api/analyze in demo mode. Only the example photo has a recorded reading; any other
 * photo (the visitor's own) gets a plain "can't read this", never the honey jar's label.
 */
export async function mockAnalyze(
  imageUrl: string,
): Promise<{ ok: true; product: typeof EXAMPLE_PRODUCT; cost: number } | { ok: false; error: string; code: "demo_photo" }> {
  let name = "";
  try {
    name = new URL(imageUrl).pathname.split("/").pop() ?? "";
  } catch {}
  if (name !== EXAMPLE_UPLOAD_NAME) {
    await wait(600);
    return { ok: false, error: DEMO_CANT_READ, code: "demo_photo" };
  }
  await wait(2200);
  return { ok: true, product: EXAMPLE_PRODUCT, cost: DEMO_RUN.analyze.cost };
}

/** The variant index of a demo photo (`?n=1`), or null for any other image. */
function variantOf(imageUrl: string | undefined): number | null {
  if (!imageUrl) return null;
  try {
    const n = new URL(imageUrl).searchParams.get("n");
    return n == null ? null : Number(n);
  } catch {
    return null;
  }
}

/**
 * Request ids carry what the answer depends on: `mock-image-<count>-<start>` or
 * `mock-video-1-<start>-<variant filmed>`.
 */
export function mockSubmit(kind: "image" | "video", count: number, endpoint: string, imageUrl?: string) {
  const variant = kind === "video" ? `-${variantOf(imageUrl) ?? "x"}` : "";
  return { endpoint, requestId: `mock-${kind}-${count}-${Date.now()}${variant}` };
}

export function mockStatus(requestId: string, origin: string) {
  const [, kind, count, started, variant] = requestId.split("-");
  const elapsed = Date.now() - Number(started);
  if (FAIL.has("flaky") && elapsed > 2000 && elapsed < 6500) {
    throw new Error("Demo: simulated server hiccup (VITRINE_MOCK_FAIL=flaky).");
  }
  const takes = kind === "video" ? 9000 : 5000;
  if (elapsed < 1500) return { state: "queued", position: 1 };
  if (elapsed < takes) return { state: "running", position: null };
  if (kind === "video") {
    // The first photo of a batch (what video mode films) gets the clip retouched to drift
    // from 3 s, so the timeline check has something to find. It says so.
    const drift = variant === "0";
    const clip = drift ? DEMO_RUN.retouchedClip : DEMO_RUN.clip;
    return { state: "done", video: { url: origin + clip.url, ...(drift ? { note: DEMO_RUN.retouchedClip.note } : {}) } };
  }
  const n = Number(count);
  return {
    state: "done",
    // Variant #2 of a batch is the hand-retouched photo, so the defect path shows. It says so.
    images: Array.from({ length: n }, (_, i) => {
      const retouched = i === 1;
      const path = retouched ? DEMO_RUN.retouched.url : DEMO_RUN.photo.url;
      return {
        url: `${origin}${path}?job=${requestId}&n=${i}`,
        width: DEMO_RUN.photo.width,
        height: DEMO_RUN.photo.height,
        ...(retouched ? { note: DEMO_RUN.retouched.note } : {}),
      };
    }),
    cost: DEMO_RUN.photo.cost * n,
  };
}

/**
 * The recorded reading of a demo file: the shop photo, its retouched copy, or one
 * of the five stills of a recorded clip (matched by the still's file name). Null for
 * anything else: demo mode has nothing honest to say about an image it never saw.
 */
function mockReading(imageUrl: string): string[] | null {
  let path: string;
  try {
    path = new URL(imageUrl).pathname;
  } catch {
    return null;
  }
  if (path === DEMO_RUN.photo.url) return DEMO_RUN.check.read;
  if (path === DEMO_RUN.retouched.url) return DEMO_RUN.retouched.read;
  const still = parseStillName(path);
  if (!still) return null;
  const clip = [DEMO_RUN.clip, DEMO_RUN.retouchedClip].find((c) => c.url.endsWith(`/${still.clip}.mp4`));
  return clip?.frames.find((f) => Math.abs(f.t - still.t) < 0.01)?.read ?? null;
}

const failedOnce = new Set<string>();

/** Plays the vision model for a demo file with a recorded reading, through the real parser. */
function mockReader(imageUrl: string, read: string[]): () => Promise<VisionAnswer> {
  const failThisTime = FAIL.has("verify-always") || (FAIL.has("verify") && !failedOnce.has(imageUrl));
  return async () => {
    await wait(1200);
    if (failThisTime) {
      failedOnce.add(imageUrl);
      return { output: "Sorry, I can't make out the label in this image.", usage: { cost: DEMO_RUN.check.cost } };
    }
    return { output: JSON.stringify({ lines: read }), usage: { cost: DEMO_RUN.check.cost } };
  };
}

/** /api/verify in demo mode: the recorded reading if there is one, otherwise no verdict. */
export async function mockCheck(imageUrl: string, expected: string[]) {
  const read = mockReading(imageUrl);
  if (!read) {
    await wait(600);
    return { fidelity: unverified(NO_RECORDING), read: null, cost: 0 };
  }
  return { ...(await readAndCheck(mockReader(imageUrl, read), expected)), reader: DEMO_READER };
}
