"use client";

import { useState, type CSSProperties } from "react";
import { COLORS, dp } from "@/lib/design";
import { formatInviteCode, inviteLink, whatsappLink, type Family } from "@/lib/api";
import { Coil } from "./Coil";
import { ButtonLink, TextLink } from "./ui";
import { WideCoil, wideTitle } from "./Wide";

/** The invite: the code and a WhatsApp share button. Copying the link is there for laptops without WhatsApp. */
export function InviteBlock({ family, firstTime = false }: { family: Family; firstTime?: boolean }) {
  const [copied, setCopied] = useState(false);
  const heading = wideTitle(60, 0.92);

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteLink(family));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    // Phone: the invitation on turmeric, the code and share button on a white panel below.
    // From 768 px: the two side by side, as on the website's Create screen.
    <main className="relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-turmeric text-ink md:flex-row">
      <Coil color={COLORS.kumkum} at={{ left: 70, top: 250, size: 470 }} className="md:hidden" />
      <WideCoil color={COLORS.kumkum} />
      <section className="relative flex flex-col gap-[18px] px-6 pb-[var(--pb)] pt-5 md:flex-1 md:justify-between md:px-[5%] md:pb-14 md:pt-7"
        style={{ "--pb": dp(300) } as CSSProperties}>
        <div>
          <TextLink href="/today">{firstTime ? "Skip for now" : "Back to today"}</TextLink>
        </div>
        <div className="flex flex-col gap-[18px] md:gap-6">
          <h1 className={heading.className} style={heading.style}>Now, bring everyone in.</h1>
          <p className="text-[19px] leading-[1.4] md:max-w-[440px] md:text-[22px]">Send this link to your family group. They tap it and they&apos;re in.</p>
        </div>
      </section>
      <section className="relative mt-auto flex flex-col gap-4 bg-white px-6 pb-7 pt-6 md:mt-0 md:flex-1 md:justify-center md:px-[5%] md:py-14 md:[&>*]:max-w-[480px]">
        <p className="text-[17px] font-semibold">Invite code</p>
        <p className="text-[34px] font-semibold leading-none tracking-[-0.02em]">{formatInviteCode(family.invite_code)}</p>
        <ButtonLink tone="ink" href={whatsappLink(family)} external>Share on WhatsApp</ButtonLink>
        <div>
          <TextLink onClick={copy}>{copied ? "Link copied" : "Copy the link"}</TextLink>
        </div>
      </section>
    </main>
  );
}
