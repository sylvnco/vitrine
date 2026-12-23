"use client";

import { AlertTriangle, Check, HelpCircle, Minus, RotateCcw } from "lucide-react";
import { CHECK_COST_ESTIMATE } from "@/lib/catalog";
import { usd } from "@/lib/client";
import { charDiff, rulesOf, type EditRule } from "@/lib/diff";
import type { Fidelity, LineCheck, LineStatus, Verdict } from "@/lib/fidelity";
import { clipVerdict } from "@/lib/timeline";
import type { Frame } from "./types";

export const VERDICT: Record<Verdict, { label: string; cls: string; dot: string; Icon: typeof Check }> = {
  faithful: { label: "Label exact", cls: "bg-exact-tint text-exact", dot: "bg-exact", Icon: Check },
  check: { label: "Check the label", cls: "bg-check-tint text-check", dot: "bg-check", Icon: AlertTriangle },
  altered: { label: "Label altered", cls: "bg-altered-tint text-altered", dot: "bg-altered", Icon: AlertTriangle },
  "no-text": { label: "No text to check", cls: "bg-ground text-ink-soft", dot: "bg-ink-soft", Icon: Minus },
  unverified: { label: "Not verified", cls: "bg-ground text-ink-soft", dot: "bg-hair-strong", Icon: HelpCircle },
};

const STATUS: Record<LineStatus, { label: string; cls: string }> = {
  exact: { label: "exact", cls: "bg-exact" },
  close: { label: "close, check it", cls: "bg-check" },
  wrong: { label: "wrong number", cls: "bg-altered" },
  missing: { label: "missing", cls: "bg-altered" },
};

/** The rule a difference breaks, said plainly. */
const RULE: Record<EditRule | "added", string> = {
  accent: "accent",
  number: "digit · must match",
  letter: "letter",
  added: "added",
};

/** The verdict on a contact-sheet thumbnail: its icon and how many lines (or frames) are exact. */
export function VerdictChip({ frame }: { frame: Frame }) {
  if (frame.status !== "done") return null;
  if (frame.kind === "video") {
    if (frame.timelineState === "grabbing" || frame.timelineState === "checking")
      return <span className="text-[11px] text-ink-faint">Reading…</span>;
    const verdict = clipVerdict(frame.timeline ?? []);
    if (!verdict) return null;
    const v = VERDICT[verdict];
    const good = (frame.timeline ?? []).filter((p) => p.fidelity?.verdict === "faithful").length;
    return (
      <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${v.cls}`} title={v.label}>
        <v.Icon className="size-3" aria-hidden />
        <span className="sr-only">{v.label}, </span>
        {good}/{frame.timeline?.length} frames
      </span>
    );
  }
  if (frame.checking) return <span className="text-[11px] text-ink-faint">Reading…</span>;
  if (!frame.fidelity) return null;
  const v = VERDICT[frame.fidelity.verdict];
  const exact = frame.fidelity.lines.filter((l) => l.status === "exact").length;
  const counted = frame.fidelity.verdict !== "no-text" && frame.fidelity.verdict !== "unverified";
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${v.cls}`} title={v.label}>
      <v.Icon className="size-3" aria-hidden />
      {counted ? (
        <>
          <span className="sr-only">{v.label}, </span>
          {exact}/{frame.fidelity.lines.length}
          <span className="sr-only"> lines exact</span>
        </>
      ) : (
        v.label
      )}
    </span>
  );
}

/** A photo's label proof, or its "reading…" state. */
export function Proof({ frame, onRetry }: { frame: Frame; onRetry: () => void }) {
  if (frame.status !== "done") return null;
  if (frame.checking)
    return (
      <div className="rounded-lg border border-hair bg-print p-3" role="status">
        <p className="text-[13px] font-medium">Reading the label on this frame…</p>
        <p className="mt-1 text-[12px] text-ink-faint">A vision model transcribes it without knowing what it should say.</p>
      </div>
    );
  if (!frame.fidelity) return null;
  return <ProofList fidelity={frame.fidelity} read={frame.read} reader={frame.reader} reason={frame.checkError} onRetry={onRetry} reads={frame.reads} />;
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <button
      type="button"
      onClick={onRetry}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hair-strong bg-print px-2.5 text-[12.5px] font-medium text-ink transition-colors hover:border-ink-soft"
    >
      <RotateCcw className="size-3.5" aria-hidden /> Read again
      <span className="tabular font-mono text-[11px] text-ink-faint">~{usd(CHECK_COST_ESTIMATE, 3)}</span>
    </button>
  );
}

/** Who read the label on the image; the comparison with the product's label is always done in code. */
function ReaderLine({ reader }: { reader?: string }) {
  if (!reader) return null;
  return (
    <p className="border-t border-hair px-3 py-2 text-[12px] text-ink-faint" data-testid="reader">
      Read by <span className="font-mono text-[11.5px] text-ink-soft">{reader}</span>, compared in code
    </p>
  );
}

function RuleChip({ rule, tone }: { rule: EditRule | "added"; tone: "check" | "altered" }) {
  return (
    <span
      className={`ml-1.5 inline-block rounded px-1 py-px align-[1px] font-sans text-[10.5px] font-medium ${
        tone === "altered" ? "bg-altered-tint text-altered" : "bg-check-tint text-check"
      }`}
    >
      {RULE[rule]}
    </span>
  );
}

/** “reads Ch[â→a]taignier”: what was read, with the characters that differ marked. */
function LineDiff({ line }: { line: LineCheck }) {
  const parts = charDiff(line.expected, line.found ?? "");
  const tone = line.status === "close" ? "check" : "altered";
  const mark = tone === "check" ? "bg-check-tint text-check" : "bg-altered-tint text-altered";
  return (
    <span className="mt-0.5 block text-[12px] text-ink-faint">
      reads <span className="sr-only">“{line.found}”</span>
      <span className="font-mono text-ink-soft" aria-hidden>
        {parts.map((p, i) =>
          p.op === "same" ? (
            <span key={i}>{p.text}</span>
          ) : p.op === "added" ? (
            <span key={i} className={`rounded-[3px] px-px font-semibold underline underline-offset-2 ${mark}`}>
              {p.to}
            </span>
          ) : p.op === "missing" ? (
            <span key={i} className={`rounded-[3px] px-px line-through ${mark}`}>
              {p.from}
            </span>
          ) : (
            <span key={i} className={`mx-px rounded-[3px] px-1 ${mark}`}>
              <span className="line-through decoration-1">{p.from}</span>
              <span className="px-0.5 font-sans">›</span>
              <span className="font-semibold">{p.to}</span>
            </span>
          ),
        )}
      </span>
      {rulesOf(parts).map((r) => (
        <RuleChip key={r} rule={r} tone={tone} />
      ))}
      {line.status === "wrong" && <span className="sr-only"> numbers must match exactly</span>}
    </span>
  );
}

/**
 * A frame's label proof. "Read again" is offered only when there is no verdict: a
 * reader isn't deterministic, so re-reading a defect until it passes would be shopping
 * for a verdict (and a re-read keeps the worse reading anyway, see mergeReadings).
 */
export function ProofList({
  fidelity,
  read,
  reader,
  reason,
  onRetry,
  reads,
}: {
  fidelity: Fidelity;
  read?: string[] | null;
  /** What read the label on the image: the vision model's id (demo mode: a hand transcription). */
  reader?: string;
  reason?: string;
  onRetry?: () => void;
  /** How many readings this verdict comes from, when more than one. */
  reads?: number;
}) {
  const v = VERDICT[fidelity.verdict];
  const exact = fidelity.lines.filter((l) => l.status === "exact").length;

  if (fidelity.verdict === "unverified") {
    const why = fidelity.reason ?? reason ?? "the model's answer couldn't be parsed";
    return (
      <div className="rounded-lg border border-hair bg-print">
        <div className={`flex items-center gap-1.5 rounded-t-[7px] px-3 py-2 text-[13px] font-semibold ${v.cls}`}>
          <v.Icon className="size-4" aria-hidden /> {v.label}
        </div>
        <div className="space-y-2.5 px-3 py-3 text-[12.5px] leading-snug text-ink-soft">
          <p>
            No verdict: {why}. Nothing is known to be wrong with this frame; it just hasn&apos;t been checked.
          </p>
          {onRetry && <RetryButton onRetry={onRetry} />}
        </div>
        <ReaderLine reader={reader} />
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-hair bg-print">
      <div className={`flex items-center justify-between rounded-t-[7px] px-3 py-2 ${v.cls}`}>
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
          <v.Icon className="size-4" aria-hidden />
          {v.label}
        </span>
        {fidelity.verdict !== "no-text" && (
          <span className="tabular font-mono text-[12px]">
            {exact}/{fidelity.lines.length} lines
            {reads != null && reads > 1 && <span title="Read again because the earlier reading got no verdict"> · read {reads}×</span>}
          </span>
        )}
      </div>
      <ul className="divide-y divide-hair">
        {fidelity.lines.map((l, i) => (
          <li key={i} className="vt-arrive flex items-start gap-2.5 px-3 py-2 text-[13px]" style={{ animationDelay: `${i * 70}ms` }}>
            <span
              role="img"
              aria-label={STATUS[l.status].label}
              className={`mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full text-white ${STATUS[l.status].cls}`}
            >
              {l.status === "exact" ? (
                <Check className="size-2.5" strokeWidth={3} aria-hidden />
              ) : (
                <span className="text-[10px] font-bold" aria-hidden>
                  !
                </span>
              )}
            </span>
            <span className="min-w-0">
              <span className="block break-words">{l.expected}</span>
              {l.status !== "exact" &&
                (l.found ? (
                  <LineDiff line={l} />
                ) : (
                  <span className="mt-0.5 block text-[12px] text-ink-faint">not found on this frame</span>
                ))}
            </span>
          </li>
        ))}
        {fidelity.extra.length > 0 && (
          <li className="flex items-start gap-2.5 px-3 py-2 text-[13px]">
            <span
              role="img"
              aria-label="added text"
              className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-check text-[11px] font-bold text-white"
            >
              <span aria-hidden>+</span>
            </span>
            <span className="min-w-0">
              <span className="block">
                Added on the image
                <RuleChip rule="added" tone="check" />
              </span>
              <span className="mt-0.5 block font-mono text-[12px] break-words text-ink-soft">
                {fidelity.extra.map((x) => `“${x}”`).join(" ")}
              </span>
            </span>
          </li>
        )}
      </ul>
      {read && fidelity.verdict !== "faithful" && fidelity.verdict !== "no-text" && (
        <p className="border-t border-hair px-3 py-2 text-[12px] text-ink-faint">
          Everything read: {read.length ? read.map((r) => `“${r}”`).join(", ") : "nothing legible"}
        </p>
      )}
      <ReaderLine reader={reader} />
    </div>
  );
}
