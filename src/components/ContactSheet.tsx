"use client";

import { useState, useSyncExternalStore } from "react";
import { Film, FolderOpen } from "lucide-react";
import { api } from "@/lib/client";
import { isLoopbackHost } from "@/lib/urls";
import { ExampleBoard } from "./ExampleBoard";
import { Loupe, type LoupeActions } from "./Loupe";
import { KeptBadge, Media } from "./Media";
import { VerdictChip } from "./ProofList";
import { no, type Frame, type Source } from "./types";

type Props = LoupeActions & {
  frames: Frame[];
  selectedId: string | null;
  source: Source | null;
};

/** The right-hand side: the worked example until something is developed, then the loupe and every frame. */
export function ContactSheet({ frames, selectedId, source, ...actions }: Props) {
  const selected = frames.find((f) => f.id === selectedId) ?? frames[0];

  if (frames.length === 0) return <ExampleBoard />;

  return (
    <section id="sheet" className="min-w-0 scroll-mt-16 px-4 py-6 sm:px-6 lg:px-8" aria-label="Results">
      {selected && (
        <Loupe
          key={selected.id}
          frame={selected}
          parent={frames.find((f) => f.id === selected.parentId)}
          source={source}
          {...actions}
        />
      )}

      <div className="mt-10 flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Results</h2>
        <div className="flex items-center gap-3">
          <p className="tabular font-mono text-xs text-ink-faint">
            {frames.length} frame{frames.length > 1 ? "s" : ""}
          </p>
          <OpenFolderButton />
        </div>
      </div>
      <ul aria-label="Frames" className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
        {frames.map((f) => (
          <li key={f.id}>
            <Thumb frame={f} active={f.id === selected?.id} onClick={() => actions.onSelect(f.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

const noSubscription = () => () => {};

/**
 * Opens the Downloads folder, where the browser saves what "Download" fetches. Shown only
 * when Vitrine runs on this computer: a server elsewhere can't open a folder here.
 */
function OpenFolderButton() {
  const local = useSyncExternalStore(noSubscription, () => isLoopbackHost(window.location.hostname), () => false);
  const [error, setError] = useState<string | null>(null);
  if (!local) return null;
  return (
    <>
      {error && (
        <span role="alert" className="text-[12px] text-altered">
          {error}
        </span>
      )}
      <button
        type="button"
        onClick={() => {
          setError(null);
          api.openFolder().catch((e: unknown) => setError(e instanceof Error ? e.message : "Couldn't open the folder."));
        }}
        title="Where your browser saves downloaded photos and clips"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hair-strong bg-print px-2.5 text-[12.5px] font-medium text-ink transition-colors hover:border-ink-soft"
      >
        <FolderOpen className="size-3.5" aria-hidden /> Open Downloads folder
      </button>
    </>
  );
}

function Thumb({ frame, active, onClick }: { frame: Frame; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active || undefined}
      className="group block w-full rounded-lg bg-print p-1.5 text-left shadow-print transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift aria-current:ring-2 aria-current:ring-accent"
    >
      {/* Named by its visible text (#01, Clip, Kept, verdict), plus what the picture shows. */}
      <span className="sr-only">
        {frame.kind === "video" ? "Clip" : "Photo"} {no(frame.no)}, {frame.scene}
        {frame.kept ? ", kept" : ""}.{" "}
      </span>
      <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-ground" aria-hidden>
        <Media frame={frame} />
        <span className="absolute top-1.5 left-1.5 flex gap-1">
          {frame.kind === "video" && (
            <span className="inline-flex items-center gap-1 rounded bg-ink/80 px-1.5 py-0.5 text-[11px] font-medium text-print">
              <Film className="size-3" aria-hidden /> Clip
            </span>
          )}
          {frame.kept && <KeptBadge />}
        </span>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5">
        <span className="tabular font-mono text-[11px] text-ink-faint" aria-hidden>
          {no(frame.no)}
        </span>
        <VerdictChip frame={frame} />
      </div>
    </button>
  );
}
