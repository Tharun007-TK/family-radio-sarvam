// The screens in design/ are drawn on a phone 390 px wide. dp() turns a design pixel into a size that
// scales with the real screen width, so a coil cropped by the edge in the design is cropped the same way
// on a 360 px phone. It uses cqw: a percentage of the page column (see .screen-column in globals.css).
// On wider screens it stops growing at the design's own size, so laptops don't get giant screens.
export function dp(px: number): string {
  return `calc(${px} * min(100cqw / 390, 1px))`;
}

// The flat colours from CLAUDE.md, for SVG strokes. Red means speak or call, turmeric means the show,
// peacock means staying close.
export const COLORS = {
  kumkum: "#d7301f",
  turmeric: "#ffb81c",
  peacock: "#0b5c5a",
  lotus: "#f3a6b8",
  ink: "#16120e",
  white: "#ffffff",
} as const;

// The laptop screens are drawn at 1280 x 800. lp() scales a laptop design pixel so the whole screen
// fits the window, like the phone screens do. It reads --lp, set by the .laptop-frame class.
export function lp(px: number): string {
  return `calc(${px} * var(--lp))`;
}

// The website pages use 5% side padding, as in design/.
export const sitePad = "px-[5%]";
