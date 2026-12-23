import { z } from "zod";
import { MODELS } from "@/lib/catalog";
import { assertImageUrls, errorResponse, falFor } from "@/lib/fal-server";
import { MOCK, mockAnalyze } from "@/lib/mock";
import { ANALYZE_PROMPT, ANALYZE_SYSTEM, parseJsonObject, ProductSchema, type Product } from "@/lib/prompts";

const Body = z.object({ imageUrl: z.url() });

type VisionOutput = { output: string; usage?: { cost?: number } };

/** Reads the product on the user's photo: name, description, exact label text. */
export async function POST(request: Request) {
  try {
    const { imageUrl } = Body.parse(await request.json());
    assertImageUrls(request, imageUrl);
    if (MOCK) {
      const demo = await mockAnalyze(imageUrl);
      return demo.ok
        ? Response.json({ product: demo.product, cost: demo.cost })
        : Response.json({ error: demo.error, code: demo.code }, { status: 422 });
    }
    const fal = falFor(request);
    let cost = 0;

    // LLMs occasionally answer off-format; one retry is cheaper than a confused user.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const { data } = await fal.subscribe(MODELS.vision, {
        input: {
          model: MODELS.visionLlm,
          system_prompt: ANALYZE_SYSTEM,
          prompt: ANALYZE_PROMPT,
          image_urls: [imageUrl],
          temperature: 0,
          reasoning: true,
        },
      });
      const out = data as VisionOutput;
      cost += out.usage?.cost ?? 0;
      let product: Product;
      try {
        product = ProductSchema.parse(parseJsonObject(out.output));
      } catch (parseError) {
        console.warn(`[analyze] attempt ${attempt}: unreadable answer`, String(parseError).slice(0, 300));
        continue;
      }
      return Response.json({ product, cost });
    }
    return Response.json({ error: "Couldn't read a product on this photo. Try a closer, sharper shot." }, { status: 422 });
  } catch (error) {
    return errorResponse(error);
  }
}
