"use client";

import { useState } from "react";
import { COLORS, dp } from "@/lib/design";
import { formatInviteCode, inviteLink, whatsappLink, type Family } from "@/lib/api";
import { Coil } from "./Coil";
import { ButtonLink, TextLink } from "./ui";

/** The invite: the code and a WhatsApp share button. Copying the link is there for laptops without WhatsApp. */
export function InviteBlock({ family, firstTime = false }: { family: Family; firstTime?: boolean }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteLink(family));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-turmeric text-ink">
      <Coil color={COLORS.kumkum} at={{ left: 70, top: 250, size: 470 }} />
      <section className="relative flex flex-col gap-[18px] px-6 pt-5" style={{ paddingBottom: dp(300) }}>
        <div>
          <TextLink href="/today">{firstTime ? "Skip for now" : "Back to today"}</TextLink>
        </div>
        <h1 className="font-semibold tracking-[-0.04em]" style={{ fontSize: dp(60), lineHeight: 0.92 }}>
          Now, bring everyone in.
        </h1>
        <p className="text-[19px] leading-[1.4]">Send this link to your family group. They tap it and they&apos;re in.</p>
      </section>
      <section className="relative mt-auto flex flex-col gap-4 bg-white px-6 pb-7 pt-6">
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
