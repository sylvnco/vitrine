/**
 * Everything the user can pick, and the models behind it.
 * Prices are fal.ai list prices (December 2026); the image model reports its
 * real cost in `usage.cost`, video costs are estimated from these numbers.
 */

export const MODELS = {
  vision: "openrouter/router/vision",
  visionLlm: "google/gemini-3.8-flash",
  image: "google/nano-banana-3/edit",
  videoDraft: "heygen/heygen-video/image-to-video",
  videoFinal: "bytedance/seedance-2.6/flash/image-to-video",
} as const;

/** Endpoints the browser may poll through /api/jobs. Anything else is refused. */
export const QUEUE_ENDPOINTS = [MODELS.image, MODELS.videoDraft, MODELS.videoFinal] as const;
export type QueueEndpoint = (typeof QUEUE_ENDPOINTS)[number];

export type Scene = {
  id: string;
  name: string;
  /** One line shown under the name. */
  line: string;
  /** What the camera sees around the product. Written for the image model. */
  prompt: string;
};

export const SCENES: Scene[] = [
  {
    id: "counter",
    name: "Shop counter",
    line: "Oak counter, shelves softly blurred behind",
    prompt:
      "The product stands on a worn oak counter inside a small independent shop. Behind it, strongly blurred, wooden shelves of goods and a couple of warm pendant lights. Soft daylight from a window on the left.",
  },
  {
    id: "shelf",
    name: "On the shelf",
    line: "Eye level, among plain unbranded goods",
    prompt:
      "The product sits at eye level on a retail shelf in a well-kept boutique, front facing the camera, with two or three plain unbranded neighbouring items slightly out of focus on each side. Even, flattering shop lighting.",
  },
  {
    id: "hand",
    name: "In hand",
    line: "First-person, held up in the shop",
    prompt:
      "First-person view: a natural hand holds the product up at chest height inside the shop, as if showing a new arrival. Relaxed grip, five fingers, fingers never cover the front label or logo. Shop interior blurred behind.",
  },
  {
    id: "studio",
    name: "Studio packshot",
    line: "Seamless paper, soft box light",
    prompt:
      "Professional e-commerce packshot: the product on a seamless warm light-grey paper sweep, lit by a large soft box from the upper left with a gentle fill, a soft natural contact shadow under it. Nothing else in frame.",
  },
  {
    id: "market",
    name: "Market stall",
    line: "Wooden crate, morning light outdoors",
    prompt:
      "The product stands on an upturned wooden crate at an open-air morning market stall, a striped awning edge at the top of frame, other stalls and passers-by far behind in a creamy blur. Low golden morning sun.",
  },
  {
    id: "window",
    name: "Shop window",
    line: "Window display at dusk, warm glow",
    prompt:
      "The product is displayed in a shop window at dusk, seen from the street through the glass, on a small display riser. Warm interior light behind it, faint realistic reflections of the street on the glass that do not hide the product.",
  },
  {
    id: "table",
    name: "Table setting",
    line: "Styled tabletop with fitting props",
    prompt:
      "A styled lifestyle tabletop that suits this product's use: two or three complementary props, plain and unbranded, arranged around it on a natural wood or linen surface. The product is the clear hero, props stay secondary and slightly out of focus.",
  },
  {
    id: "gift",
    name: "Gift box",
    line: "Kraft box, tissue paper, ribbon",
    prompt:
      "The product nestles in an open kraft gift box with crumpled off-white tissue paper and a loose linen ribbon, on a wooden table, shot from a three-quarter top angle. Cosy, warm, giftable.",
  },
];

export type Format = { id: string; name: string; use: string; ratio: string; w: number; h: number };

export const FORMATS: Format[] = [
  { id: "9:16", name: "Story", use: "Reels, TikTok, Stories", ratio: "9:16", w: 9, h: 16 },
  { id: "4:5", name: "Feed", use: "Instagram feed", ratio: "4:5", w: 4, h: 5 },
  { id: "1:1", name: "Square", use: "Product page", ratio: "1:1", w: 1, h: 1 },
  { id: "16:9", name: "Wide", use: "Banner, YouTube", ratio: "16:9", w: 16, h: 9 },
];

export type Motion = { id: string; name: string; line: string; prompt: string };

export const MOTIONS: Motion[] = [
  {
    id: "push",
    name: "Push in",
    line: "Slow handheld move toward the label",
    prompt:
      "The phone starts slightly back and slowly pushes in toward the product, drifting a little to the right, and ends on a close-up of the front label. The product never moves and is never touched.",
  },
  {
    id: "orbit",
    name: "Orbit",
    line: "Small arc, light travels across it",
    prompt:
      "The phone moves in a slow, small arc of about 20 degrees around the product, keeping it centred. Light glints travel across its surface. The product never moves and is never touched.",
  },
  {
    id: "reveal",
    name: "Focus pull",
    line: "From the foreground blur to sharp",
    prompt:
      "Static framing. The shot opens with the focus on the foreground and slowly racks focus onto the product, which becomes perfectly sharp and stays sharp. Subtle ambient life in the background.",
  },
  {
    id: "turn",
    name: "Hand turn",
    line: "A hand turns it to catch the light",
    prompt:
      "A natural hand gently turns the product a few degrees left then right to catch the light, keeping a relaxed grip that never covers the front label, then sets it back down. Five fingers, no other person.",
  },
];

export type VideoQuality = {
  id: "draft" | "final";
  name: string;
  line: string;
  endpoint: QueueEndpoint;
};

export const VIDEO_QUALITIES: VideoQuality[] = [
  { id: "draft", name: "Draft", line: "HeyGen · 768p · silent", endpoint: MODELS.videoDraft },
  { id: "final", name: "Final", line: "Seedance 2.6 Flash · 720p · ambient sound", endpoint: MODELS.videoFinal },
];

export const VIDEO_SECONDS = 5;

/** Estimated cost in USD of a 5 s clip at the given format. */
export function estimateVideoCost(quality: VideoQuality["id"], format: Format): number {
  if (quality === "draft") return 0.035 * VIDEO_SECONDS;
  // Seedance bills tokens: width × height × seconds × 24 / 1024, at $0.0094 per 1000 tokens.
  const short = 720;
  const long = Math.round((short * Math.max(format.w, format.h)) / Math.min(format.w, format.h));
  const tokens = (short * long * VIDEO_SECONDS * 24) / 1024;
  return (tokens / 1000) * 0.0094;
}

/**
 * The only prices in the app. Image and check figures are what the API reported
 * (`usage.cost`) on the recorded example run (demo/run.json); the clip is computed
 * from list prices above, because the video endpoints don't report a cost.
 */
export const IMAGE_COST_ESTIMATE = 0.085;
export const CHECK_COST_ESTIMATE = 0.0045;
/** Instants of a clip that get a label check (0, 1.25, 2.5, 3.75 and ~5 s). */
export const CLIP_CHECK_FRAMES = 5;

/** What one click of the main button should cost: photos, their checks, and the clip with its checks. */
export function estimateDevelop(s: {
  mode: "photo" | "video";
  count: number;
  quality: VideoQuality["id"];
  format: Format;
}): number {
  const photos = s.count * (IMAGE_COST_ESTIMATE + CHECK_COST_ESTIMATE);
  return s.mode === "photo" ? photos : photos + estimateClip(s.quality, s.format);
}

/**
 * The words on the main button and on the "develop more" offer. Both use the same
 * price (estimateDevelop), so both say "film" exactly when that price includes a clip.
 */
export function developLabel(s: { mode: "photo" | "video"; count: number }, more = false): string {
  const n = s.count;
  if (s.mode === "photo") return more ? `Develop ${n} more` : `Develop ${n} photo${n > 1 ? "s" : ""}`;
  if (n > 1) return more ? `Develop ${n} more, film the best` : `Develop ${n} photos, film the best`;
  return more ? "Develop 1 more, film it" : "Make the clip";
}

/** A clip and the label checks of its five checked instants. */
export function estimateClip(quality: VideoQuality["id"], format: Format): number {
  return estimateVideoCost(quality, format) + CLIP_CHECK_FRAMES * CHECK_COST_ESTIMATE;
}
