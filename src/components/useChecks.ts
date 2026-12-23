"use client";

import { useCallback, type Dispatch, type RefObject, type SetStateAction } from "react";
import { CHECK_COST_ESTIMATE } from "@/lib/catalog";
import { api, grabFrames } from "@/lib/client";
import { stillName } from "@/lib/example";
import { mergeReadings, unverified, type Fidelity } from "@/lib/fidelity";
import type { Product } from "@/lib/prompts";
import { checkTimes } from "@/lib/timeline";
import type { ClipCheckPoint, Frame } from "./types";

type Reading = { fidelity: Fidelity; read?: string[] | null; reader?: string };

/**
 * Label checks: a photo's, and a clip's at five instants (stills grabbed in the
 * browser, uploaded, read like photos). A failed reading is "unverified", never a
 * defect; a re-read never replaces a worse verdict (mergeReadings).
 */
export function useChecks({
  setFrames,
  addCost,
  controller,
}: {
  setFrames: Dispatch<SetStateAction<Frame[]>>;
  addCost: (cost: number | null | undefined, estimate: number) => void;
  controller: RefObject<AbortController>;
}) {
  const patchFrame = useCallback(
    (id: string, patch: Partial<Frame>) => setFrames((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f))),
    [setFrames],
  );

  const patchPoint = useCallback(
    (id: string, i: number, patch: Partial<ClipCheckPoint>) =>
      setFrames((fs) =>
        fs.map((f) => (f.id === id ? { ...f, timeline: f.timeline?.map((p, j) => (j === i ? { ...p, ...patch } : p)) } : f)),
      ),
    [setFrames],
  );

  /* ---------- A photo ---------- */

  const checkLabel = useCallback(
    async (frameId: string, imageUrl: string, product: Product, prev?: Reading): Promise<Fidelity | undefined> => {
      const { signal } = controller.current;
      patchFrame(frameId, { checking: true, checkError: undefined });
      let next: Reading;
      let cost: number | null = null;
      let checkError: string | undefined;
      try {
        const r = await api.verify(imageUrl, product.category, product.visibleText, signal);
        addCost(r.cost, CHECK_COST_ESTIMATE);
        next = { fidelity: r.fidelity, read: r.read, reader: r.reader };
        cost = r.cost;
      } catch (error) {
        if (signal.aborted) {
          patchFrame(frameId, { checking: false });
          return undefined;
        }
        // A failed reading is not a defect: no verdict, and a way to retry.
        next = { fidelity: unverified(), read: null };
        checkError = error instanceof Error ? error.message : undefined;
      }
      // A second reading never erases a defect the first one found.
      const kept = mergeReadings(prev, next);
      setFrames((fs) =>
        fs.map((f) =>
          f.id !== frameId
            ? f
            : {
                ...f,
                fidelity: kept.fidelity,
                read: kept.read,
                reader: kept.reader,
                checking: false,
                checkError: kept === next ? checkError : f.checkError,
                checkCost: cost == null ? f.checkCost : (f.checkCost ?? 0) + cost,
                reads: (f.reads ?? 0) + 1,
              },
        ),
      );
      return kept.fidelity;
    },
    [controller, patchFrame, setFrames, addCost],
  );

  /** "Read again" exists only for a frame that got no verdict. */
  const retryCheck = useCallback(
    (frame: Frame) => {
      if (!frame.url || !frame.product || (frame.fidelity && frame.fidelity.verdict !== "unverified")) return;
      void checkLabel(frame.id, frame.url, frame.product, frame.fidelity && { fidelity: frame.fidelity, read: frame.read, reader: frame.reader });
    },
    [checkLabel],
  );

  /* ---------- A clip, at five instants ---------- */

  const checkPoint = useCallback(
    async (frameId: string, i: number, url: string, product: Product) => {
      const { signal } = controller.current;
      patchPoint(frameId, i, { checking: true });
      try {
        const { fidelity, read, cost, reader } = await api.verify(url, product.category, product.visibleText, signal);
        addCost(cost, CHECK_COST_ESTIMATE);
        patchPoint(frameId, i, { fidelity, read, reader, checking: false });
      } catch {
        patchPoint(frameId, i, { fidelity: unverified(), read: null, checking: false });
      }
    },
    [controller, patchPoint, addCost],
  );

  const checkClip = useCallback(
    async (frameId: string, videoUrl: string, product: Product) => {
      if (product.visibleText.length === 0) return;
      const { signal } = controller.current;
      const times = checkTimes();
      patchFrame(frameId, { timeline: times.map((t) => ({ t, checking: true })), timelineState: "grabbing" });
      try {
        const stills = await grabFrames(videoUrl, times, signal);
        stills.forEach((b, i) => patchPoint(frameId, i, { thumb: URL.createObjectURL(b) }));
        patchFrame(frameId, { timelineState: "checking" });
        await Promise.all(
          stills.map(async (still, i) => {
            try {
              const { url } = await api.upload(still, signal, stillName(videoUrl, times[i]));
              patchPoint(frameId, i, { url });
              await checkPoint(frameId, i, url, product);
            } catch {
              patchPoint(frameId, i, { fidelity: unverified(), read: null, checking: false });
            }
          }),
        );
        patchFrame(frameId, { timelineState: "done" });
      } catch (error) {
        patchFrame(frameId, {
          timelineState: "failed",
          timelineError: error instanceof Error ? error.message : "Couldn't check the clip.",
        });
      }
    },
    [controller, patchFrame, patchPoint, checkPoint],
  );

  /** Same rule for a clip's instant: "Read again" only where there is no verdict. */
  const retryPoint = useCallback(
    (frame: Frame, i: number) => {
      const p = frame.timeline?.[i];
      if (p?.url && frame.product && p.fidelity?.verdict === "unverified") void checkPoint(frame.id, i, p.url, frame.product);
    },
    [checkPoint],
  );

  return { patchFrame, checkLabel, retryCheck, checkClip, retryPoint };
}
