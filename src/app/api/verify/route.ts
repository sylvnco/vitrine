import { z } from "zod";
import { MODELS } from "@/lib/catalog";
import { assertImageUrls, errorResponse, falFor } from "@/lib/fal-server";
import { MOCK, mockCheck } from "@/lib/mock";
import { checkFidelity } from "@/lib/fidelity";
import { ANALYZE_SYSTEM, READ_TEXT_PROMPT, categoryOf } from "@/lib/prompts";
import { readAndCheck, type VisionAnswer } from "@/lib/reading";

/**
 * No product name, no description: the reader only learns the product's category
 * (from a fixed list), so nothing it is expected to read can leak into its prompt.
 */
const Body = z.object({
  imageUrl: z.url(),
  category: z.string().max(40).default("other"),
  expected: z.array(z.string().max(200)).max(40),
});

/**
 * Reads the label on a generated image (without telling the model what it should
 * say) and compares it, in code, with the label read on the original photo.
 * An off-format answer is retried once, then reported as "unverified".
 */
export async function POST(request: Request) {
  try {
    const { imageUrl, category, expected } = Body.parse(await request.json());
    assertImageUrls(request, imageUrl);
    if (expected.length === 0) return Response.json({ fidelity: checkFidelity([], []), read: [], cost: 0 });

    if (MOCK) return Response.json(await mockCheck(imageUrl, expected));
    const ask = async () => {
      const { data } = await falFor(request).subscribe(MODELS.vision, {
        input: {
          model: MODELS.visionLlm,
          system_prompt: ANALYZE_SYSTEM,
          prompt: READ_TEXT_PROMPT(categoryOf(category)),
          image_urls: [imageUrl],
          temperature: 0,
          reasoning: true,
        },
      });
      return data as VisionAnswer;
    };
    return Response.json({ ...(await readAndCheck(ask, expected)), reader: MODELS.visionLlm });
  } catch (error) {
    return errorResponse(error);
  }
}
