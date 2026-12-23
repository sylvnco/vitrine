import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { publicOrigin } from "@/lib/fal-server";
import { isLoopbackHost } from "@/lib/urls";

const OPENER: Partial<Record<NodeJS.Platform, string>> = { darwin: "open", win32: "explorer", linux: "xdg-open" };

/**
 * Opens the Downloads folder in the file manager of the machine the server runs on.
 * That only makes sense when the visitor sits at that machine, so it is refused unless
 * the page was reached on localhost, and unless the page itself sent the request
 * (another website open in the same browser can't trigger it). Nothing from the
 * request reaches the command.
 */
export async function POST(request: Request) {
  const origin = publicOrigin(request);
  const sameOrigin = request.headers.get("origin") === origin;
  if (!isLoopbackHost(new URL(origin).hostname) || !sameOrigin) {
    return Response.json({ error: "The folder can only be opened when Vitrine runs on this computer." }, { status: 403 });
  }
  const opener = OPENER[process.platform];
  if (!opener) return Response.json({ error: "Can't open a folder on this system." }, { status: 501 });
  const folder = join(homedir(), "Downloads");
  return new Promise<Response>((resolve) => {
    execFile(opener, [folder], (error) => {
      // explorer.exe exits with 1 even when the window opened.
      if (error && process.platform !== "win32") {
        return resolve(Response.json({ error: `Couldn't open ${folder}.` }, { status: 500 }));
      }
      resolve(Response.json({ folder }));
    });
  });
}
