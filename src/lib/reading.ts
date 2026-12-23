import { z } from "zod";
import { checkFidelity, unverified, type Fidelity } from "./fidelity";
import { parseJsonObject } from "./prompts";

const Lines = z.object({
  lines: z.union([z.array(z.string()), z.string()]).transform((v) => (Array.isArray(v) ? v : [v])),
});

/**
 * Parses the vision model's answer to READ_TEXT_PROMPT. Returns null when the answer
 * is off-format: that is a failed reading, not an empty label.
 */
export function readLabel(output: string | undefined | null): string[] | null {
  if (!output) return null;
  try {
    const parsed = Lines.safeParse(parseJsonObject(output));
    return parsed.success ? parsed.data.lines.map((l) => l.trim()).filter(Boolean) : null;
  } catch {
    return null;
  }
}

export type VisionAnswer = { output: string; usage?: { cost?: number } };

/**
 * Asks for a reading, retrying once on an off-format answer. Costs add up across
 * attempts. If no attempt parses, the verdict is "unverified", never "altered".
 */
export async function readAndCheck(
  ask: () => Promise<VisionAnswer>,
  expected: string[],
): Promise<{ fidelity: Fidelity; read: string[] | null; cost: number | null }> {
  let cost: number | null = null;
  let last = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const answer = await ask();
    if (answer.usage?.cost != null) cost = (cost ?? 0) + answer.usage.cost;
    const read = readLabel(answer.output);
    if (read) return { fidelity: checkFidelity(expected, read), read, cost };
    last = answer.output ?? "";
  }
  return { fidelity: unverified(offFormatReason(last)), read: null, cost };
}

/** "the model answered “Sorry, I can't…”": what came back instead of a reading, shortened. */
function offFormatReason(output: string): string {
  const text = output.replace(/\s+/g, " ").trim();
  if (!text) return "the model returned an empty answer";
  return `the model answered “${text.length > 90 ? `${text.slice(0, 90).trimEnd()}…` : text}”`;
}
