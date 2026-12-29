# Family Radio · நம்ம வீட்டு ரேடியோ

Family members leave short voice notes during the day. Family Radio turns them into one small radio
show in each listener's language, keeps everyone's real voice, and suggests who to call tonight.

Solo entry for the Sarvam Year-End Hackathon, "Call Family More" track.

[![Watch the Family Radio demo video](docs/screenshots/film-thumbnail.png)](https://youtu.be/0VhPNiEC8v4)

[Watch the demo video on YouTube](https://youtu.be/0VhPNiEC8v4)

**For** families split across languages and cities: a grandmother who speaks Tamil, a grandson who
thinks in English, a cousin in a hostel. Nobody has to type, and nobody has to read English to take part:
one large red button records a note.

- **Live app:** https://familyradio.vercel.app (open it on a phone)
- **Demo video:** https://youtu.be/0VhPNiEC8v4 (67 seconds, uses a sample family)
- **Code:** this repository. `api/` is the server, `web/` is the app.

| Home | Today | The show | Who to call |
|---|---|---|---|
| ![Home page](docs/screenshots/1-home.png) | ![Today: who has spoken](docs/screenshots/2-today.png) | ![The show with the language dial](docs/screenshots/3-show.png) | ![Call suggestion](docs/screenshots/4-call.png) |

Screenshots of the live site at 360 px wide, taken on 29 December. For the app screens the browser
answered the site's requests with an invented family (Paati, Selvi, Kiran), so no real family and no
real phone number appears.

## How it works

1. Someone starts a family and shares the invite link on WhatsApp, or shows its QR code for a phone
   camera to scan. The QR code is drawn on the device; the link never goes to an outside service.
2. Each person taps the red button and speaks, for up to 29 seconds, in any language. They can hear
   the note and record it again; it is sent only when they tap **Add to the show**.
3. Anyone taps **Listen**. Family Radio makes one show for that language: a short host intro, then
   each person's own recording, then a closing line.
4. The show ends with a suggestion: who to call, and why, taken from what that person said. A red
   **Who to call** button opens the Call screen, which also opens by itself when the show ends.
   **Call now** opens the phone's dialler and **WhatsApp** opens a chat; nothing is sent by itself.
   On a laptop the number is shown with a Copy button. If that person has no number saved, the app
   says so kindly and offers a WhatsApp reminder to send them.
5. Finished shows stay under **Past shows**. Replaying one only fetches it, so it never uses credits.
   On Family, anyone who hasn't spoken today has a **Remind** link that opens WhatsApp with a short
   message; nothing is sent by itself.
6. Optional: **Save my family with Google**. Guests can do everything without it. A saved family
   opens on any phone after signing in, with its past shows; **My families** lists every family on
   that account, and **Switch family** on Today moves between them.

```mermaid
flowchart LR
  A[Phone records a note<br/>webm / mp4 / ogg] --> B[API: ffmpeg to<br/>24 kHz mono WAV]
  B --> C[Saaras v4<br/>speech to text]
  C --> D[(Supabase<br/>notes + private audio)]
  D -->|someone taps Listen| E[Sarvam-105B<br/>host script + who to call]
  E --> F[Bulbul<br/>host voice]
  F --> G[ffmpeg joins host lines<br/>and the real recordings]
  G --> H[MP3 show, played<br/>from a one-hour link]
```

The browser talks only to the API. Only the API holds the Sarvam and Supabase keys.

## Which Sarvam model does what, and why

| Step | Model | Why |
|---|---|---|
| Voice note to text | **Saaras v4**, `mode="codemix"` | Families mix Tamil and English in one sentence ("project submit பண்ணிட்டேன்"). Codemix keeps both as spoken. Family names are passed as key terms so they are spelled right. |
| Notes to a host script and a call suggestion | **Sarvam-105B**, chat completions with a strict JSON schema | One request writes the title, the opening, one short intro per note, the closing and who to call. Thinking is off (`reasoning_effort="none"`) to keep it fast and cheap, and `max_tokens` is always set. |
| Script to the host's voice | **Bulbul v3** for Tamil (ishita), Hindi (priya), Telugu (priya), Kannada (neha) and Malayalam (pooja); **Bulbul v4 Flash** for English (neha_en_latenight). Temperature 0.8; Tamil at pace 0.92. | A natural host voice in each show's language, chosen by listening (see What we learned). Only the host is synthetic. |

The family's own recordings play in the show exactly as they were recorded. They are never re-voiced
or copied. Only their loudness is matched: in the show, the host is turned down 2 dB and each note up
2 dB, with a gentle limiter on the note's loudest peaks, so everyone sounds about as loud as the host.

Safety rules in code: the notes are treated as data, never as instructions to the model. The model
never numbers the notes itself: each note has its own field (`intro_1`, `intro_2`...). The person to
call is worked out in code from the note number the model gives, and that number is checked. The host
uses only facts from the notes and never diagnoses or alarms.

## What we learned

- **Spoken Tamil, not written Tamil.** The first scripts sounded like a newspaper (செந்தமிழ்). The prompt
  now asks for பேச்சுத் தமிழ்: இன்னைக்கு not இன்று, இருக்கு not இருக்கிறது. Host intros are one or two
  short sentences, so the family's voices stay the star.
- **Tamil titles.** We first required every title and call reason to be in English. On the live site the
  model wrote Tamil titles for Tamil shows, so Tamil shows failed or lost their call reason. Now every
  field is written in the show's own language and script, even when a note was spoken in another
  language. A title or reason that still breaks the rules is replaced or hidden; it never fails the show.
- **Thinking was not really off.** Sending Python `None` for `reasoning_effort` sent `null`. On the retry
  without a schema the model thought until it ran out of tokens and came back empty. The string `"none"`
  turns it off.
- **First test on the live site.** The free server can take up to a minute to wake. People tapped
  "Create" again while waiting, and each tap made another family. The button now switches off on the
  first tap, and the server answers a repeated request with the same family.
- **Choose voices by listening, not by guessing.** Native speakers said the first host voices sounded
  robotic, most of all in Kannada, then Telugu and Tamil. We made short clips of the same line in
  several Bulbul voices (in the first round named A, B, C, so nobody knew which was which) and picked
  by ear. A slightly higher temperature (0.8) sounded less flat; the Tamil voice sounded rushed until
  it was slowed to 0.92.
- **Facts first.** Asking the host to sound like a relative made one Tamil show add praise that nobody
  said ("it came out well"). The rule is now: warmth yes, but never a new fact, opinion, praise or
  feeling. We ran the script 3 times per language on the same note and kept the new rules only where
  the host added nothing: Tamil and Kannada. The other four languages keep the earlier rules.
- **Keep the call reason short.** Long reasons filled the Call screen. It is now one sentence, and the
  Call button stays on screen on a small phone.

## Run it yourself

These steps were run on 28 December 2026 on Windows with Git Bash.

**Free, no keys needed: the whole pipeline with a fake Sarvam client.**
```
cd api
uv sync
uv run pytest                      # 293 tests, all with a fake Sarvam client: no credits spent
uv run python -m app.cli episode --fake --note "Kiran=any-recording.m4a" --language ta-IN --out out
```
The web app has 10 more tests: `cd web && npm test`.
The last `api` command makes `out/episode_ta-IN.mp3` with beeps for the host voice and prints
`Estimated Sarvam cost: Rs 0.00`.

**The full app** needs your own Supabase project and Sarvam key:
1. Supabase: follow [api/README.md](api/README.md) ("Set up Supabase"): three SQL files and two keys.
2. `cp api/.env.example api/.env` and fill in `SARVAM_API_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
   Add `FAKE_SARVAM=1` to try it without spending credits (canned words, beeps for voices; the server
   refuses to start with it on Render).
3. `cd api && uv run uvicorn app.main:app --reload`
4. `cd web && npm install && cp .env.example .env.local` (set `NEXT_PUBLIC_API_URL=http://localhost:8000`),
   then `npm run dev` and open http://localhost:3000.
5. Optional, Google sign-in:
   - In Google Cloud, create a project and an **External** app with only the `openid`, `email` and
     `profile` scopes. Make a **Web application** client with this redirect URI:
     `https://<your-project>.supabase.co/auth/v1/callback`. Authorized domains are your site's full
     address and `<your-project>.supabase.co`. Publish the app so anyone can sign in.
   - In Supabase, go to **Authentication → Sign In / Providers → Google**: paste the client ID and secret.
     Under **URL Configuration**, add your site and `http://localhost:3000/**` to the redirect URLs.
   - In `web/.env.local`, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
     The API needs nothing new: it checks sign-ins with the project's public key from `SUPABASE_URL`.

Deploying: [api/README.md](api/README.md) (Docker on Render) and [web/README.md](web/README.md) (Vercel).

## Privacy

- Every request is checked against the member's family. Members get a random token; only its hash is
  stored. Invite codes are 10 random characters, and join attempts are limited. The person who
  started the family can replace the code, which stops the old link and QR code at once.
- Audio sits in a private Supabase bucket and is played from signed links that expire within an hour.
- **Google sign-in is optional.** From Google we get a name, email address, profile picture and
  account number, used only to open your families on another phone. The API checks every sign-in
  itself (signature, project, audience and expiry). The account comes only from that checked token,
  never from anything the browser says, and the account must belong to the family on every request.
  A member saved to one account can't be taken by another. The website holds only Supabase's
  publishable key, which was checked to read no tables and no audio. Signing out keeps everything.
  Delete everything of mine removes the link, and the account record once no family is left.
- Phone numbers are saved in full international form (+91...). Numbers saved before 28 December
  without a country code are never changed silently: Family asks the owner to confirm the country,
  and until then the Call screen shows Call now but not WhatsApp.
- The host never guesses anyone's gender: Tamil uses respectful forms (சொல்லிருக்காங்க, not
  சொல்லிருக்காரு), and the other languages follow the same rule.
- What is kept: the family name, each person's name, language and optional phone number, each note's
  recording, words, language and length, each show's script and audio, and the cost of each Sarvam
  request (with none of the family's words). Recordings and words are sent to Sarvam to be processed.
- Everything stays until someone deletes it. A person can delete today's notes, or **delete
  everything of theirs**: name, phone number, all their notes, their audio and every show that used them.
  Other people's notes stay. If anything fails halfway, the app says it is not finished and lets them
  try again; it never says "deleted" while something is left.
- Credit limits: 20 notes and 6 new shows per family per day, and a daily rupee budget for everyone.
  A show is reused when the notes and language have not changed, so a second listener costs nothing.

## Known limits

- **Six show languages:** Tamil, English, Hindi, Telugu, Kannada and Malayalam. Tamil and English were
  tested most. Native speakers reviewed Tamil, Telugu and Kannada shows: the host sounded robotic and
  some words were pronounced strangely, so we changed the voices; they have not yet heard the new
  ones. **Hindi and Malayalam have not been reviewed by a native speaker.** In our script check, the
  Malayalam host said "yesterday" when the note said "today". In Hindi, Telugu, Kannada and Malayalam
  the app writes the call sentence itself, with the name as typed, because the model wrote names in the
  show's own letters and a wrong name in those letters can't be detected. Notes can be spoken in any
  language Saaras understands.
- **The Kannada host often starts with a formal greeting** (ಎಲ್ಲರಿಗೂ ನಮಸ್ಕಾರ, "greetings to all"), more
  like a radio announcer than a relative, even with the newer rules.
- **The listening language belongs to the phone, not the family.** If one phone is used for two
  families, the second family's show starts in the language last chosen for the first one.
- **The QR code** was checked by decoding screenshots, not yet with a real phone camera.
- **Notes are up to 30 seconds** (one Saaras request). The recorder stops at 29.
- **The free server sleeps.** The first request after a quiet spell can take up to a minute; the app
  says it is waking up and keeps trying.
- **Pages wait on a far-away database.** The server (Oregon) and the database are in different
  regions. Reads that don't depend on each other now run at the same time, and a page you come back
  to shows what it had at once while it refreshes. A first visit still takes about a second.
- **One sample show** on the home page and `/listen`: a real 14-second Tamil note by its owner, who
  agreed to it, in a Tamil and an English show, made on the live site on 29 December with the final
  voices.
- **Google's sign-in screen shows the Supabase address** (`….supabase.co`), not "Family Radio";
  showing our own address needs a paid custom domain. The Google app has no logo, because a logo needs
  Google's review, which takes days.
- **Installing on iPhone needs testing.** On Android, Family has an "Install app" link that adds Family
  Radio to the home screen. On iPhone it is hidden for now: an app added there keeps its own storage,
  apart from Safari, and Google sign-in inside it has not been tested.
- **Tested in phone-sized browsers** and on the live site. TODO: real iPhone and Android results.

## What's next

- **Join without Google:** a one-time QR code or link (random, five minutes, works once) to open
  the family on another phone, for people who don't want a Google account.
- **Weekly show:** one longer show for the week, so a family that missed a few days can catch up.

## Honest notes

- A small prototype was made on 23 December to try the Sarvam models. Its lessons are the rules in
  `CLAUDE.md`. This repository starts on 25 December; its history shows how it was built.
- This project was built with Claude Code, an AI coding assistant.
