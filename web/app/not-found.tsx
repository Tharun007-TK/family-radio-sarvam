import Link from "next/link";
import { SiteCoil, SiteNav } from "@/components/Site";
import { Arrow } from "@/components/ui";
import { COLORS, sitePad } from "@/lib/design";

export const metadata = { title: "Nothing on this station" };

export default function NotFound() {
  return (
    <main className={`on-dark relative flex min-h-dvh flex-col justify-between gap-[72px] overflow-hidden bg-kumkum pb-14 pt-7 text-white ${sitePad}`}>
      <SiteCoil color={COLORS.ink} turns={3} right={-200} top={30} size={900} />
      <SiteNav dark />
      <div className="relative flex max-w-[760px] flex-col items-start gap-7">
        <h1 className="text-[clamp(56px,10vw,132px)] font-semibold leading-[0.86] tracking-[-0.04em]">Nothing on this station.</h1>
        <p className="text-[22px] leading-[1.4]">This page doesn&apos;t exist, or the link has changed.</p>
        <Link href="/" className="flex min-h-[64px] items-center justify-between gap-[18px] bg-white px-[22px] text-[19px] font-semibold text-ink">
          <span>Back to Family Radio</span>
          <Arrow />
        </Link>
      </div>
    </main>
  );
}
