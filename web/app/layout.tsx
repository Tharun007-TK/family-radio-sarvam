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
    <html lang="en" className={`${familjen.variable} ${notoTamil.variable} antialiased`}>
      <body className="min-h-dvh">
        {/* Phone first: one column, at most a large phone wide, centred on bigger screens. */}
        <div className="screen-column mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white">{children}</div>
      </body>
    </html>
  );
}
