# Handoff

State of Family Radio, checked on 26 December 2026. Phases 1 and 2 are done. Phase 3 is built and
deployed but not yet tried on real phones. Phase 4 has not started.

## Live links
- Web app (Vercel): https://familyradio.vercel.app
- API (Render, free plan, Docker, Oregon): https://family-radio-sarvam.onrender.com (`/health`, `/docs`)
- Repository (public): https://github.com/Tharun007-TK/family-radio-sarvam
- Database and audio: Supabase. Tables `families`, `members`, `notes`, `episodes`, `sarvam_costs`,
  with row level security and no policies (only the API's secret key can read them). One private
  bucket `audio`. Migration in `supabase/migrations/`.

The free Render server sleeps when idle. The first request after a quiet spell takes up to a minute;
the web app shows a "waking up" message and retries for 90 seconds.

## What works (checked)
- **Tests:** 73 pass with the fake Sarvam client (`uv run pytest`, run on 26 Dec). They spend no credits.
- **Live, two phone-sized browser windows on 26 Dec**, real Sarvam, with two recordings from the
  git-ignored `data/` folder used as the microphone:
  - create a family; the WhatsApp invite link is correct
  - join from the invite link, which greets you with the family's name
  - record and send a note in each window (auto stop at 29 s, shows "29 seconds, Tamil")
  - make a Tamil show (script in spoken Tamil, 95 s MP3 from a signed link) that plays
  - the second window gets the same show file, so the second listen costs nothing
  - "Call now" has the right `tel:` link for the person suggested; the card is hidden for that
    person themselves
  - send with the network off: "No signal. Your note is safe." The note sends by itself once
    the network is back
  - the test family and its audio were deleted afterwards
- **Earlier checks against a local fake API:** microphone refused screen, Family page, deleting a note,
  and the waking message when the API is down.
- **Live site build:** points at the Render API (not localhost), and every page returns 200.
- **API allows the web app:** a CORS preflight from https://familyradio.vercel.app is allowed.
- **No secrets or audio in Git:** no `.env`, audio or `data/` files are tracked now or in any commit.

## What is broken or not set
- Nothing known to be broken.
- The Render **Health Check Path** is still empty. It must be set to `/health` by hand in the Render
  dashboard (Settings → Health Checks). The Render tools available here cannot change it.

## Never tested
- A real iPhone or Android phone: real microphone, iPhone's mp4 recording, the dialler opening.
- Real family members using it.
- An English show on the live server. (English episodes were made from the command line in Phase 1.)
- The web app's "show failed", "daily limit reached" and "no notes yet" screens on the show page.
- Reduced motion and screen readers, beyond the labels seen in browser snapshots.

## "Done when" checklist

### Phase 1: Foundation
| Item | Result |
|---|---|
| Tests pass without using credits | Passed (73 tests, fake client) |
| One real Tamil note makes a Tamil and an English episode | Passed (Phase 1 command line run; files in the git-ignored `api/out/`) |
| `git status` shows no `.env` or audio files | Passed (checked again 26 Dec, including history) |
| The public GitHub repo has its first commit | Passed (repo is public; first commit `ccec33a`) |

### Phase 2: Backend
| Item | Result |
|---|---|
| The online API can create a family, accept a note and return an episode | Passed (live checks on 25 and 26 Dec) |
| The cross-family tests pass | Passed (`test_another_family_cannot_see_read_or_delete_anything`) |
| Asking for the same episode twice costs nothing the second time | Passed (tests, and the live two-window test) |

### Phase 3: Working app
| Item | Result |
|---|---|
| Two real phones join the same family and record | Not checked. Passed in two phone-sized desktop browser windows only |
| Both can play the show | Not checked on phones. Passed in the two browser windows |
| "Call now" opens the phone dialler | Not checked. The `tel:` link is correct |
| Three family members have tried it, and their problems are written down | Not checked |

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

**Tests:** `cd api && uv run pytest` (fake Sarvam client, never spends credits).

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
  `ENGLISH_TTS_MODEL`, `ENGLISH_TTS_SPEAKER`
- `SUPABASE_DB_URL` exists only in the local `api/.env`, for running migrations. It gives full control
  of the database: never add it to Render, Vercel or Git.

**Web** (Vercel settings, `web/.env.local` locally): `NEXT_PUBLIC_API_URL`. Next.js bakes it in at
build time, so redeploy after changing it.

## Decisions that differ from CLAUDE.md or PLAN.md
- **The show title and call reason are in the show's language** (decided 28 December, replacing an
  older "always English" rule that hid the reason in every live Tamil show). Tamil show: Tamil title
  and Tamil reason, shown in Noto Sans. English show: English title and reason. If an English show's
  title or reason has Indian-script letters, the title becomes the fallback "Today on Family Radio" and
  the reason is hidden. Neither ever fails a show. The log says which rule failed, never the text.
  Do not bring back an English-only check.
- **The family page is split into two screens.** PLAN.md asks for one "Family" screen with today's
  notes and the Record button. That became **Today** (notes, Speak, Listen) and **Family** (members,
  invite, listening language, delete my note, leave). That kept the recording screen simple.
- **No language dial yet.** CLAUDE.md's signature control is the tuning dial. Phase 3 asked for simple
  styling, so the show has a plain Tamil/English toggle and the Family page has a select. The dial
  belongs to Phase 4.
- **The listening language is saved on each phone** (in the browser), and starts from the language
  chosen when joining. There is no API endpoint to change a member's language; keeping it on the phone
  avoided adding one.
- **Extra checks on the script**, beyond CLAUDE.md: every text field must be non-empty (`minLength: 1`
  in the schema), a reply that copies the `<name>` placeholder from the prompt is rejected, host lines
  are capped at 300 characters, and failed tries are logged by length only, never the family's words.
  All were added after real Sarvam runs returned empty or copied fields.

## Sarvam credits used
- Logged by the live API in `sarvam_costs`: **₹5.43** over 26 calls (speech to text ₹1.25,
  script ₹0.25, voice ₹3.93). These are the API's own estimates.
- The Phase 1 command line runs and some local script probes were not logged in that table, so the
  real total is somewhat higher. The Sarvam dashboard has the exact figure.

## Next three things
1. **Finish Phase 3:** one person tries it on a real iPhone and a real Android phone using the
   checklist in `web/README.md` (about ₹2 to ₹4), then three family members try it and their problems
   are written down here.
2. **Set the Render Health Check Path to `/health`** in the dashboard.
3. **Start Phase 4 (PLAN.md):** the tuning dial, the recording state, a player that shows whose voice
   is playing, and a sample show on the home page that plays while the API is asleep.
