import type { CSSProperties } from "react";
import { dp } from "@/lib/design";

// The coil: one line coiling outwards. A voice leaving home, a radio dial and a kolam.
// One SVG path, stroke width 9, viewBox 0 0 100 100. It is drawn as a start point and four arcs;
// showing fewer arcs gives a shorter coil, so a longer voice note shows more turns.
const START = "M48 50";
const ARCS = ["A9 9 0 0 1 66 50", "A18 18 0 0 1 30 50", "A27 27 0 0 1 84 50", "A36 36 0 0 1 12 50"];

export type CoilTurns = 1 | 2 | 3 | 4;

/** How many arcs a note of this length shows. No note: 1 arc. 18 seconds or more: all 4. */
export function turnsFor(seconds: number): CoilTurns {
  if (seconds <= 0) return 1;
  if (seconds < 12) return 2;
  if (seconds < 18) return 3;
  return 4;
}

/** Where the coil sits, in design pixels on the 390 px wide phone (see lib/design.ts). */
export type CoilPlace = { left?: number; right?: number; top?: number; bottom?: number; size: number };

export function Coil({
  color, turns = 4, at, spin = false, className = "", style,
}: {
  color: string;
  turns?: CoilTurns;
  at?: CoilPlace;
  spin?: boolean; // turns slowly, unless the phone asks for reduced motion
  className?: string;
  style?: CSSProperties;
}) {
  const place: CSSProperties = at
    ? {
        position: "absolute", width: dp(at.size), height: dp(at.size),
        left: at.left !== undefined ? dp(at.left) : undefined,
        right: at.right !== undefined ? dp(at.right) : undefined,
        top: at.top !== undefined ? dp(at.top) : undefined,
        bottom: at.bottom !== undefined ? dp(at.bottom) : undefined,
      }
    : {};
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"
      className={`pointer-events-none ${spin ? "coil-spin" : ""} ${className}`} style={{ ...place, ...style }}>
      <path d={[START, ...ARCS.slice(0, turns)].join(" ")} fill="none" stroke={color} strokeWidth={9} />
    </svg>
  );
}

/**
 * A phone screen's coil, placed in the empty space between the words instead of on top of them.
 * The slot is a flex box that takes whatever room is left, so the coil can never sit behind text.
 * - Normally the coil keeps its design size and stands on the bottom of the slot: when room is short
 *   it slides up and is cropped by the top of the screen, as in the design.
 * - `fit`: there are words above the slot too, so the coil is made smaller to fit the room instead.
 * `left`/`right` and `size` are design pixels, as in `at`.
 */
export function CoilSlot({
  color, turns = 4, spin = false, size, left, right, fit = false, minHeight = 0, className = "",
}: {
  color: string; turns?: CoilTurns; spin?: boolean; size: number; left?: number; right?: number;
  fit?: boolean; minHeight?: number; className?: string;
}) {
  // The lowest stroke is 9.5% above the drawing's bottom edge, so the drawing can hang a little below
  // the slot and still leave a clear gap above the words.
  // `fit`: as tall as the slot (100% of its height, which flex has decided), never above the design
  // size, and square. (Container height units read 0 here in Chrome, so they aren't used.)
  const place: CSSProperties = fit
    ? { height: "100%", maxHeight: dp(size), width: "auto", aspectRatio: "1", bottom: 0 }
    : { width: dp(size), height: dp(size), bottom: `calc(${dp(size)} * -0.03)` };
  return (
    <div aria-hidden="true" className={`pointer-events-none relative flex-1 ${className}`} style={{ minHeight: dp(minHeight) }}>
      <Coil color={color} turns={turns} spin={spin} style={{
        position: "absolute", ...place,
        left: left !== undefined ? dp(left) : undefined, right: right !== undefined ? dp(right) : undefined,
      }} />
    </div>
  );
}
