import type { Metadata, Viewport } from "next";
import {
  Familjen_Grotesk, Noto_Sans_Devanagari, Noto_Sans_Kannada, Noto_Sans_Malayalam, Noto_Sans_Tamil, Noto_Sans_Telugu,
} from "next/font/google";
import "./globals.css";

const familjen = Familjen_Grotesk({ variable: "--font-familjen", subsets: ["latin"], weight: ["500", "600"] });
// Familjen Grotesk has no Indian-script letters, so transcripts and Tamil scripts use Noto Sans.
const notoTamil = Noto_Sans_Tamil({ variable: "--font-noto-tamil", subsets: ["tamil"], weight: ["500", "600"] });
// The other show languages. preload off: a browser downloads one only when a page shows that script.
// (next/font needs the options written out in each call.)
const notoDevanagari = Noto_Sans_Devanagari({ variable: "--font-noto-devanagari", subsets: ["devanagari"], weight: ["500", "600"], preload: false });
const notoTelugu = Noto_Sans_Telugu({ variable: "--font-noto-telugu", subsets: ["telugu"], weight: ["500", "600"], preload: false });
const notoKannada = Noto_Sans_Kannada({ variable: "--font-noto-kannada", subsets: ["kannada"], weight: ["500", "600"], preload: false });
const notoMalayalam = Noto_Sans_Malayalam({ variable: "--font-noto-malayalam", subsets: ["malayalam"], weight: ["500", "600"], preload: false });
const fontVars = [familjen, notoTamil, notoDevanagari, notoTelugu, notoKannada, notoMalayalam].map((f) => f.variable).join(" ");

// Link previews (WhatsApp, Messages...) need full addresses for the picture. Set NEXT_PUBLIC_SITE_URL to
// the public address; on Vercel the production address is used when it isn't set.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
const DESCRIPTION = "Your family's voice notes, turned into one small radio show in your language.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Each page sets its own title: "Today · Family Radio".
  title: { default: "Family Radio", template: "%s · Family Radio" },
  description: DESCRIPTION,
  // The picture comes from app/opengraph-image.tsx.
  // No og:title here: then a preview uses each page's own title.
  openGraph: { type: "website", siteName: "Family Radio", description: DESCRIPTION },
  twitter: { card: "summary_large_image" },
  // iPhone's Add to Home Screen: the coil icon, our name under it, and full-screen opening.
  icons: { apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { title: "Family Radio" },
};

export const viewport: Viewport = {
  themeColor: "#d7301f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: browser extensions (for example Liner) add their own attributes to
    // <html> and <body> before React starts. This ignores attribute differences on these two tags only;
    // mismatches anywhere inside the page are still reported.
    <html lang="en" className={`${fontVars} antialiased`} suppressHydrationWarning>
      {/* Each page chooses its frame: the phone column (components/Phone.tsx), or a website or laptop screen. */}
      <body className="min-h-dvh" suppressHydrationWarning>{children}</body>
    </html>
  );
}
