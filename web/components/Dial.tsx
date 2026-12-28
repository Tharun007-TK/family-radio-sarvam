"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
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
const NUDGED_KEY = "family-radio-dial-nudged"; // the "Swipe (or Drag) to change language" hint shows once per browser

export function Dial({
  stations, value, onChange, label, at, variant = "phone", autoFocus = false, children,
}: {
  stations: readonly Station[];
  value: string;
  onChange: (code: string) => void; // only when a turn settles on a station (never while passing over one)
  label: string;
  at: CSSProperties;
  variant?: keyof typeof SIZES;
  autoFocus?: boolean; // put keyboard focus on the chosen station when the dial appears
  children?: ReactNode;
}) {
  const size = SIZES[variant];
  const u = size.unit;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A hidden dial (the phone one on a laptop, or the other way round) can't take focus, so only the
    // one on screen does.
    if (autoFocus) buttons.current[Math.max(0, stations.findIndex((s) => s.code === value))]?.focus();
    // Only when the dial first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const current = Math.max(0, stations.findIndex((s) => s.code === value));

  // --- Turning by touch or mouse ---
  // The dial follows the angle of the finger around its centre, so it works the same on the phone (dial
  // faces up: swipe left or right) and the laptop (dial faces left: drag up or down). touch-action: pan-y
  // leaves vertical swipes to the browser, so the page still scrolls; the browser then cancels the turn.
  const [drag, setDrag] = useState<number | null>(null); // degrees turned by the finger, while turning
  const [nudge, setNudge] = useState(false);
  const turn = useRef<{ id: number; x: number; y: number; angle: number; moved: boolean; samples: [number, number][] } | null>(null);
  const justTurned = useRef(false); // a turn must never also press a station or Play
  const lastNear = useRef(current);

  useEffect(() => {
    // The first time only: a small nudge and "Swipe to change language" ("Drag" on laptops, where it's a mouse). Not with one station.
    if (stations.length < 2) return;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (!localStorage.getItem(NUDGED_KEY)) setNudge(true);
    } catch { /* storage blocked: no nudge */ }
  }, [stations.length]);

  function endNudge() {
    if (!nudge) return;
    setNudge(false);
    try { localStorage.setItem(NUDGED_KEY, "1"); } catch { /* fine */ }
  }

  function centre(): [number, number] {
    const r = root.current!.getBoundingClientRect();
    return [r.left, r.top];
  }
  function angleOf(x: number, y: number): number {
    const [cx, cy] = centre();
    return (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
  }
  const base = -current * size.gap;
  const min = -(stations.length - 1) * size.gap;
  // Past the first or last station the dial resists, so it can't spin away.
  const limit = (deg: number) => (deg > 0 ? deg / 3 : deg < min ? min + (deg - min) / 3 : deg);
  const nearest = (deg: number) => Math.min(stations.length - 1, Math.max(0, Math.round(-deg / size.gap)));
  const shown = drag === null ? base : limit(base + drag);
  const near = drag === null ? current : nearest(shown);

  function onPointerDown(e: PointerEvent) {
    if (stations.length < 2) return;
    if (turn.current) { cancelTurn(); return; } // a second finger: stop, don't turn
    if ((e.target as HTMLElement).closest("[data-dial-centre]")) return; // Play never starts a turn
    if (e.pointerType === "mouse" && e.button !== 0) return;
    turn.current = { id: e.pointerId, x: e.clientX, y: e.clientY, angle: angleOf(e.clientX, e.clientY), moved: false, samples: [] };
    lastNear.current = current;
  }

  function onPointerMove(e: PointerEvent) {
    const t = turn.current;
    if (!t || e.pointerId !== t.id) return;
    if (!t.moved) {
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) < 8) return; // still a tap
      t.moved = true;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      endNudge();
    }
    let delta = angleOf(e.clientX, e.clientY) - t.angle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    t.samples.push([e.timeStamp, delta]);
    if (t.samples.length > 6) t.samples.shift();
    setDrag(delta);
    const n = nearest(limit(base + delta));
    if (n !== lastNear.current) {
      lastNear.current = n;
      navigator.vibrate?.(8); // a light tick at each language, where the phone supports it
    }
  }

  function onPointerUp(e: PointerEvent) {
    const t = turn.current;
    if (!t || e.pointerId !== t.id) return;
    turn.current = null;
    if (!t.moved) return; // a tap: the station's or Play's own click handles it
    justTurned.current = true;
    setTimeout(() => { justTurned.current = false; }, 0);
    // A fast swipe carries on a little (at most one more station), then lands exactly on one.
    const [a, b] = [t.samples[0], t.samples[t.samples.length - 1]];
    const speed = a && b && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0; // degrees per ms
    const end = limit(base + (drag ?? 0));
    const carry = Math.max(-size.gap, Math.min(size.gap, speed * 120));
    const land = nearest(end + carry);
    setDrag(null);
    if (land !== current) onChange(stations[land].code);
  }

  function cancelTurn() {
    turn.current = null;
    setDrag(null);
  }

  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    let next: number | undefined;
    if (step) next = (current + step + stations.length) % stations.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = stations.length - 1;
    if (next === undefined) return;
    e.preventDefault();
    endNudge();
    onChange(stations[next].code);
    buttons.current[next]?.focus();
  }

  const rotate = `rotate(${shown}deg)`;
  const moving = drag !== null ? "" : "dial-turn"; // follow the finger with no delay; settle smoothly
  const { pointer, coil, wheel, centre: middle } = size;
  return (
    <div ref={root} className="on-dark absolute size-0" style={at}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={cancelTurn}
      onClickCapture={(e) => { if (justTurned.current) { e.stopPropagation(); e.preventDefault(); } }}>
      {/* The pointer: the station it points at is the one playing. */}
      <svg viewBox={`0 0 ${pointer.width} ${pointer.height}`} aria-hidden="true" className="absolute"
        style={{ left: u(pointer.left), top: u(pointer.top), width: u(pointer.width), height: u(pointer.height) }}>
        <path d={pointer.path} fill={COLORS.kumkum} />
      </svg>
      <div aria-hidden="true" className="absolute rounded-full bg-ink"
        style={{ left: u(-wheel), top: u(-wheel), width: u(wheel * 2), height: u(wheel * 2), touchAction: "pan-y" }} />

      <div className={`absolute size-0 ${nudge ? "dial-nudge" : ""}`}>
        <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={`${moving} absolute size-0`}
          style={{ transform: rotate }}>
          {stations.map((s, i) => {
            const on = i === near;
            const [w, h] = size.box;
            return (
              <button
                key={s.code}
                ref={(el) => { buttons.current[i] = el; }}
                type="button"
                role="radio"
                aria-checked={i === current}
                tabIndex={i === current ? 0 : -1}
                onClick={() => { endNudge(); onChange(s.code); }}
                className="absolute flex items-center justify-center font-semibold tracking-[-0.02em] transition-[font-size,color] duration-150"
                style={{
                  left: u(-w / 2), top: u(-h / 2), width: u(w), height: u(h), touchAction: "pan-y",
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
        <Coil color={COLORS.kumkum} className={`${moving} absolute`}
          style={{ left: u(coil.left), top: u(coil.top), width: u(coil.size), height: u(coil.size), transformOrigin: "48% 50%", transform: rotate, touchAction: "pan-y" }} />
      </div>

      {/* After the wheel and coil, so it is drawn on top of them. */}
      {nudge && (
        // Phone: above the pointer, on turmeric. Laptop: inside the black wheel, under the coil, where
        // there is always room (beside the pointer it would touch the buttons on narrow laptops).
        <p aria-hidden="true" className={`absolute whitespace-nowrap text-[17px] font-semibold ${variant === "phone" ? "text-ink" : "text-white"}`}
          style={variant === "phone"
            ? { left: 0, top: u(pointer.top - 30), transform: "translateX(-50%)" }
            : { left: u(coil.left + coil.size * 0.48), top: u(252), transform: "translateX(-50%)" }}>
          {variant === "phone" ? "Swipe" : "Drag"} to change language
        </p>
      )}
      <div data-dial-centre="" className="absolute flex items-center justify-center"
        style={{ left: u(-middle / 2), top: u(-middle / 2), width: u(middle), height: u(middle) }}>
        {children}
      </div>
    </div>
  );
}
