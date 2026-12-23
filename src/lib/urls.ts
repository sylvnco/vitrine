/**
 * Which image URLs the server agrees to pass to a model. Without this, anyone could
 * point /api/analyze or /api/verify at any image and spend the server's fal.ai key.
 * Allowed: fal.ai's own CDN (where /api/upload and the models put files), plus, in
 * demo mode only, the app's own origin (the recorded example files).
 */
const FAL_HOSTS = ["fal.media"];

export function isAllowedImageUrl(value: string, opts: { origin?: string; demo?: boolean } = {}): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (opts.demo) {
    if (opts.origin && url.origin === opts.origin) return true;
    if (url.hostname === "example.invalid") return true;
  }
  if (url.protocol !== "https:") return false;
  return FAL_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
}

/** localhost, 127.x.x.x or [::1]: the visitor is at the machine the server runs on. */
export function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "[::1]" || hostname === "::1" || /^127(\.\d{1,3}){3}$/.test(hostname);
}
