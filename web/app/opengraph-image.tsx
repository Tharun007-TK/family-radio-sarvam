import { ImageResponse } from "next/og";

// The picture in link previews (WhatsApp, Messages...): the coil, large and cropped by the edge, on
// turmeric (the show). No words in it: the preview shows the page's title and description beside it.
// Made once, when the site is built.
export const alt = "Family Radio: one line coiling outwards, red on turmeric.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const COIL = "M48 50 A9 9 0 0 1 66 50 A18 18 0 0 1 30 50 A27 27 0 0 1 84 50 A36 36 0 0 1 12 50";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#FFB81C", position: "relative" }}>
        <svg viewBox="0 0 100 100" width={900} height={900} style={{ position: "absolute", left: 300, top: -170 }}>
          <path d={COIL} fill="none" stroke="#D7301F" strokeWidth={9} />
        </svg>
      </div>
    ),
    size,
  );
}
