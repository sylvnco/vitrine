"use client";

import Link from "next/link";
import { KeyRound } from "lucide-react";
import { usd } from "@/lib/client";
import { ContactSheet } from "./ContactSheet";
import { KeyDialog } from "./KeyDialog";
import { SetPanel } from "./SetPanel";
import { useStudio } from "./useStudio";

export function Studio({ demo }: { demo: boolean }) {
  const {
    source,
    frames,
    selectedId,
    setSelectedId,
    notice,
    spent,
    keyOpen,
    keyNeeded,
    setKeyOpen,
    busyStep,
    settings,
    setSettings,
    hasKey,
    estimate,
    loadPhoto,
    tryExample,
    clearSource,
    editProduct,
    develop,
    animate,
    retryCheck,
    retryPoint,
  } = useStudio();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-hair bg-ground/90 px-4 backdrop-blur-md sm:gap-4 sm:px-6">
        <Wordmark />
        {demo ? (
          <p className="rounded-full border border-hair-strong px-2.5 py-0.5 text-[12px] text-ink-soft" title="VITRINE_MOCK=1: every request replays demo/run.json">
            Demo<span className="hidden sm:inline"> · replays a recorded run, nothing is billed</span>
          </p>
        ) : (
          <p className="hidden text-sm text-ink-faint md:block">Phone photo in, shop-ready visual out.</p>
        )}
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <p
            className="tabular mr-1 font-mono text-xs text-ink-faint"
            title="Reported by fal.ai when the API returns a cost; clips and missing figures are estimates."
          >
            <span className="sr-only sm:not-sr-only">Session </span>
            {usd(spent.real + spent.estimated)}
            {spent.estimated > 0 && <span className="sr-only sm:not-sr-only"> · incl. ~{usd(spent.estimated)} est.</span>}          </p>
          <button
            type="button"
            onClick={() => setKeyOpen(true)}
            className="inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-sm text-ink-soft transition-colors hover:bg-ground-deep hover:text-ink sm:px-3"
          >
            <KeyRound className="size-4" aria-hidden />
            <span className="sr-only sm:not-sr-only">{hasKey ? "Your fal key" : "fal key"}</span>
          </button>
          <a
            href="https://github.com/sylvnco/vitrine"
            className="inline-flex size-9 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-ground-deep hover:text-ink"
            aria-label="Source code on GitHub"
          >
            <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
          </a>
        </div>
      </header>

      <main className="grid flex-1 lg:grid-cols-[420px_minmax(0,1fr)]">
        <SetPanel
          source={source}
          settings={settings}
          onSettings={setSettings}
          onPhoto={loadPhoto}
          onExample={tryExample}
          onClear={clearSource}
          onEditProduct={editProduct}
          onDevelop={develop}
          busyStep={busyStep}
          estimate={estimate}
          notice={notice}
          onOpenKey={() => setKeyOpen(true)}
          demo={demo}
        />
        <ContactSheet
          frames={frames}
          selectedId={selectedId}
          onSelect={setSelectedId}
          source={source}
          onAnimate={animate}
          onRetryCheck={retryCheck}
          onRetryPoint={retryPoint}
        />
      </main>

      <KeyDialog open={keyOpen} needed={keyNeeded} onClose={() => setKeyOpen(false)} />
    </div>
  );
}

function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-md font-semibold tracking-[-0.02em]">
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <rect x="2.5" y="4.5" width="19" height="16" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M2.5 9h19" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5 4.5 7 2h10l2 2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="9.5" y="11.5" width="5" height="7" rx="1" className="fill-accent" />
      </svg>
      <span className="text-[17px]">Vitrine</span>
    </Link>
  );
}
