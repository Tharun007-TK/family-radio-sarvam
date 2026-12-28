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

export const metadata: Metadata = {
  title: "Family Radio",
  description: "Your family's voice notes, turned into one small radio show in your language.",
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
