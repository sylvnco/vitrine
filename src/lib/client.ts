"use client";

import type { Fidelity } from "./fidelity";
import { POLL_TIMEOUT_MS, PollError, pollJob } from "./poll";
import type { Product } from "./prompts";

const KEY_STORAGE = "vitrine.falKey";

export function getStoredKey(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(KEY_STORAGE) ?? "";
}

export function setStoredKey(key: string) {
  if (key) window.localStorage.setItem(KEY_STORAGE, key);
  else window.localStorage.removeItem(KEY_STORAGE);
  window.dispatchEvent(new Event("vitrine:key"));
}

export function subscribeKey(onChange: () => void) {
  window.addEventListener("vitrine:key", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("vitrine:key", onChange);
    window.removeEventListener("storage", onChange);
  };
}

export class ApiFailure extends Error {
  constructor(
    message: string,
    public code?: string,
    /** HTTP status; 0 when the server couldn't be reached. */
    public status?: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const key = getStoredKey();
  if (key) headers.set("x-fal-key", key);
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiFailure("Can't reach the server. Check your connection and try again.", undefined, 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiFailure(body.error ?? `Request failed (${res.status}).`, body.code, res.status);
  return body as T;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/** Shrinks the photo in the browser (max 2048 px, JPEG) so uploads stay fast on mobile data. */
export async function preparePhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ApiFailure(
      "This browser can't open that photo. HEIC works in Safari; elsewhere, export it as JPEG first.",
    );
  }
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new ApiFailure("Couldn't prepare the photo."))), "image/jpeg", 0.9),
  );
}

export const api = {
  upload(photo: Blob, signal?: AbortSignal, name = "product.jpg") {
    const form = new FormData();
    form.append("file", photo, name);
    return call<{ url: string }>("/api/upload", { method: "POST", body: form, signal });
  },
  analyze(imageUrl: string) {
    return call<{ product: Product; cost: number | null }>("/api/analyze", json({ imageUrl }));
  },
  submitImage(body: {
    sourceUrl: string;
    product: Product;
    sceneId: string;
    customScene?: string;
    formatId: string;
    count: number;
  }) {
    return call<{ endpoint: string; requestId: string; prompt: string }>(
      "/api/jobs",
      json({ kind: "image", ...body }),
    );
  },
  submitVideo(body: { imageUrl: string; product: Product; motionId: string; quality: "draft" | "final"; formatId: string }) {
    return call<{ endpoint: string; requestId: string; prompt: string }>(
      "/api/jobs",
      json({ kind: "video", ...body }),
    );
  },
  status(endpoint: string, requestId: string, signal?: AbortSignal) {
    const q = new URLSearchParams({ endpoint, id: requestId });
    return call<JobStatus>(`/api/jobs?${q}`, { signal });
  },
  /** Best effort: fal.ai only cancels jobs still waiting in the queue. */
  cancel(endpoint: string, requestId: string) {
    const q = new URLSearchParams({ endpoint, id: requestId });
    return call<{ cancelled: boolean }>(`/api/jobs?${q}`, { method: "DELETE" }).catch(() => null);
  },
  /** Local runs only: opens the Downloads folder in the file manager. */
  openFolder() {
    return call<{ folder: string }>("/api/open-folder", { method: "POST" });
  },
  /** The reader gets the image and the product's category only: never its name or label text. */
  verify(imageUrl: string, category: string, expected: string[], signal?: AbortSignal) {
    return call<{ fidelity: Fidelity; read: string[] | null; cost: number | null; reader?: string }>("/api/verify", {
      ...json({ imageUrl, category, expected }),
      signal,
    });
  },
};

type JobImage = { url: string; width: number | null; height: number | null; note?: string };
export type JobStatus =
  | { state: "queued" | "running"; position: number | null }
  | { state: "done"; images: JobImage[]; cost: number | null }
  | { state: "done"; video: { url: string; note?: string } };
type JobDone = Exclude<JobStatus, { state: "queued" | "running" }>;

/**
 * Polls a queued job until it is done: retries transient errors, gives up after the
 * kind's timeout, and on abort stops polling and asks fal.ai to drop the job.
 */
export async function waitFor(
  job: { endpoint: string; requestId: string },
  kind: keyof typeof POLL_TIMEOUT_MS,
  opts: { signal?: AbortSignal; onTick?: (position: number | null) => void } = {},
): Promise<JobDone> {
  try {
    return await pollJob<JobDone>((signal) => api.status(job.endpoint, job.requestId, signal), {
      requestId: job.requestId,
      timeoutMs: POLL_TIMEOUT_MS[kind],
      signal: opts.signal,
      onTick: opts.onTick,
    });
  } catch (error) {
    if (error instanceof PollError && error.code === "aborted") void api.cancel(job.endpoint, job.requestId);
    throw error;
  }
}

/**
 * Grabs still frames from a clip at the given times (seconds), in the browser.
 * Needs the video to be same-origin or served with CORS, or the canvas is tainted.
 */
export async function grabFrames(videoUrl: string, times: number[], signal?: AbortSignal): Promise<Blob[]> {
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.preload = "auto";
  video.src = videoUrl;
  const once = (event: string) =>
    new Promise<void>((resolve, reject) => {
      const ok = () => {
        video.removeEventListener("error", ko);
        resolve();
      };
      const ko = () => {
        video.removeEventListener(event, ok);
        reject(new ApiFailure("Couldn't open the clip to check it."));
      };
      video.addEventListener(event, ok, { once: true });
      video.addEventListener("error", ko, { once: true });
    });
  await once("loadeddata");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext("2d")!;
  const blobs: Blob[] = [];
  for (const t of times) {
    if (signal?.aborted) throw signal.reason;
    // The very last instant often has no decodable frame; stay just inside the clip.
    video.currentTime = Math.min(t, Math.max(0, video.duration - 0.05));
    await once("seeked");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9)).catch(() => null);
    if (!blob) throw new ApiFailure("This browser can't read frames from the clip (cross-origin video).");
    blobs.push(blob);
  }
  video.removeAttribute("src");
  video.load();
  return blobs;
}

export async function download(url: string, filename: string) {
  try {
    const blob = await (await fetch(url)).blob();
    const href = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href, download: filename });
    a.click();
    URL.revokeObjectURL(href);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}

export const usd = (n: number | null | undefined, digits = 2) => {
  if (n == null) return "—";
  const floor = 10 ** -digits;
  return n > 0 && n < floor ? `<$${floor.toFixed(digits)}` : `$${n.toFixed(digits)}`;
};
