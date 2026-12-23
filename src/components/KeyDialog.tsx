"use client";

import { useEffect, useRef, useState } from "react";
import { getStoredKey, setStoredKey } from "@/lib/client";

/** Lets a visitor use their own fal.ai key (kept in this browser only). */
export function KeyDialog({
  open,
  needed = false,
  onClose,
}: {
  open: boolean;
  /** Opened because a photo was refused for lack of a key: say so first. */
  needed?: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setValue(getStoredKey());
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-[min(440px,calc(100vw-2rem))] rounded-xl bg-print p-0 text-ink shadow-lift"
    >
      <form
        method="dialog"
        onSubmit={() => setStoredKey(value.trim())}
        className="p-5"
      >
        {needed && (
          <p role="alert" className="mb-4 rounded-lg bg-altered-tint px-3 py-2.5 text-[13px] leading-snug text-altered">
            A fal.ai key is needed to try Vitrine with a photo. Paste yours below, then add the photo again.
          </p>
        )}
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Your fal.ai key</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
          Generations are billed by fal.ai to this key. It stays in this browser and is sent only to this app&apos;s
          server with each request. Leave it empty to use the server&apos;s key.
        </p>
        <label className="mt-4 block">
          <span className="text-[12.5px] font-medium text-ink-soft">Key</span>
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="fal_…"
            autoComplete="off"
            spellCheck={false}
            className="mt-1 h-10 w-full rounded-lg border border-hair bg-print px-3 font-mono text-sm focus:border-accent"
          />
        </label>
        <p className="mt-2 text-[12.5px] text-ink-faint">
          Get one at{" "}
          <a href="https://fal.ai/dashboard/keys" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-accent">
            fal.ai/dashboard/keys
          </a>
          .
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="h-10 rounded-lg px-4 text-sm font-medium text-ink-soft hover:bg-ground"
          >
            Cancel
          </button>
          <button type="submit" className="h-10 rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover">
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}
