/**
 * Studio set diagrams: one line drawing per setting, the product drawn as a small
 * accent block. Same stroke and scale everywhere so the grid reads as one set.
 */

type Props = { id: string; className?: string };

const P = ({ x, y, w = 14, h = 22 }: { x: number; y: number; w?: number; h?: number }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={2} className="fill-accent" />
    <rect x={x + 3} y={y + h * 0.38} width={w - 6} height={h * 0.34} rx={0.5} fill="white" opacity={0.9} />
  </g>
);

export function SetDiagram({ id, className }: Props) {
  return (
    <svg
      viewBox="0 0 160 112"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {DRAWINGS[id] ?? DRAWINGS.custom}
    </svg>
  );
}

const DRAWINGS: Record<string, React.ReactNode> = {
  counter: (
    <>
      {/* pendant lights */}
      <path d="M48 0v14M112 0v10" />
      <path d="M41 20a7 6 0 0 1 14 0zM105 16a7 6 0 0 1 14 0z" />
      {/* shelves behind */}
      <path d="M20 40h120M20 60h120" opacity={0.45} />
      <path d="M28 40v-9h8v9M40 40v-12h6v12M98 40v-8h10v8M118 40v-11h7v11M30 60v-8h9v8M106 60v-10h6v10M124 60v-7h9v7" opacity={0.45} />
      {/* counter */}
      <path d="M8 84h144M12 84v26M148 84v26M8 88h144" />
      <P x={73} y={62} />
    </>
  ),
  shelf: (
    <>
      <path d="M14 10h132v96H14zM14 44h132M14 78h132" />
      <path d="M26 44v-16h12v16M44 44v-20h10v20M106 44v-14h14v14M126 44v-18h10v18" opacity={0.45} />
      <path d="M30 78v-14h14v14M108 78v-18h10v18M124 78v-12h12v12" opacity={0.45} />
      <P x={70} y={54} w={16} h={24} />
      <path d="M22 106v4M138 106v4" />
    </>
  ),
  hand: (
    <>
      <path d="M10 104h140" opacity={0.35} />
      <P x={72} y={20} w={18} h={30} />
      {/* fingers wrapped under the product, thumb on the side */}
      <path d="M62 52c0-6 4-8 8-6l2 4M66 56c0-5 3-7 7-6M98 40c4 2 5 6 3 12l-4 8" />
      <path d="M62 52c-6 14-6 28 2 40l6 14M101 52c2 14-2 30-12 44l-4 10" />
      <path d="M70 50h22" />
    </>
  ),
  studio: (
    <>
      {/* paper sweep */}
      <path d="M40 8v58q0 22 22 22h92" />
      <path d="M40 8h110" opacity={0.35} />
      {/* soft box and its light */}
      <path d="M6 14l22-8 6 18-22 8z" />
      <path d="M34 24l40 34M30 30l38 40" strokeDasharray="2 4" opacity={0.55} />
      <P x={84} y={60} w={16} h={26} />
      <path d="M80 88q12 3 26 0" opacity={0.4} />
    </>
  ),
  market: (
    <>
      {/* awning */}
      <path d="M4 6h152M4 6v10q8 8 16 0q8 8 16 0q8 8 16 0q8 8 16 0q8 8 16 0q8 8 16 0q8 8 16 0q8 8 16 0q8 8 16 0q8 8 16 0V6" />
      {/* sun */}
      <circle cx={132} cy={40} r={7} opacity={0.5} />
      {/* crate */}
      <path d="M44 78h72v30H44zM44 88h72M44 98h72M52 78v30M108 78v30" />
      <P x={73} y={56} />
      <path d="M8 108h28M124 108h28" opacity={0.35} />
    </>
  ),
  window: (
    <>
      <path d="M12 6h136v100H12zM80 6v100M12 70h136" opacity={0.9} />
      {/* reflections */}
      <path d="M22 18l16-10M24 30l26-18M120 96l20-14M110 102l30-22" opacity={0.35} />
      {/* riser */}
      <path d="M58 70v-10h44v10" />
      <P x={73} y={36} w={14} h={24} />
    </>
  ),
  table: (
    <>
      <path d="M4 74L36 50h88l32 24z" />
      <path d="M4 74v4h152v-4" opacity={0.5} />
      {/* cup */}
      <path d="M28 66h16l-2 10h-12zM44 69q5 0 4 4" />
      {/* sprig */}
      <path d="M116 64q10-6 22-4M122 62q0-5-4-7M130 60q1-5-2-8" />
      <P x={72} y={40} w={16} h={26} />
    </>
  ),
  gift: (
    <>
      {/* open box in perspective */}
      <path d="M30 60h100v46H30zM30 60l-14-16M130 60l14-16M30 60l20-12h60l20 12" />
      {/* tissue */}
      <path d="M38 60l8-10 7 8 8-9 7 9 9-10 7 9 8-9 8 10 8-8 6 10" opacity={0.6} />
      {/* ribbon */}
      <path d="M80 106V84M80 84q-12-8-18 0q6 6 18 0q12-8 18 0q-6 6-18 0" opacity={0.6} />
      <P x={72} y={34} w={16} h={24} />
    </>
  ),
  custom: (
    <>
      <path d="M12 10h136v92H12z" strokeDasharray="3 5" opacity={0.6} />
      <P x={72} y={44} w={16} h={26} />
      <path d="M118 24l6 6-18 18-8 2 2-8z" />
    </>
  ),
};

/** Motion diagrams for the video settings: the product and the camera path. */
export function MotionDiagram({ id, className }: Props) {
  return (
    <svg
      viewBox="0 0 64 40"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x={28} y={12} width={8} height={14} rx={1.5} className="fill-accent" stroke="none" />
      {id === "push" && <path d="M6 30h14M16 26l4 4-4 4" />}
      {id === "orbit" && <path d="M12 32q20 10 40 0M48 29l4 3-5 2" />}
      {id === "reveal" && (
        <>
          <circle cx={12} cy={30} r={5} strokeDasharray="2 2" />
          <circle cx={32} cy={19} r={11} opacity={0.5} />
        </>
      )}
      {id === "turn" && <path d="M22 8q10-6 20 0M39 4l3 4-5 1" />}
    </svg>
  );
}
