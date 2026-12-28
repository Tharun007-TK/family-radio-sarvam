"use client";

import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { COLORS, dp, lp } from "@/lib/design";
import { Coil } from "./Coil";

// The language dial: each language is a station on a big dark wheel, and the chosen one turns to face
// the red pointer: at the top on the phone, on the left on the laptop.
// Phone: stations sit 360/11 degrees apart, as in the design's 11-station dial. Their labels run along
// the circle, so they need that room; the rest come into view as the dial turns.
// Laptop: 18 degrees. At 360/11, six stations spread over 163 degrees and the laptop screen, which shows
// about 98 degrees either side of the pointer, cut one or two off (28 Dec). At 18 all six fit within 90
// degrees, wherever the dial is turned; the labels run along the radius, so they still clear each other.

// Sizes in design pixels, from design/ (phone: 390 px wide; laptop: 1280 x 800).
const SIZES = {
  phone: {
    unit: dp, gap: 360 / 11, ring: 242, wheel: 290, box: [130, 48], font: [28, 21], centre: 112,
    coil: { left: -177, top: -184, size: 368 },
    pointer: { left: -14, top: -326, width: 28, height: 30, path: "M0 0 H28 L14 30 Z" },
    toStation: (r: string) => `translateY(${r})`, // stations start at the top
  },
  laptop: {
    unit: lp, gap: 18, ring: 328, wheel: 430, box: [160, 56], font: [30, 30], centre: 160,
    coil: { left: -278, top: -290, size: 580 },
    pointer: { left: -472, top: -16, width: 34, height: 32, path: "M0 0 V32 L34 16 Z" },
    toStation: (r: string) => `translateX(${r})`, // stations start on the left
  },
} as const;

export type Station = { code: string; name: string };

/**
 * Place it inside a `relative` box; `at` places its centre (CSS left/right/top/bottom).
 * `children` go in the middle (the play button).
 * Works by tapping a station and by keyboard (arrow keys), like a group of radio buttons.
 */
export function Dial({
  stations, value, onChange, label, at, variant = "phone", autoFocus = false, children,
}: {
  stations: readonly Station[];
  value: string;
  onChange: (code: string) => void;
  label: string;
  at: CSSProperties;
  variant?: keyof typeof SIZES;
  autoFocus?: boolean; // put keyboard focus on the chosen station when the dial appears
  children?: ReactNode;
}) {
  const size = SIZES[variant];
  const u = size.unit;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    // A hidden dial (the phone one on a laptop, or the other way round) can't take focus, so only the
    // one on screen does.
    if (autoFocus) buttons.current[Math.max(0, stations.findIndex((s) => s.code === value))]?.focus();
    // Only when the dial first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const current = Math.max(0, stations.findIndex((s) => s.code === value));
  const turn = `rotate(${-current * size.gap}deg)`;

  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    let next: number | undefined;
    if (step) next = (current + step + stations.length) % stations.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = stations.length - 1;
    if (next === undefined) return;
    e.preventDefault();
    onChange(stations[next].code);
    buttons.current[next]?.focus();
  }

  const { pointer, coil, wheel, centre } = size;
  return (
    <div className="on-dark absolute size-0" style={at}>
      {/* The pointer: the station it points at is the one playing. */}
      <svg viewBox={`0 0 ${pointer.width} ${pointer.height}`} aria-hidden="true" className="absolute"
        style={{ left: u(pointer.left), top: u(pointer.top), width: u(pointer.width), height: u(pointer.height) }}>
        <path d={pointer.path} fill={COLORS.kumkum} />
      </svg>
      <div aria-hidden="true" className="absolute rounded-full bg-ink"
        style={{ left: u(-wheel), top: u(-wheel), width: u(wheel * 2), height: u(wheel * 2) }} />

      <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="dial-turn absolute size-0"
        style={{ transform: turn }}>
        {stations.map((s, i) => {
          const on = i === current;
          const [w, h] = size.box;
          return (
            <button
              key={s.code}
              ref={(el) => { buttons.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(s.code)}
              className="absolute flex items-center justify-center font-semibold tracking-[-0.02em]"
              style={{
                left: u(-w / 2), top: u(-h / 2), width: u(w), height: u(h),
                fontSize: u(on ? size.font[0] : size.font[1]), color: on ? COLORS.turmeric : COLORS.white,
                transform: `rotate(${i * size.gap}deg) ${size.toStation(u(-size.ring))}`,
              }}
            >
              {s.name}
            </button>
          );
        })}
      </div>

      {/* The coil turns with the dial. */}
      <Coil color={COLORS.kumkum} className="dial-turn absolute"
        style={{ left: u(coil.left), top: u(coil.top), width: u(coil.size), height: u(coil.size), transformOrigin: "48% 50%", transform: turn }} />

      <div className="absolute flex items-center justify-center"
        style={{ left: u(-centre / 2), top: u(-centre / 2), width: u(centre), height: u(centre) }}>
        {children}
      </div>
    </div>
  );
}
