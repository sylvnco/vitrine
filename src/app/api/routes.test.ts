import { describe, expect, it } from "vitest";
import { POST as analyze } from "./analyze/route";
import { DELETE as cancelJob, GET as jobStatus, POST as submitJob } from "./jobs/route";
import { POST as verify } from "./verify/route";
import { EXAMPLE_PRODUCT } from "@/lib/example";
import { POST as openFolder } from "./open-folder/route";
import { isAllowedImageUrl, isLoopbackHost } from "@/lib/urls";

const post = (path: string, body: unknown) =>
  new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const STRANGER = "https://evil.example.com/any.jpg";

describe("image URL allow-list", () => {
  it("accepts fal.ai's CDN and refuses anything else", () => {
    expect(isAllowedImageUrl("https://v3b.fal.media/files/b/x.jpg")).toBe(true);
    expect(isAllowedImageUrl("https://fal.media/files/x.jpg")).toBe(true);
    expect(isAllowedImageUrl(STRANGER)).toBe(false);
    expect(isAllowedImageUrl("https://fal.media.evil.com/x.jpg")).toBe(false);
    expect(isAllowedImageUrl("http://v3b.fal.media/x.jpg")).toBe(false);
    expect(isAllowedImageUrl("not a url")).toBe(false);
  });

  it("accepts the app's own files only in demo mode", () => {
    const own = "http://localhost:3000/demo/honey-counter.jpg";
    expect(isAllowedImageUrl(own, { origin: "http://localhost:3000" })).toBe(false);
    expect(isAllowedImageUrl(own, { origin: "http://localhost:3000", demo: true })).toBe(true);
  });

  it("makes /api/verify answer 400 before any model call", async () => {
    const res = await verify(post("/api/verify", { imageUrl: STRANGER, category: "food", expected: ["Miel"] }));
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("bad_url");
  });

  it("makes /api/analyze answer 400", async () => {
    expect((await analyze(post("/api/analyze", { imageUrl: STRANGER }))).status).toBe(400);
  });

  it("makes /api/jobs refuse a foreign source photo", async () => {
    const res = await submitJob(
      post("/api/jobs", { kind: "image", sourceUrl: STRANGER, product: EXAMPLE_PRODUCT, sceneId: "counter", formatId: "4:5", count: 1 }),
    );
    expect(res.status).toBe(400);
  });
});

describe("request validation", () => {
  it("answers 400, not 500, to a malformed body", async () => {
    expect((await verify(post("/api/verify", { imageUrl: 42 }))).status).toBe(400);
  });

  it("refuses to poll or cancel an endpoint outside the allow-list", async () => {
    const q = "endpoint=someone%2Fexpensive-model&id=abc";
    expect((await jobStatus(new Request(`http://localhost/api/jobs?${q}`))).status).toBe(400);
    expect((await cancelJob(new Request(`http://localhost/api/jobs?${q}`, { method: "DELETE" }))).status).toBe(400);
  });
});

describe("open the Downloads folder", () => {
  const ask = (host: string, origin: string) =>
    openFolder(new Request(`http://${host}/api/open-folder`, { method: "POST", headers: { host, origin } }));

  it("knows a loopback host from any other", () => {
    for (const h of ["localhost", "127.0.0.1", "[::1]"]) expect(isLoopbackHost(h)).toBe(true);
    for (const h of ["192.168.1.20", "vitrine.example.com", "localhost.evil.com", "0.0.0.0"]) expect(isLoopbackHost(h)).toBe(false);
  });

  it("refuses a visitor who isn't at the server's machine", async () => {
    expect((await ask("192.168.1.20:3000", "http://192.168.1.20:3000")).status).toBe(403);
  });

  it("refuses a request sent by another website", async () => {
    expect((await ask("localhost:3000", "https://evil.example.com")).status).toBe(403);
  });
});
