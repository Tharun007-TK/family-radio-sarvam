// The coil: one line coiling outwards. A voice leaving home, a radio dial and a kolam.
// The same single SVG path everywhere, stroke width 9, viewBox 0 0 100 100.
const COIL = "M48 50 A9 9 0 0 1 66 50 A18 18 0 0 1 30 50 A27 27 0 0 1 84 50 A36 36 0 0 1 12 50";

export function Coil({ color, className = "", style }: { color: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true" focusable="false">
      <path d={COIL} fill="none" stroke={color} strokeWidth={9} />
    </svg>
  );
}
