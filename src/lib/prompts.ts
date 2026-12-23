import { z } from "zod";

/** What the vision model reads from the user's photo. Lenient on types LLMs get wrong. */
const looseBool = z.union([z.boolean(), z.string()]).transform((v) => v === true || v === "true");
const looseList = z
  .union([z.array(z.string()), z.string()])
  .transform((v) => (Array.isArray(v) ? v : v ? [v] : []));

export const ProductSchema = z.object({
  name: z.string().min(1),
  category: z.string().catch("other"),
  description: z.string().min(1),
  visibleText: looseList.catch([]),
  colors: looseList.catch([]),
  transparent: looseBool.catch(false),
});
export type Product = z.infer<typeof ProductSchema>;

export const ANALYZE_SYSTEM =
  "You are a product photographer's assistant. You answer with one JSON object only, no markdown fences, no comments.";

export const ANALYZE_PROMPT = `Look at the main product in this photo and return this JSON object:
{
  "name": "short product name, as a shopper would say it",
  "category": "one of: food, drink, cosmetics, fashion, home, tech, other",
  "description": "one precise English paragraph describing ONLY the product (shape, proportions, material, colours, finish, cap or lid, label layout and graphics) so an image model can reproduce it exactly. Ignore the background.",
  "visibleText": ["every distinct line of text printed on the product, exactly as written, with accents and case, one array entry per printed line"],
  "colors": ["three dominant product colours as #rrggbb"],
  "transparent": "true if the product is made of glass or clear plastic, else false"
}`;

export const CATEGORIES = ["food", "drink", "cosmetics", "fashion", "home", "tech", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

const KIND: Record<Category, string> = {
  food: "food product",
  drink: "drink",
  cosmetics: "cosmetics product",
  fashion: "fashion item",
  home: "home product",
  tech: "tech product",
  other: "product",
};

/** The category as read, or "other" if the model said something outside the list. */
export const categoryOf = (value: string): Category =>
  (CATEGORIES as readonly string[]).includes(value) ? (value as Category) : "other";

/**
 * Asked of every generated image. Blind on purpose: it gets only the product's
 * category from a fixed list, never its name, description or label text, so it
 * can't echo back what it is expected to read.
 */
export const READ_TEXT_PROMPT = (category: Category) =>
  `This image shows one ${KIND[category]} as the main subject. Transcribe every line of text printed on that main item, exactly as it appears in the image, letter by letter, including mistakes, accents and case. Ignore text on the background and on other objects. Do not correct or guess words you cannot read; skip them. Return JSON: {"lines": ["..."]}`;

/** Pulls the first JSON object out of an LLM answer, fences or prose around it included. */
export function parseJsonObject(raw: string): unknown {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("The model did not return JSON.");
  return JSON.parse(raw.slice(start, end + 1));
}

export function buildImagePrompt(product: Product, scenePrompt: string, ratio: string): string {
  const text = product.visibleText.length
    ? `Its printed text reads, line by line: ${product.visibleText.map((t) => `"${t}"`).join(", ")}. Keep every word identical, sharp, correctly spelled and in the same place; do not add, remove or invent any text or logo.`
    : "Do not add any text or logo to it.";
  const glass = product.transparent
    ? " It is transparent: keep realistic refraction, reflections and the true colour of its contents."
    : "";
  return [
    `The reference image shows one real product: ${product.name}. ${product.description} ${text}${glass} Reproduce this exact product with the same shape, proportions, colours and materials. Ignore the background of the reference photo entirely.`,
    `Scene: ${scenePrompt}`,
    `Style: authentic commercial photograph shot on a full-frame camera with a 50mm lens at f/2, natural light, true-to-life colours, believable scale for this product, no text overlay, no watermark. Composition ${ratio}, the product large in frame with its front facing the camera and fully readable.`,
  ].join("\n\n");
}

export function buildVideoPrompt(product: Product, motionPrompt: string, withSound: boolean): string {
  return [
    `Handheld smartphone footage in a real shop, single continuous take, no cuts, real-time speed, natural slight hand shake and realistic autofocus. ${motionPrompt}`,
    `The ${product.name} keeps its exact shape and stays rigid; its label stays sharp, readable and unchanged from the first frame to the last. No added text, captions or logos.`,
    withSound ? "Audio: quiet shop ambience only, no music, no voice." : "",
  ]
    .filter(Boolean)
    .join(" ");
}
