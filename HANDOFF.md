# Handoff

State of Family Radio on 28 December 2026 (night). Phases 1 to 4 and Prompts 6, 7A, 7B and 8A are built and live. Phase 5 (finish and submit)
is in progress: the fixes from the audit and the README are done; the final check is due on 29 December.

## Live links
- Web app (Vercel): https://familyradio.vercel.app
- API (Render, free plan, Docker, Oregon): https://family-radio-sarvam.onrender.com (`/health`, `/docs`)
- Repository (public): https://github.com/Tharun007-TK/family-radio-sarvam
- Database and audio: Supabase. Tables `families`, `members`, `notes`, `episodes`, `sarvam_costs`,
  with row level security and no policies (only the API's secret key can read them). One private
  bucket `audio`. Migrations `0001` to `0003` in `supabase/migrations/`, all applied to the live
  database. `0003` adds `members.auth_user_id` for Google sign-in.
- Sign-in: Supabase Auth with Google. Google Cloud project "Family Radio", published (In production),
  with only the email and profile scopes and no logo. The client secret is only in Supabase.

The free Render server sleeps when idle. The first request after a quiet spell takes up to a minute;
the web app shows a "waking up" message and retries for 90 seconds.

## Passed (checked)
- **Visitor address (29 Dec):** rate limits use Cloudflare's `CF-Connecting-IP`. Live check with a
  wrong invite code: a faked `X-Forwarded-For` was logged as `forwarded entries=4, matches the entry
  Cloudflare added=yes`; a faked `CF-Connecting-IP` is refused by Cloudflare (403, error 1000) before
  it reaches us. The join limit is per visitor again and the new-family limit is on.
- **Faster pages (29 Dec), live, 360 px browser:** `/me` 1.69 s to 1.11 s (median of 15);
  `/episodes` 0.95 to 0.81 s. First visit to Today, Family or Show: about 1.8 to 2.4 s before, about
  0.8 to 1.2 s after. Coming back to a page: about 0.2 s (saved copy, refreshed quietly).
- **Tests:** 267 pass with the fake Sarvam client (28 Dec, after Prompt 8A). Web: lint, type check
  and production build pass.
- **Live full flow, 28 Dec, with a brand-new family and real Sarvam** (before the last fixes below):
  create, record a Tamil note, a Tamil show (Tamil title, thinking off, first try) and an English show
  (English title and reason, first try); a second member sees "Who to call" and the Call screen.
  The test family, its note, audio and both shows were deleted afterwards.
- **Call reason:** six script-only runs (3 Tamil, 3 English): 6 of 6 usable, 53 to 107 characters.
  At 360 x 640 the Call button stays on screen even with a 141-character Tamil reason (checked with
  invented data on the web app).
- **Delete everything of mine:** tests for one member leaving while others stay, the last member
  leaving, a show being made at that moment, and storage failing halfway (never says "deleted" while
  something is left; a retry finishes). Live: a new family with no notes was deleted (204), then its
  token was refused (401).
- **Access between families:** another family gets 404 or 401 on the live API (audit, 28 Dec).
- **No secrets, recordings or phone numbers in Git**, in any commit (audit, 28 Dec).
- **Logs:** Sarvam cost lines appear on Render; database addresses and `httpx` request lines do not.

## Failed or not set
- **Render Health Check Path** is still empty. Set it to `/health` by hand: Render dashboard >
  family-radio-sarvam > Settings > Health Checks. The Render tools here cannot change it.

## Never tested
- The full live flow **after** the 28 December fixes (shorter reason, call note, delete everything).
- A real iPhone or Android phone, on mobile data: microphone, iPhone mp4 recordings, the dialler.
- Real family members using it.
- Reduced motion and screen readers, beyond the labels seen in browser snapshots.

## Phase 5 "Done when"
| Item | Result |
|---|---|
| The live link works from a phone on mobile data | Not checked |
| The full flow works with a brand-new family | Passed on 28 Dec before the last fixes; repeat on 29 Dec |
| At least 400 credits remain | Not checked here: see the Sarvam dashboard |
| The submission is confirmed | Not done |

## How to run

**API** (`api/`, Python 3.12 with uv):
```
cd api
uv sync
cp .env.example .env          # then fill in the values yourself
uv run uvicorn app.main:app --reload     # http://127.0.0.1:8000/docs
```
Free try of the pipeline with the fake client:
`uv run python -m app.cli episode --fake --note "Name=file.m4a" --language ta-IN --out out`

**Tests:** `cd api && uv run pytest` (145 tests, fake Sarvam client, never spends credits).

**Web app** (`web/`, Next.js 16):
```
cd web
npm install
cp .env.example .env.local    # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                   # http://localhost:3000
```
Next.js 16 differs from older versions; read `web/AGENTS.md` and `node_modules/next/dist/docs/`
before changing web code. `next build` must run before `tsc`, because it generates route types.

More detail: `api/README.md` (Supabase, Render) and `web/README.md` (Vercel, phone test checklist).

## Environment variables (names only)

**API** (`api/.env` locally, Render settings online):
- Required: `SARVAM_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `WEB_ORIGINS`
  (on Render it is set to the Vercel address; locally it defaults to `http://localhost:3000`)
- Optional, with defaults in `api/app/config.py`: `DAILY_RUPEE_LIMIT`, `NOTES_PER_FAMILY_PER_DAY`,
  `EPISODES_PER_FAMILY_PER_DAY`, `SCRIPT_MAX_TOKENS`, `TAMIL_TTS_MODEL`, `TAMIL_TTS_SPEAKER`,
  `ENGLISH_TTS_MODEL`, `ENGLISH_TTS_SPEAKER`, `FAMILY_LIMIT_ON` (on unless set to 0), `FAMILIES_PER_IP_PER_HOUR`
- `SUPABASE_DB_URL` exists only in the local `api/.env`, for running migrations. It gives full control
  of the database: never add it to Render, Vercel or Git.

**Web** (Vercel settings, `web/.env.local` locally): `NEXT_PUBLIC_API_URL`, and for Google sign-in
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (both public; sign-in is hidden
when they are empty). Next.js bakes them in at build time, so redeploy after changing them. The
secret key never goes in `web/`.

## Decisions that differ from CLAUDE.md or PLAN.md
- **The show title and call reason are in the show's language** (decided 28 December, replacing an
  older "always English" rule that hid the reason in every live Tamil show). Tamil show: Tamil title
  and Tamil reason, shown in Noto Sans. English show: English title and reason. If an English show's
  title or reason has Indian-script letters, the title becomes the fallback "Today on Family Radio" and
  the reason is hidden. Neither ever fails a show. The log says which rule failed, never the text.
  Do not bring back an English-only check.
- **The family page is split into two screens.** PLAN.md asks for one "Family" screen with today's
  notes and the Record button. That became **Today** (notes, Speak, Listen) and **Family** (members,
  invite, listening language, delete today's notes, delete everything of mine, sign out). That kept the recording screen simple.
- **The listening language** is saved on each phone (in the browser), so it changes at once, and since
  Prompt 6.2 also to the member's details (`PATCH /me`).
- **The family's creator is its first member** (Prompt 6.2), not a database column: the family and that
  member are made together, before anyone can join. If they leave, the earliest remaining member takes
  over. Only the creator can rename the family or replace the invite code.
- **Hindi, Telugu, Kannada and Malayalam: the app writes the call sentence** (`CALL_LINES` in
  `api/app/script.py`) with the name as typed. The model wrote names in the show's own letters, so the
  typed-name check failed good shows. Tamil and English still check the model's own closing.
- **Extra checks on the script**, beyond CLAUDE.md: every text field must be non-empty (`minLength: 1`
  in the schema), a reply that copies the `<name>` placeholder from the prompt is rejected, host lines
  are capped at 300 characters, and failed tries are logged by length only, never the family's words.
  All were added after real Sarvam runs returned empty or copied fields.

## Added on 28 December (afternoon)
- Four more show languages: Hindi, Telugu, Kannada, Malayalam (Bulbul v3, speaker `shubh`).
  Real script check about Rs 0.7 in total.
- Prompt 6: **6.1** Past shows (`GET /episodes`, `/show?id=`; replay never makes a show, its dial has
  one station), **6.2** Edit my details and rename the family (`PATCH /me`, `PATCH /family`), **6.3**
  invite QR code (qrcode 1.5.4, drawn on the device) and replace the code (`POST /family/invite-code`),
  **6.5** Remind on WhatsApp. **6.4** already existed and was checked. **6.6** (another device) left out.
- No database change was needed.
- **Live checks after the push (28 Dec):** 17 of 17 API checks for 6.2, 6.3 and access between
  families; the new screens in a phone-sized browser; Remind opens a direct chat for a + number.
  **One real Hindi show** (about Rs 0.89, script on the first try, thinking off): it appeared in Past
  shows and replayed from the list with only GET requests, a one-station dial and a signed audio link.
  All test families were deleted through "Delete everything of mine".
- **Not yet checked:** scanning the QR with a real phone camera; a native speaker's view of the four
  new languages; replaying a show made before 26 December (no timeline) on the live site.

## Added on 28 December (evening)
- **Prompt 7A, calling and phone numbers:**
  - **Call screen:** Call now (dialler); WhatsApp (a chat, nothing sent); on a laptop, the number with
    Copy. With no number: a kind message and a WhatsApp reminder.
  - **Who to call** is a red button on the Show screen. It is hidden when the listener is the person
    suggested.
  - **Phone field:** a country code box, starting on +91, on Create, Join and Edit. The API saves
    `+<code><number>` (8 to 15 digits) and refuses a number without a country code.
  - **Older numbers without a code** are never changed silently. Family asks the owner which country
    they're from; until then WhatsApp is hidden. `PATCH /me` changes only the fields sent.
  - **Gender:** the script never guesses anyone's gender, in every language.
  - **Dial:** the laptop dial uses 18 degrees between stations, so all six languages show. Before,
    only four or five did. The phone keeps 360/11.
- **Prompt 7B, optional Google accounts:**
  - **How a sign-in is checked:** the API checks each Supabase sign-in token itself, with the project's
    public ES256 key from its JWKS address (`app/accounts.py`). A signed-in request sends the token
    and `X-Family-Id`. The API opens that family only if the account is linked to one of its members.
  - **New routes:** `GET /account/families`; `POST /account/link` (guest token plus `X-Account-Token`).
    Create and Join link at once when signed in.
  - **Linking rules:** a linked member can't be taken by another account, and an account has one place
    per family (a unique index).
  - **Deleting:** Delete everything of mine removes the account record once no family is left.
  - **Website:** Save my family with Google, My families (`/account`), and Switch family on Today.
    Someone signed in who creates a family sees their families first. Expired and cancelled sign-in
    screens. The Privacy page is updated.
  - **Before the publishable key went live:** read-only SQL confirmed RLS is on with no policies on all
    5 tables and a private bucket. A live test with the key read 0 rows, while the database held 8
    families and 23 audio files. The key could not list or open audio, or reach the auth schema.
  - **Checked by hand:**
    - On the PC: a real Google sign-in, and the cancelled screen.
    - On the user's phone, live: guest to account, second device, two families, another person's
      account, sign out, and delete. The user reported no problems.
  - **Fix found on the way:** the Google redirect URI must be exactly
    `https://<project>.supabase.co/auth/v1/callback`. The authorized domains must be the full addresses
    (`familyradio.vercel.app`, `<project>.supabase.co`), not `vercel.app`.

## Added on 28 December (night): Prompt 8A, fewer taps
- **Taps from Home to hearing the first show** (360 px, fake Sarvam, not counting the microphone
  Allow): creating a family 9 to 6, an invite link 8 to 5, a returning person 3 to 1.
- **Create** asks only for a name and a language. The six languages are large buttons in their own
  scripts, with the phone's language already chosen. The family is called "[Name]'s family" (rename it
  on Family). After Create the person goes straight to the recorder with "Your family is ready."
- **Join** by link is one screen: name, language, "Join and record". The code is never asked again.
- **Phone number** is asked later, on the Show screen under the progress, after the person's first
  note: Add or Not now. If the show is ready while they type, it says "Your show is ready" and waits.
- **After "Add to the show":** one main button, "Listen now". The show plays by itself only if the
  person is still on that screen, the page is visible and they aren't typing, and never twice.
  Otherwise there is one large Play button.
- **Home:** `/` opens Today for members (the last family used, for Google accounts). The landing page
  is at `/welcome`, linked as "About Family Radio" on Family.
- **Today:** Speak and Listen stay in place. Speak is solid before you have spoken today, Listen after.
  One small "Save my family with Google" line until it is saved or dismissed.
- **Safe typing and Back:** typed names survive a failed Create or Join, a reload and Back. A failed
  upload keeps the recording. Back while recording or reviewing asks before throwing the note away.
- **Coil** is never behind text, checked by a pixel script on every page from 320 to 1440 px.
- **Titles and previews:** every page has its own title. An invite link's preview says "Join [family]
  on Family Radio" with the coil picture. The name is cleaned, cut to 40 letters and escaped; the
  invite code and member names are not in the preview.
- **Join repeat guard:** like Create, the website sends one random request ID per join, and the server
  answers a repeat with the same member (in memory, 15 minutes, no database change).
- **Checked on fake Sarvam:** 46 behaviour checks, including a 20-second server start, five quick taps
  on Create and Join, a refused microphone, Back at every step, and failed Create, Join and upload.
- **Checked live after the deploy (commit `6f42443`, no credits spent):** Home, /welcome, How,
  Privacy, Create, the recorder and review (the note was thrown away, never uploaded), Today, `/`
  opening Today, an invite link's preview tags and picture, and Join from that link. No page errors.
  The test family **`686fd60a-9262-4c0f-bd95-3ee95e69011e`** ("Livetest's family", two members, no
  notes) is still in the database: delete it with Delete everything of mine from both test phones, or
  ask before any SQL.
- **Not checked:** a real WhatsApp share (the tags and picture are right; WhatsApp caches previews),
  iPhone Safari autoplay (it will probably show the Play button), real Google sign-in after 8A.
- **Small flaw:** on an empty Today at 360 px, the "Today" heading nearly touches "Past shows".
- **Rolling back** (8A went live on top of `1f9d512`):
  - Vercel: dashboard > familyradio > Deployments > the deployment for `1f9d512` > ... > Instant
    Rollback. Vercel then stops auto-deploying until a deployment is promoted again.
  - Render: dashboard > family-radio-sarvam > Events or Deploys > deploy `dep-dcp3rqgm7kps73a5ptb0`
    (commit `1f9d512`) > Rollback. The API change in 8A (the Join request ID) is optional, so the old
    API also works with the new website.
  - Or in Git: `git revert 1f9d512..6f42443` and push, which redeploys both.

## Added on 28 December (night): Prompt 8B first pass, the landing page
- **Opening**, the same on phones and laptops: "Your family, on air." (always broken after the comma),
  one line, Start your family and I have an invite. The laptop nav doesn't repeat the main button there.
- **Phones** now get the full page: how it works, the six languages in their own scripts, three
  privacy promises (shared with the Privacy page from `web/lib/promises.ts`), and the footer.
- **Sample show** in `web/public/sample/`: one real 14-second Tamil note by its owner, who agreed to it
  being public, and a Tamil and an English show made from it on the live site (about Rs 1.70; the
  test family was deleted). The host calls the speaker "Kavi", a made-up name.
- **The Dial** plays the sample on the landing page. Turning it during the note carries on from the
  same second in the other language. **The bar** shows who speaks when; its heading says "Mostly
  family" only when the numbers do (this sample is 14 of 39 seconds family).
- Links and controls that need the sample (nav Listen, Hear a sample show, the Dial, the bar) appear
  only once `sample.json` exists.
- **To check by ear:** the English closing ("...so they can learn how to make this sambar next time")
  is a little off.

## Added on 28 December (night): Prompt 8B redesign, live
- **Live commit `36b39a8`** (merge of `8b-redesign`). To roll back, reset main to `6ac441c` and push:
  Vercel and Render redeploy from main.
- **One page for phones and laptops:** the opening with the real Dial, "who speaks when" bar, How it
  works (a real piece of the app in each step), the six languages in their own scripts (laptops now
  too), privacy promises (laptops too since `1b23e32`), and "Who will you call today?".
- **One audio player for the whole page** (`web/components/SampleDial.tsx`): the Dial, the bar and
  Hear a sample always agree, and two sounds never play together. Audio loads only after a tap.
- **Checked live, no credits:** 320, 360, 768 and 1440 px; both samples play to the end; Home,
  /welcome, How, Privacy, Create, Record, Today, invite preview and Join. Locally also: keyboard,
  reduced motion, sample with the API blocked, 267 API tests, lint and build.
- **Test family** from this live check: `c9e46b38-8e7d-4b9b-90f2-5d5393b1ffcf` ("Livetest's family",
  2 members, no notes). The 8A one, `686fd60a-9262-4c0f-bd95-3ee95e69011e`, is still there too.
  Neither is deleted yet.
- **Turning the Dial by touch and mouse** (added after the redesign, same night): the dial follows the
  finger's angle; release lands exactly on one language; the nearest grows and turns turmeric, with a
  light vibration; vertical swipes still scroll; two fingers, Play and taps never turn it by accident.
  On Show a turn never makes a show: an existing one opens, otherwise "Make the show in ..." waits for
  a tap. Checked with real touch events at 320, 360 and 768/1024 px (mouse) against the fake API.
  Not checked on a real phone yet.
- **Laptop privacy section** (`1b23e32`): the same three promises as the phone and the Privacy page
  (`web/lib/promises.ts`), three columns on lotus, link to /privacy. The headline breaks only as
  "What's said at home / stays at home.", never leaving "home." alone.
- **First-time hint** (`fd8317d`): "Swipe to change language" on phones, above the pointer; "Drag to
  change language" on laptops, in white inside the wheel under the coil (beside the pointer it touched
  the buttons at 1024 px). Shown once per browser (`family-radio-dial-nudged` in localStorage).
- **Show page fix** (`fd8317d`): the dial moves to the chosen language at once; the check for an
  existing show then opens it or offers "Make the show in ...". Before, quick arrow presses could be lost.
- **Live now: `fd8317d`.** Checked live: the hint at 360 to 1920 px, the laptop privacy section, and the
  landing checks (14/14). To undo only these, reset main to `6fa9814`; the whole redesign, `6ac441c`.
- Phone page is about 5.2 screens long (asked for about 5).

## Added on 29 December: voices, script rules, loudness (live, 18ddb18 and e8831a5)
- **Host voices**, chosen by listening after native speakers called the old ones robotic: Tamil ishita
  (pace 0.92), Telugu priya, Kannada neha, Hindi priya, Malayalam pooja (bulbul:v3); English
  neha_en_latenight (bulbul:v4-flash). All at temperature 0.8. Pace and temperature are now sent.
- **Script rules:** "talk like a relative" and "facts first" only for Tamil and Kannada. In a check
  (3 runs per language, script only, Rs 0.27) the other four added things that weren't in the note,
  so they keep the earlier prompt word for word.
- **Loudness:** host -2 dB, notes +2 dB, gentle limiter on note peaks. Measured live: host -17.9 to
  -19.1 LUFS, note -18.3, no clipping, last word not cut off (Tamil, English, Kannada).
- **Sample show** remade live with these voices. Only show-ta.mp3 and show-en.mp3 are in Git now.
- **Full live check passed** with new test families (all deleted afterwards): Create, invite link,
  WhatsApp message, Join, Record (cancelled, nothing sent), past shows, dial by keyboard, Call screen
  (as a second member), Delete everything, Home sample. Google sign-in opens Google; not completed.
- Rollback for the voice change: c1760bf.

## Next things
1. Record the demo video with the new sample audio and add its link to README.md.
2. Real-phone checks still open: recording a real voice, swiping the dial, Google sign-in to the end,
   Call now and WhatsApp opening, the installed app on Android, iPhone; scan the invite QR with a
   phone camera; a native speaker's view of the new voices, and of Hindi and Malayalam at all.
3. Set the Render Health Check Path to `/health`.
