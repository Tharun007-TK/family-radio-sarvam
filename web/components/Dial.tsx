"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { COLORS, dp } from "@/lib/design";
import { Coil } from "./Coil";

// The language dial: each language is a station on a big dark wheel, and the chosen one turns to the
// top, under the red pointer. Stations sit 360/11 degrees apart, as in the design's 11-station dial,
// so with two stations English waits just to the right of the top instead of hiding at the bottom.
const STATION_GAP = 360 / 11;
const RING_RADIUS = 242; // design pixels from the centre to each station
const WHEEL_RADIUS = 290;

export type Station = { code: string; name: string };

/**
 * Place it inside a `relative` box: its centre sits at the middle of the box, `centerFromBottom`
 * design pixels above the bottom edge. `children` go in the middle (the play button).
 * Works by tapping a station and by keyboard (arrow keys), like a group of radio buttons.
 */
export function Dial({
  stations, value, onChange, label, centerFromBottom, children,
}: {
  stations: readonly Station[];
  value: string;
  onChange: (code: string) => void;
  label: string;
  centerFromBottom: number;
  children?: ReactNode;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const current = Math.max(0, stations.findIndex((s) => s.code === value));
  const turn = `rotate(${-current * STATION_GAP}deg)`;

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

  return (
    <div className="on-dark absolute left-1/2 size-0" style={{ bottom: dp(centerFromBottom) }}>
      {/* The pointer: the station under it is the one playing. */}
      <svg viewBox="0 0 28 30" aria-hidden="true" className="absolute"
        style={{ left: dp(-14), top: dp(-326), width: dp(28), height: dp(30) }}>
        <path d="M0 0 H28 L14 30 Z" fill={COLORS.kumkum} />
      </svg>
      <div aria-hidden="true" className="absolute rounded-full bg-ink"
        style={{ left: dp(-WHEEL_RADIUS), top: dp(-WHEEL_RADIUS), width: dp(WHEEL_RADIUS * 2), height: dp(WHEEL_RADIUS * 2) }} />

      <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="dial-turn absolute size-0"
        style={{ transform: turn }}>
        {stations.map((s, i) => {
          const on = i === current;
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
                left: dp(-65), top: dp(-24), width: dp(130), height: dp(48),
                fontSize: dp(on ? 28 : 21), color: on ? COLORS.turmeric : COLORS.white,
                transform: `rotate(${i * STATION_GAP}deg) translateY(${dp(-RING_RADIUS)})`,
              }}
            >
              {s.name}
            </button>
          );
        })}
      </div>

      {/* The coil turns with the dial. */}
      <Coil color={COLORS.kumkum} className="dial-turn absolute"
        style={{ left: dp(-177), top: dp(-184), width: dp(368), height: dp(368), transformOrigin: "48% 50%", transform: turn }} />

      <div className="absolute flex items-center justify-center" style={{ left: dp(-56), top: dp(-56), width: dp(112), height: dp(112) }}>
        {children}
      </div>
    </div>
  );
}
