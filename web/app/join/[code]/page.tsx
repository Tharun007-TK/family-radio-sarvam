import type { Metadata, ResolvingMetadata } from "next";
import { cleanFamilyName } from "@/lib/api";
import { JoinScreen } from "./JoinScreen";

const DESCRIPTION = "Leave a short voice note, and hear everyone's day as one small radio show in your language.";

/**
 * The preview WhatsApp shows for an invite link: "Join Asha's family on Family Radio".
 * The family name comes from the link itself, which anyone can edit, so it is cleaned and cut to
 * 40 letters (cleanFamilyName), and Next.js escapes it in the page. The preview never shows the
 * invite code or anyone's name: nothing here is looked up from the database.
 */
export async function generateMetadata(
  { searchParams }: PageProps<"/join/[code]">, parent: ResolvingMetadata,
): Promise<Metadata> {
  const f = (await searchParams).f;
  const name = cleanFamilyName(Array.isArray(f) ? f[0] : f);
  const title = name ? `Join ${name} on Family Radio` : "Join your family on Family Radio";
  return {
    title: { absolute: title },
    description: DESCRIPTION,
    // Setting openGraph here replaces the site's; keep its picture (app/opengraph-image.tsx).
    openGraph: { title, description: DESCRIPTION, images: (await parent).openGraph?.images ?? [] },
    // Invite pages are private: keep them out of search engines.
    robots: { index: false, follow: false },
  };
}

export default function JoinPage() {
  return <JoinScreen />;
}
