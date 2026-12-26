import type { ReactNode } from "react";

/**
 * The phone screens from design/: one column, at most a large phone wide, centred on bigger screens.
 * It is a size container, so dp() in lib/design.ts can place things in design pixels.
 * `wide`: the screen has its own wide layout, so from 768 px it uses the whole window (see Wide.tsx).
 * className can widen it at other sizes too (for example "lg:hidden").
 */
export function Phone({ children, wide = false, className = "" }: { children: ReactNode; wide?: boolean; className?: string }) {
  return (
    <div className={`screen-column mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white ${wide ? "md:max-w-none" : ""} ${className}`}>
      {children}
    </div>
  );
}
