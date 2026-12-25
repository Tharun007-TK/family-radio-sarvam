import { SiteCoil, SiteFooter, SiteNav } from "@/components/Site";
import { COLORS, sitePad } from "@/lib/design";

// Every promise here is checked by an automated test in api/tests/test_api.py:
// family checks and one-hour audio links, long random invite codes, delete removes the recording,
// its words and every show that used it. The app has no voice copying at all.
const PROMISES = [
  { title: "Only your family can listen", text: "Every request is checked against your family. Audio links stop working within an hour." },
  { title: "You need an invite to join", text: "Invite codes are long and random. Share yours only with people you want in the room." },
  { title: "Sarvam processes the audio", text: "Your recordings and words are sent to Sarvam to be written down, scripted and voiced." },
  { title: "Delete means delete", text: "Remove your note and we remove the recording, the text and any show that used it." },
  { title: "No copied voices", text: "The host is a synthetic voice. We never imitate a family member's voice." },
];

export const metadata = { title: "Privacy · Family Radio" };

export default function Privacy() {
  return (
    <div className="min-h-dvh bg-white text-ink">
      <header className={`relative flex min-h-[560px] flex-col justify-between gap-[72px] overflow-hidden bg-lotus pb-14 pt-7 ${sitePad}`}>
        <SiteCoil color={COLORS.ink} turns={3} right={-40} top={40} size={760} />
        <SiteNav current="/privacy" />
        <h1 className="relative max-w-[640px] md:max-w-[min(640px,62%)] text-[clamp(52px,8vw,100px)] font-semibold leading-[0.88] tracking-[-0.04em]">
          What&apos;s said at home stays at home.
        </h1>
      </header>

      <section className={`pb-10 pt-20 ${sitePad}`}>
        {PROMISES.map((p) => (
          <div key={p.title} className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-x-12 gap-y-3 border-t-[3px] border-ink pb-12 pt-5">
            <h2 className="text-[clamp(28px,3vw,38px)] font-semibold leading-[1.05] tracking-[-0.03em]">{p.title}</h2>
            <p className="text-[19px] leading-[1.4]">{p.text}</p>
          </div>
        ))}
      </section>

      <SiteFooter />
    </div>
  );
}
