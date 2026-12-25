import type { ReactNode } from "react";

/**
 * The phone screens from design/: one column, at most a large phone wide, centred on bigger screens.
 * It is a size container, so dp() in lib/design.ts can place things in design pixels.
 * Pages that have a website or laptop design widen it with className (for example "md:max-w-none").
 */
export function Phone({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`screen-column mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white ${className}`}>
      {children}
    </div>
  );
}
