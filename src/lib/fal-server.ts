import "server-only";
import { ApiError, createFalClient, type FalClient } from "@fal-ai/client";
import { z } from "zod";
import { MOCK } from "./mock";
import { isAllowedImageUrl } from "./urls";

/**
 * One fal client per request. The key comes from the visitor (header set by the
 * "Your fal key" setting, for public demos) or from FAL_KEY on the server.
 */
export function falFor(request: Request): FalClient {
  const key = request.headers.get("x-fal-key")?.trim() || process.env.FAL_KEY;
  if (!key) throw new MissingKeyError();
  return createFalClient({ credentials: key });
}

class MissingKeyError extends Error {
  constructor() {
    super("No fal.ai key. Add FAL_KEY to .env.local, or paste your own key in Settings.");
  }
}

class ForbiddenUrlError extends Error {
  constructor() {
    super("This image isn't hosted on fal.ai. Upload it through Vitrine first.");
  }
}

/**
 * The origin the visitor actually used. `request.url` carries the bound address
 * (e.g. http://0.0.0.0:3000 behind `next start -H 0.0.0.0`), not the one the phone typed.
 */
export function publicOrigin(request: Request): string {
  const fallback = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? fallback.host;
  const proto = request.headers.get("x-forwarded-proto") ?? fallback.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** Refuses image URLs outside fal.ai's CDN (and, in demo mode, the app's own files). */
export function assertImageUrls(request: Request, ...urls: string[]) {
  const origin = publicOrigin(request);
  if (!urls.every((u) => isAllowedImageUrl(u, { origin, demo: MOCK }))) throw new ForbiddenUrlError();
}

/** Turns any thrown error into a JSON response with a message a person can act on. */
export function errorResponse(error: unknown): Response {
  if (error instanceof z.ZodError) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (error instanceof ForbiddenUrlError) {
    return Response.json({ error: error.message, code: "bad_url" }, { status: 400 });
  }
  if (error instanceof MissingKeyError) {
    return Response.json({ error: error.message, code: "missing_key" }, { status: 401 });
  }
  if (error instanceof ApiError) {
    const status = error.status;
    if (status === 402 || /balance|credit|exhausted/i.test(JSON.stringify(error.body ?? ""))) {
      return Response.json({ error: "Your fal.ai balance is empty. Top it up at fal.ai/dashboard/billing.", code: "no_credit" }, { status: 402 });
    }
    if (status === 401 || status === 403) {
      return Response.json({ error: "fal.ai refused the key. Check it in Settings.", code: "bad_key" }, { status: 401 });
    }
    const detail = (error.body as { detail?: unknown })?.detail;
    const message = typeof detail === "string" ? detail : Array.isArray(detail) ? detail.map((d) => d?.msg).join("; ") : error.message;
    return Response.json({ error: `fal.ai: ${message}` }, { status: status >= 500 ? 502 : 400 });
  }
  const message = error instanceof Error ? error.message : "Unexpected error";
  return Response.json({ error: message }, { status: 500 });
}
