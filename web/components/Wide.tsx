import type { CSSProperties } from "react";
import { dp } from "@/lib/design";
import { Coil, type CoilTurns } from "./Coil";

// Wide screens (768 px and up) for the app screens that design/ draws only for the phone.
// They follow the website and laptop designs: the screen splits in two, with the big coil and the
// headline on the left and the words and buttons on the right. On a phone nothing changes.

/**
 * The big coil of a wide screen, in the left half, cropped by its left edge. It starts below the
 * row of links at the top and is sized by the window's height as well as its width, so it stays
 * between the links and the headline and never sits behind text.
 */
export function WideCoil({ color, turns = 4, spin = false }: { color: string; turns?: CoilTurns; spin?: boolean }) {
  const size = "min(46vw, 52dvh)";
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 hidden w-1/2 overflow-hidden md:block">
      <Coil color={color} turns={turns} spin={spin}
        style={{ position: "absolute", left: "-6%", top: 76, width: size, height: size }} />
    </div>
  );
}

/**
 * A headline that is `px` design pixels on the phone and the website's large size from 768 px.
 * Spread `style` onto the element and add `className`.
 */
export function wideTitle(px: number, lineHeight: number): { className: string; style: CSSProperties } {
  return {
    className:
      "font-semibold tracking-[-0.04em] [overflow-wrap:anywhere] text-[length:var(--fs)] leading-[var(--lh)] " +
      "md:text-[clamp(52px,6.4vw,92px)] md:leading-[0.88]",
    style: { "--fs": dp(px), "--lh": lineHeight } as CSSProperties,
  };
}
