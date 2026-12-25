"use client";

import { useState } from "react";
import { formatInviteCode, inviteLink, whatsappLink, type Family } from "@/lib/api";
import { Coil } from "./Coil";
import { Button, ButtonLink, TextLink } from "./ui";

/** The invite: the code, a WhatsApp share button and a copy button. */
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
    <main className="flex flex-1 flex-col">
      <section className="relative overflow-hidden bg-turmeric px-6 pb-40 pt-5 text-ink">
        <Coil color="#d7301f" className="pointer-events-none absolute -bottom-[25%] -right-[15%] w-3/4" />
        <div className="relative">
          <TextLink href="/today">{firstTime ? "Skip for now" : "Back to today"}</TextLink>
          <h1 className="mt-10 text-6xl">Now, bring everyone in.</h1>
          <p className="mt-5 text-lg">Send this link to your family group. They tap it and they&apos;re in.</p>
        </div>
      </section>
      <section className="space-y-4 px-6 py-6">
        <p className="font-semibold">Invite code</p>
        <p className="text-4xl font-semibold tracking-tight">{formatInviteCode(family.invite_code)}</p>
        <ButtonLink tone="ink" href={whatsappLink(family)} external>Share on WhatsApp</ButtonLink>
        <Button tone="white" className="border-2 border-ink" onClick={copy} icon={null}>
          {copied ? "Link copied" : "Copy the link"}
        </Button>
        {firstTime && <ButtonLink href="/today">Go to today</ButtonLink>}
      </section>
    </main>
  );
}
