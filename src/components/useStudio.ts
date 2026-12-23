"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { nextStep, runBatch, type BatchStep } from "@/lib/batch";
import {
  FORMATS,
  IMAGE_COST_ESTIMATE,
  MOTIONS,
  SCENES,
  VIDEO_QUALITIES,
  developLabel,
  estimateClip,
  estimateDevelop,
  estimateVideoCost,
} from "@/lib/catalog";
import { ApiFailure, api, getStoredKey, preparePhoto, subscribeKey, waitFor } from "@/lib/client";
import type { Product } from "@/lib/prompts";
import type { Settings } from "./SetPanel";
import { no, type Frame, type Notice, type NoticeAction, type Source } from "./types";
import { useChecks } from "./useChecks";

const uid = () => Math.random().toString(36).slice(2, 10);
const CANCELLED = "Cancelled: the photo was removed.";
const STEP: Record<BatchStep, (f?: Frame) => string> = {
  developing: () => "Developing…",
  reading: () => "Reading labels…",
  rereading: () => "Reading labels again…",
  filming: (f) => (f ? `Filming ${no(f.no)}…` : "Filming…"),
};

const toFailure = (error: unknown) =>
  error instanceof ApiFailure ? error : new ApiFailure(error instanceof Error ? error.message : String(error));

/**
 * The studio's state and its calls to the API. What a click buys and in which order
 * lives in lib/batch.ts (runBatch, tested); this hook wires it to React state.
 */
export function useStudio() {
  const [source, setSource] = useState<Source | null>(null);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  /** Session spend: what the API reported, and what we could only estimate. */
  const [spent, setSpent] = useState({ real: 0, estimated: 0 });
  const [keyOpen, setKeyOpenState] = useState(false);
  /** The key dialog was opened by a refused upload: it says a key is needed before anything else. */
  const [keyNeeded, setKeyNeeded] = useState(false);
  const setKeyOpen = useCallback((open: boolean) => {
    setKeyOpenState(open);
    if (!open) setKeyNeeded(false);
  }, []);
  /** While a click's purchase is in progress: what it is doing ("Filming #01…"); null when free. */
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>({
    mode: "photo",
    sceneId: SCENES[0].id,
    customScene: "",
    formatId: "4:5",
    count: 2,
    motionId: MOTIONS[0].id,
    quality: "draft",
  });
  const counter = useRef(0);
  const sourceToken = useRef(0);
  /** Aborted when the photo is removed: stops polling and cancels queued jobs. */
  const controller = useRef<AbortController>(new AbortController());
  /** The batch holding the main button (0: none). Set synchronously, so a double click can't buy twice. */
  const lock = useRef(0);
  const batches = useRef(0);

  const hasKey = useSyncExternalStore(subscribeKey, () => Boolean(getStoredKey()), () => false);

  const addCost = useCallback((cost: number | null | undefined, estimate: number) => {
    setSpent((s) => (cost != null ? { ...s, real: s.real + cost } : { ...s, estimated: s.estimated + estimate }));
  }, []);
  const { patchFrame, checkLabel, retryCheck, checkClip, retryPoint } = useChecks({ setFrames, addCost, controller });

  const fail = useCallback((error: unknown) => {
    const e = toFailure(error);
    setNotice({ text: e.message, code: e.code });
    return e.message;
  }, []);

  /* ---------- 1. Photo in: prepare, upload, read the label ---------- */

  const loadPhoto = useCallback(
    async (file: Blob, name?: string) => {
      const token = ++sourceToken.current;
      setNotice(null);
      const preview = URL.createObjectURL(file);
      setSource({ preview, stage: "preparing" });
      const stillCurrent = () => token === sourceToken.current;
      const { signal } = controller.current;
      try {
        const photo = await preparePhoto(file);
        if (!stillCurrent()) return;
        setSource({ preview, stage: "uploading" });
        const { url } = await api.upload(photo, signal, name);
        if (!stillCurrent()) return;
        setSource({ preview, stage: "reading", url });
        const { product, cost } = await api.analyze(url);
        if (!stillCurrent()) return;
        addCost(cost, 0);
        setSource({ preview, stage: "ready", url, product });
      } catch (error) {
        if (!stillCurrent()) return;
        const e = toFailure(error);
        // No key on the server nor in this browser: nothing can be tried, so say it in the
        // key dialog itself and give the drop zone back.
        if (e.code === "missing_key") {
          setSource(null);
          setKeyNeeded(true);
          setKeyOpenState(true);
          return;
        }
        // Demo mode can't read the visitor's photo: the product card says so, it isn't an error.
        if (e.code !== "demo_photo") fail(e);
        setSource((s) => (s ? { ...s, stage: "failed", error: e.message, errorCode: e.code } : s));
      }
    },
    [fail, addCost],
  );

  const tryExample = useCallback(async () => {
    const blob = await (await fetch("/demo/honey-source.jpg")).blob();
    loadPhoto(blob, "honey-source.jpg");
  }, [loadPhoto]);

  const clearSource = useCallback(() => {
    sourceToken.current++;
    controller.current.abort();
    controller.current = new AbortController();
    setSource(null);
  }, []);

  const editProduct = useCallback((product: Product) => {
    setSource((s) => (s ? { ...s, product } : s));
  }, []);

  /* ---------- 2. Animate a photo into a clip ---------- */

  const animate = useCallback(
    async (photo: Frame, motionId: string, quality: "draft" | "final", onSubmitted?: () => void) => {
      const product = photo.product;
      if (!photo.url || !product) return onSubmitted?.();
      const { signal } = controller.current;
      const format = FORMATS.find((f) => f.id === photo.formatId)!;
      const motion = MOTIONS.find((m) => m.id === motionId)!;
      const q = VIDEO_QUALITIES.find((v) => v.id === quality)!;
      const id = uid();
      const frame: Frame = {
        id,
        no: ++counter.current,
        kind: "video",
        scene: photo.scene,
        formatId: photo.formatId,
        ratio: photo.ratio,
        status: "developing",
        startedAt: Date.now(),
        still: photo.url,
        parentId: photo.id,
        estimate: estimateVideoCost(quality, format),
        prompt: "",
        motion: motion.name,
        quality: q.name,
        product,
      };
      setFrames((fs) => [frame, ...fs]);
      setSelectedId(id);
      try {
        const job = await api.submitVideo({ imageUrl: photo.url, product, motionId, quality, formatId: photo.formatId });
        onSubmitted?.();
        patchFrame(id, { prompt: job.prompt });
        const done = await waitFor(job, "video", { signal, onTick: (position) => patchFrame(id, { position }) });
        if (!("video" in done)) throw new ApiFailure("Unexpected answer from the video model.");
        // Video endpoints don't report a cost: it goes to the session as an estimate.
        addCost(null, frame.estimate);
        patchFrame(id, { status: "done", url: done.video.url, cost: null, note: done.video.note });
        await checkClip(id, done.video.url, product);
      } catch (error) {
        onSubmitted?.();
        patchFrame(id, { status: "failed", error: signal.aborted ? CANCELLED : fail(error) });
      }
    },
    [fail, patchFrame, addCost, checkClip],
  );

  /* ---------- 3. Develop: photos, then (video mode) a clip of the best one ---------- */

  const estimate = useMemo(
    () =>
      estimateDevelop({
        mode: settings.mode,
        count: settings.count,
        quality: settings.quality,
        format: FORMATS.find((f) => f.id === settings.formatId)!,
      }),
    [settings],
  );
  /** "Develop more" in a notice runs the latest develop, with the settings of the moment. */
  const developRef = useRef<() => Promise<void>>(async () => {});

  const develop = useCallback(async () => {
    if (lock.current || !source?.url || !source.product) return;
    const owner = (lock.current = ++batches.current);
    const release = () => {
      if (lock.current !== owner) return;
      lock.current = 0;
      setBusyStep(null);
    };
    setBusyStep(STEP.developing());
    setNotice(null);
    const { signal } = controller.current;
    const { mode, motionId, quality, count } = settings;
    const product = source.product;
    const sourceUrl = source.url;
    const format = FORMATS.find((f) => f.id === settings.formatId)!;
    const custom = settings.sceneId === "custom" ? settings.customScene.trim() : "";
    const sceneName = custom ? "Your setting" : SCENES.find((s) => s.id === settings.sceneId)!.name;
    const batch: Frame[] = Array.from({ length: count }, () => ({
      id: uid(),
      no: ++counter.current,
      kind: "photo",
      scene: sceneName,
      formatId: format.id,
      ratio: [format.w, format.h],
      status: "developing",
      startedAt: Date.now(),
      estimate: IMAGE_COST_ESTIMATE,
      prompt: "",
      ghost: source.preview,
      product,
    }));
    setFrames((fs) => [...batch, ...fs]);
    setSelectedId(batch[0].id);
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => document.getElementById("sheet")?.scrollIntoView({ behavior: "smooth" }));
    }

    const developPhotos = async () => {
      const job = await api.submitImage({ sourceUrl, product, sceneId: settings.sceneId, customScene: custom || undefined, formatId: format.id, count });
      batch.forEach((f) => patchFrame(f.id, { prompt: job.prompt }));
      const done = await waitFor(job, "image", {
        signal,
        onTick: (position) => batch.forEach((f) => patchFrame(f.id, { position })),
      });
      if (!("images" in done)) throw new ApiFailure("Unexpected answer from the image model.");
      const each = done.cost != null ? done.cost / done.images.length : null;
      addCost(done.cost, IMAGE_COST_ESTIMATE * count);
      const finished: Frame[] = batch.map((f, i) => {
        const img = done.images[i];
        if (!img) return { ...f, status: "failed", error: "The model returned fewer images than asked." };
        return { ...f, status: "done", url: img.url, cost: each, note: img.note };
      });
      finished.forEach((f) => patchFrame(f.id, f));
      return finished.filter((f) => f.url);
    };

    try {
      const result = await runBatch<Frame>(
        {
          signal,
          develop: developPhotos,
          read: (f) => checkLabel(f.id, f.url!, product),
          film: (f) => new Promise<void>((resolve) => void animate(f, motionId, quality, resolve).finally(resolve)),
          keep: (f) => patchFrame(f.id, { kept: true }),
          release,
          step: (s, f) => {
            if (lock.current === owner) setBusyStep(STEP[s](f));
          },
        },
        mode,
      );
      const next = nextStep(result, mode, (f) => no(f.no));
      if (!next) return;
      const actions: NoticeAction[] = [];
      const film = next.film;
      if (film) {
        const run = () => {
          setNotice(null);
          void animate(film, motionId, quality);
        };
        actions.push({ label: `Film ${no(film.no)} anyway`, cost: estimateClip(quality, format), run });
      }
      if (next.more) actions.push({ label: developLabel({ mode, count }, true), cost: estimate, run: () => void developRef.current() });
      setNotice({ tone: "info", text: next.text, actions });
    } catch (error) {
      const message = signal.aborted ? CANCELLED : fail(error);
      batch.forEach((f) => patchFrame(f.id, { status: "failed", error: message }));
    } finally {
      release();
    }
  }, [source, settings, patchFrame, checkLabel, animate, fail, addCost, estimate]);

  useEffect(() => {
    developRef.current = develop;
  }, [develop]);

  return {
    source,
    frames,
    selectedId,
    setSelectedId,
    notice,
    spent,
    keyOpen,
    keyNeeded,
    setKeyOpen,
    busyStep,
    settings,
    setSettings,
    hasKey,
    estimate,
    loadPhoto,
    tryExample,
    clearSource,
    editProduct,
    develop,
    animate,
    retryCheck,
    retryPoint,
  };
}
