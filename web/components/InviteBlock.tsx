"use client";

import QRCode from "qrcode";
import { useEffect, useState, type CSSProperties } from "react";
import { COLORS, dp } from "@/lib/design";
import { OfflineError, api, formatInviteCode, inviteLink, whatsappLink, type Family } from "@/lib/api";
import { Coil } from "./Coil";
import { ButtonLink, ErrorText, TextLink } from "./ui";
import { WideCoil, wideTitle } from "./Wide";

/**
 * The invite link as a QR code, drawn on this device by the qrcode library: the link is never sent to
 * an outside service. People scan it with their usual phone camera, which opens the same link.
 */
function InviteQr({ link }: { link: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // Ink on white with the standard quiet zone, so phone cameras read it easily, even from a laptop screen.
    QRCode.toString(link, { margin: 4, errorCorrectionLevel: "M", color: { dark: "#16120e", light: "#ffffff" } })
      .then((svg) => { if (live) setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`); })
      .catch(() => { if (live) setSrc(null); });
    return () => { live = false; };
  }, [link]);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- a data URL made here; next/image adds nothing
  return <img src={src} alt="QR code of the invite link. Scan it with a phone camera to join." className="size-[220px] [image-rendering:pixelated] md:size-[280px]" />;
}

/** The invite: the code, a QR code and a WhatsApp share button. Copying the link is there for laptops without WhatsApp.
 * The person who started the family can replace the code, which stops the old link and QR code. */
export function InviteBlock({ family: given, firstTime = false, canReplace = false }: {
  family: Family; firstTime?: boolean; canReplace?: boolean;
}) {
  const [family, setFamily] = useState(given);
  const [copied, setCopied] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [replaced, setReplaced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = wideTitle(60, 0.92);

  async function replace() {
    const ok = window.confirm(
      "Make a new invite code? The old link and QR code will stop working. Everyone already in the family stays in.",
    );
    if (!ok) return;
    setReplacing(true);
    setError(null);
    try {
      const { family: fresh } = await api<{ family: Family }>("/family/invite-code", { method: "POST" });
      setFamily(fresh);
      setCopied(false);
      setReplaced(true);
    } catch (e) {
      setError(e instanceof OfflineError ? "No signal, so the code is unchanged. Please try again when you're online." : (e as Error).message);
    } finally {
      setReplacing(false);
    }
  }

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
        {replaced && <p role="status" className="text-[17px]">New code ready. The old link and QR code no longer work.</p>}
        <InviteQr link={inviteLink(family)} />
        <ButtonLink tone="ink" href={whatsappLink(family)} external>Share on WhatsApp</ButtonLink>
        <div className="flex flex-col items-start">
          <TextLink onClick={copy}>{copied ? "Link copied" : "Copy the link"}</TextLink>
          {canReplace && <TextLink onClick={() => { if (!replacing) replace(); }}>{replacing ? "Making a new code…" : "Make a new invite code"}</TextLink>}
        </div>
        <ErrorText message={error} />
      </section>
    </main>
  );
}
