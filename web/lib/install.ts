// Which phone is this, for "Install app" on Family. Plain functions, so they can be tested.

/** iPhone or iPad. iPads say "Macintosh" but have a touch screen. */
export function isIphoneAgent(userAgent: string, touchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
}
