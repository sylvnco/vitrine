import type { Fidelity } from "@/lib/fidelity";
import type { Product } from "@/lib/prompts";

export type Source = {
  preview: string;
  stage: "preparing" | "uploading" | "reading" | "ready" | "failed";
  url?: string;
  product?: Product;
  error?: string;
  /** "demo_photo": demo mode can't read a photo other than the example's. */
  errorCode?: string;
};

/** One instant of a clip, grabbed in the browser and read like a photo. */
export type ClipCheckPoint = {
  t: number;
  /** Object URL of the grabbed still, for the filmstrip. */
  thumb?: string;
  /** Where the still was uploaded for reading (kept for a retry). */
  url?: string;
  checking?: boolean;
  fidelity?: Fidelity;
  read?: string[] | null;
  /** What read this still: the vision model's id (demo mode: a hand transcription). */
  reader?: string;
};

export type Frame = {
  id: string;
  no: number;
  kind: "photo" | "video";
  scene: string;
  formatId: string;
  ratio: [number, number];
  status: "developing" | "done" | "failed";
  position?: number | null;
  startedAt: number;
  url?: string;
  /** For a clip: the photo it was animated from. */
  still?: string;
  /** Shown faintly while the frame develops (the visitor's photo). */
  ghost?: string;
  parentId?: string;
  /** Best label check of its batch: the one Vitrine keeps (and animates in video mode). */
  kept?: boolean;
  cost?: number | null;
  estimate: number;
  fidelity?: Fidelity;
  read?: string[] | null;
  /** What read its label: the vision model's id (demo mode: a hand transcription). */
  reader?: string;
  checking?: boolean;
  /** What its label readings cost, all of them added up. */
  checkCost?: number | null;
  /** How many times its label was read (a re-read never replaces a verdict, see mergeReadings). */
  reads?: number;
  /** Why the last label check couldn't run (verdict "unverified"). */
  checkError?: string;
  /** The product as read when this frame was made; its label is what gets checked. */
  product?: Product;
  /** Clips: label checks along the timeline. */
  timeline?: ClipCheckPoint[];
  timelineState?: "grabbing" | "checking" | "done" | "failed";
  timelineError?: string;
  prompt: string;
  motion?: string;
  quality?: string;
  error?: string;
  /** Demo mode only: how this frame differs from a real model output. */
  note?: string;
};

export type Mode = "photo" | "video";

export type NoticeAction = { label: string; cost: number; run: () => void };

/** A message in the panel footer: an error, or a decision left to the visitor (each choice with its price). */
export type Notice = {
  text: string;
  code?: string;
  tone?: "error" | "info";
  actions?: NoticeAction[];
};

/** Frame number as shown everywhere: #01. */
export const no = (n: number) => `#${String(n).padStart(2, "0")}`;
