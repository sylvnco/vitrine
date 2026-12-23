import { z } from "zod";
import {
  FORMATS,
  MODELS,
  MOTIONS,
  QUEUE_ENDPOINTS,
  type QueueEndpoint,
  SCENES,
  VIDEO_QUALITIES,
  VIDEO_SECONDS,
} from "@/lib/catalog";
import { assertImageUrls, errorResponse, falFor, publicOrigin } from "@/lib/fal-server";
import { MOCK, mockStatus, mockSubmit } from "@/lib/mock";
import { ProductSchema, buildImagePrompt, buildVideoPrompt } from "@/lib/prompts";

const ImageJob = z.object({
  kind: z.literal("image"),
  sourceUrl: z.url(),
  product: ProductSchema,
  sceneId: z.string(),
  customScene: z.string().trim().max(400).optional(),
  formatId: z.string(),
  count: z.number().int().min(1).max(4),
});

const VideoJob = z.object({
  kind: z.literal("video"),
  imageUrl: z.url(),
  product: ProductSchema,
  motionId: z.string(),
  quality: z.enum(["draft", "final"]),
  formatId: z.string(),
});

const Body = z.discriminatedUnion("kind", [ImageJob, VideoJob]);

/** Puts a generation in fal.ai's queue and returns its id; the browser polls GET. */
export async function POST(request: Request) {
  try {
    const body = Body.parse(await request.json());
    assertImageUrls(request, body.kind === "image" ? body.sourceUrl : body.imageUrl);
    const format = FORMATS.find((f) => f.id === body.formatId);
    if (!format) return Response.json({ error: "Unknown format." }, { status: 400 });

    if (body.kind === "image") {
      const scene = SCENES.find((s) => s.id === body.sceneId);
      const scenePrompt = body.customScene || scene?.prompt;
      if (!scenePrompt) return Response.json({ error: "Unknown scene." }, { status: 400 });
      const prompt = buildImagePrompt(body.product, scenePrompt, format.ratio);
      if (MOCK) return Response.json({ ...mockSubmit("image", body.count, MODELS.image), prompt });
      const fal = falFor(request);
      const { request_id } = await fal.queue.submit(MODELS.image, {
        input: {
          prompt,
          image_urls: [body.sourceUrl],
          num_images: body.count,
          aspect_ratio: format.ratio,
          resolution: "2K",
          output_format: "jpeg",
          thinking_level: "high",
        },
      });
      return Response.json({ endpoint: MODELS.image, requestId: request_id, prompt });
    }

    const motion = MOTIONS.find((m) => m.id === body.motionId);
    const quality = VIDEO_QUALITIES.find((q) => q.id === body.quality)!;
    if (!motion) return Response.json({ error: "Unknown motion." }, { status: 400 });
    const withSound = quality.id === "final";
    const prompt = buildVideoPrompt(body.product, motion.prompt, withSound);
    const input =
      quality.id === "draft"
        ? { prompt, image_url: body.imageUrl, resolution: "768p", duration: VIDEO_SECONDS }
        : {
            prompt,
            image_url: body.imageUrl,
            resolution: "720p",
            duration: String(VIDEO_SECONDS),
            aspect_ratio: "auto",
            generate_audio: true,
            codec: "H264",
          };
    if (MOCK) return Response.json({ ...mockSubmit("video", 1, quality.endpoint, body.imageUrl), prompt });
    const { request_id } = await falFor(request).queue.submit(quality.endpoint, { input });
    return Response.json({ endpoint: quality.endpoint, requestId: request_id, prompt });
  } catch (error) {
    return errorResponse(error);
  }
}

function jobParams(request: Request): { endpoint: QueueEndpoint; requestId: string } | null {
  const params = new URL(request.url).searchParams;
  const endpoint = params.get("endpoint") ?? "";
  const requestId = params.get("id") ?? "";
  if (!QUEUE_ENDPOINTS.includes(endpoint as QueueEndpoint) || !requestId) return null;
  return { endpoint: endpoint as QueueEndpoint, requestId };
}

type ImageResult = { images: { url: string; width?: number; height?: number }[]; usage?: { cost?: number } };
type VideoResult = { video: { url: string } };

/** Status of a queued generation; returns the output once it is done. */
export async function GET(request: Request) {
  try {
    const job = jobParams(request);
    if (!job) return Response.json({ error: "Unknown job." }, { status: 400 });
    const { endpoint, requestId } = job;
    if (MOCK && requestId.startsWith("mock-")) return Response.json(mockStatus(requestId, publicOrigin(request)));
    const fal = falFor(request);
    const status = await fal.queue.status(endpoint, { requestId, logs: false });

    if (status.status !== "COMPLETED") {
      const position = status.status === "IN_QUEUE" ? status.queue_position : null;
      return Response.json({ state: status.status === "IN_QUEUE" ? "queued" : "running", position });
    }

    const { data } = await fal.queue.result(endpoint, { requestId });
    if (endpoint === MODELS.image) {
      const r = data as ImageResult;
      return Response.json({
        state: "done",
        images: r.images.map((i) => ({ url: i.url, width: i.width ?? null, height: i.height ?? null })),
        cost: r.usage?.cost ?? null,
      });
    }
    return Response.json({ state: "done", video: { url: (data as VideoResult).video.url } });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Cancels a queued generation (the visitor removed the photo). fal.ai only cancels
 * jobs still waiting in the queue; one already running finishes and is billed.
 */
export async function DELETE(request: Request) {
  try {
    const job = jobParams(request);
    if (!job) return Response.json({ error: "Unknown job." }, { status: 400 });
    if (MOCK && job.requestId.startsWith("mock-")) return Response.json({ cancelled: true });
    await falFor(request).queue.cancel(job.endpoint, { requestId: job.requestId });
    return Response.json({ cancelled: true });
  } catch (error) {
    return errorResponse(error);
  }
}
