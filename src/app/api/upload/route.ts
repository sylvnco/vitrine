import { errorResponse, falFor } from "@/lib/fal-server";
import { MOCK, mockUpload } from "@/lib/mock";

const MAX_BYTES = 12 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Receives the (already resized) photo and stores it on fal.ai's CDN. */
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) return Response.json({ error: "No photo received." }, { status: 400 });
    if (!TYPES.includes(file.type)) return Response.json({ error: "Use a JPEG, PNG or WebP photo." }, { status: 415 });
    if (file.size > MAX_BYTES) return Response.json({ error: "Photo is over 12 MB." }, { status: 413 });

    if (MOCK) return Response.json(await mockUpload(file instanceof File ? file.name : undefined));
    const url = await falFor(request).storage.upload(file);
    return Response.json({ url });
  } catch (error) {
    return errorResponse(error);
  }
}
