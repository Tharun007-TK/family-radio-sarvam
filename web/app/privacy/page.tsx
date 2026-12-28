import { SiteCoil, SiteFooter, SiteNav } from "@/components/Site";
import { COLORS, sitePad } from "@/lib/design";

// Every line here must stay true. Checked by tests in api/tests/test_api.py: family checks on every
// request, long random invite codes, deleting a note, and "Delete everything of mine" (one member leaving,
// the last member leaving, a show being made at that moment, and storage failing halfway). The one-hour
// audio links are set in api/app/config.py. The app has no voice copying at all. Google sign-in:
// api/tests/test_google_accounts.py (the API checks every sign-in itself; deleting the last family
// deletes the account record).
const PROMISES = [
  { title: "Only your family can listen", text: "Every request is checked against your family. Audio links stop working within an hour." },
  { title: "You need an invite to join", text: "Invite codes are long and random. Share yours only with people you want in the room." },
  {
    title: "What we keep",
    text: "Your family's name and invite code. Each person's name, listening language and phone number, if they added one. Each note's recording, its words, its language and its length. Each show's script and audio. A note of what each Sarvam request cost, with none of your words in it.",
  },
  {
    title: "Where it is kept",
    text: "In a private database and private audio storage at Supabase, which only the Family Radio server can open. Your phone keeps a random sign-in key, your listening language and the last show you heard. If you sign in with Google, it also keeps that sign-in.",
  },
  {
    title: "Signing in with Google is optional",
    text: "You can do everything without it. If you sign in, Google tells us your name, email address and profile picture, and a Google account number. We use them for one thing: to open your families on another phone. Supabase keeps them for the sign-in; our database stores only which family member belongs to that account. We never email you, never see your Google password, and never read anything else in your Google account. Your email is shown only to you.",
  },
  {
    title: "Removing your Google account",
    text: "Signing out keeps everything. Delete everything of mine removes you and the link to your account from that family. When no family is left, your account record, with your name and email, is deleted too.",
  },
  { title: "Sarvam processes the audio", text: "Your recordings and words are sent to Sarvam to be written down, scripted and voiced." },
  {
    title: "It stays until you delete it",
    text: "Nothing is deleted on its own. On the Family page you can delete today's notes, or delete everything of yours at any time: your name, phone number, all your notes, their recordings and words, and every show that used them. Signing out only signs out that phone. It deletes nothing.",
  },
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
