import { describe, expect, it } from "vitest";
import { PollError, pollJob } from "./poll";

type Done = { state: "done"; url: string };
type Status = Done | { state: "queued" | "running"; position: number | null };

/** A fake clock: sleeping advances time instantly. */
function clock() {
  let t = 0;
  return {
    now: () => t,
    sleep: async (ms: number, signal?: AbortSignal) => {
      if (signal?.aborted) throw signal.reason;
      t += ms;
    },
  };
}

const netError = () => Object.assign(new Error("Can't reach the server."), { status: 0 });

describe("pollJob", () => {
  it("rides out two network errors and resolves", async () => {
    const answers: (() => Status)[] = [
      () => ({ state: "running", position: null }),
      () => {
        throw netError();
      },
      () => {
        throw netError();
      },
      () => ({ state: "done", url: "x" }),
    ];
    let calls = 0;
    const c = clock();
    const done = await pollJob<Done>(async () => answers[calls++](), { requestId: "r1", timeoutMs: 60_000, ...c });
    expect(done).toEqual({ state: "done", url: "x" });
    expect(calls).toBe(4);
  });

  it("gives up after too many consecutive errors", async () => {
    const c = clock();
    await expect(
      pollJob<Done>(
        async () => {
          throw netError();
        },
        { requestId: "r2", timeoutMs: 60_000, retries: 3, ...c },
      ),
    ).rejects.toThrow("Can't reach the server.");
  });

  it("does not retry a non-transient error (bad key, unknown job)", async () => {
    let calls = 0;
    const c = clock();
    await expect(
      pollJob<Done>(
        async () => {
          calls++;
          throw Object.assign(new Error("fal.ai refused the key."), { status: 401 });
        },
        { requestId: "r3", timeoutMs: 60_000, ...c },
      ),
    ).rejects.toThrow("refused");
    expect(calls).toBe(1);
  });

  it("stops with a typed timeout that keeps the job id", async () => {
    const c = clock();
    const error = await pollJob<Done>(async () => ({ state: "queued", position: 3 }), {
      requestId: "req-42",
      timeoutMs: 240_000,
      ...c,
    }).catch((e) => e);
    expect(error).toBeInstanceOf(PollError);
    expect(error.code).toBe("timeout");
    expect(error.message).toContain("req-42");
  });

  it("stops calling once aborted", async () => {
    const controller = new AbortController();
    let calls = 0;
    const c = clock();
    const error = await pollJob<Done>(
      async () => {
        calls++;
        if (calls === 2) controller.abort();
        return { state: "running", position: null };
      },
      { requestId: "r5", timeoutMs: 60_000, signal: controller.signal, ...c },
    ).catch((e) => e);
    expect(error).toBeInstanceOf(PollError);
    expect(error.code).toBe("aborted");
    expect(calls).toBe(2);
  });

  it("reports the queue position while waiting", async () => {
    const positions: (number | null)[] = [];
    const answers: Status[] = [
      { state: "queued", position: 2 },
      { state: "queued", position: 1 },
      { state: "running", position: null },
      { state: "done", url: "y" },
    ];
    const c = clock();
    await pollJob<Done>(async () => answers.shift()!, {
      requestId: "r6",
      timeoutMs: 60_000,
      onTick: (p) => positions.push(p),
      ...c,
    });
    expect(positions).toEqual([2, 1, null]);
  });
});
