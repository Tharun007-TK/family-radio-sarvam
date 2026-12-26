import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, Noto_Sans_Tamil } from "next/font/google";
import "./globals.css";

const familjen = Familjen_Grotesk({ variable: "--font-familjen", subsets: ["latin"], weight: ["500", "600"] });
// Familjen Grotesk has no Indian-script letters, so transcripts and Tamil scripts use Noto Sans.
const notoTamil = Noto_Sans_Tamil({ variable: "--font-noto-tamil", subsets: ["tamil"], weight: ["500", "600"] });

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
    <html lang="en" className={`${familjen.variable} ${notoTamil.variable} antialiased`} suppressHydrationWarning>
      {/* Each page chooses its frame: the phone column (components/Phone.tsx), or a website or laptop screen. */}
      <body className="min-h-dvh" suppressHydrationWarning>{children}</body>
    </html>
  );
}
