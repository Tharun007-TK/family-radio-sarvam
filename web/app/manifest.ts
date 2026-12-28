import type { MetadataRoute } from "next";

// Lets a phone add Family Radio to its home screen as an app: our name, coil icon and colours,
// full screen, opening on the home page. No service worker and no offline copy: every page still
// comes fresh from the live site. The icons in public/icons were drawn once from the coil.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Family Radio",
    short_name: "Family Radio",
    description: "Your family's voice notes, turned into one small radio show in your language.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "fullscreen",
    background_color: "#FFB81C", // turmeric, behind the icon while the app opens
    theme_color: "#D7301F", // kumkum, as in the browser
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
