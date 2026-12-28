# Family Radio API

Family members leave short voice notes. This API turns them into one small radio show in each
listener's language, with everyone's real voice inside, and suggests who to call.

The pipeline works from the command line (Phase 1) and behind a web API (Phase 2).

## How a show is made

| Step | What happens | Sarvam product |
|---|---|---|
| 1. Convert | Any phone recording (webm, mp4, ogg...) becomes 24 kHz mono WAV with even loudness. Notes over 30 seconds are refused. | none (ffmpeg) |
| 2. Listen | Each note becomes text, keeping Tamil and English mixed as spoken. Family names are passed as keyterms. | Saaras v4, `codemix` |
| 3. Write | A short host script: title, opening, one intro per note, closing, and which note's speaker to call and why. | Sarvam-105B, strict JSON schema |
| 4. Speak | The host's lines are voiced. The family's recordings are never re-voiced. | Bulbul v3 (Tamil), Bulbul v4 Flash (English) |
| 5. Join | Opening, intro 1, note 1, intro 2, note 2 ... closing, joined with short pauses into one MP3. | none (ffmpeg) |

The code is in `app/`: `audio.py`, `transcribe.py`, `script.py`, `voice.py`, with `episode.py` running
them in order and `cli.py` as the command line. `sarvam.py` is the only file that talks to Sarvam.

## Setup

You need [uv](https://docs.astral.sh/uv/). It installs Python 3.12 and ffmpeg (through `imageio-ffmpeg`) for you.

```
cd api
uv sync
cp .env.example .env     # then add your SARVAM_API_KEY to .env
```

## Run the tests

Tests use a fake Sarvam client, so they never spend credits.

```
uv run pytest
```

## Make a show

Try it free first, with the fake client (the host is a beep):

```
uv run python -m app.cli episode --fake --note "Paati=paati.m4a" --note "Arjun=arjun.webm" --language ta-IN --language en-IN --out out
```

For real, remove `--fake`. Each note is transcribed once, however many languages you ask for. The command
prints each transcript, the title, who to call, and the estimated cost in rupees. The show is saved as
`out/episode_ta-IN.mp3`, with its script in `out/episode_ta-IN.json`.

To compare host voices, speak one line:

```
uv run python -m app.cli say --language ta-IN --model bulbul:v4-flash --speaker <speaker> --text "..." --out sample.wav
```

## The API

The browser only talks to this API. Only this API holds the Sarvam and Supabase keys.

| Endpoint | What it does |
|---|---|
| `POST /families` | Create a family and its first member. Returns the member's token and the invite code. |
| `POST /families/join` | Join with an invite code (limited to 10 tries per 15 minutes per IP address). |
| `GET /me` | The family, its members and today's notes. |
| `POST /notes` | Upload a recording (form field `file`). It is converted, checked and transcribed once. |
| `DELETE /notes/{id}` | Delete your own note, its audio and every show that used it. |
| `POST /episodes` | `{"language": "ta-IN"}`. Returns the existing show if today's notes haven't changed (free), or starts a new one in the background (`202`). |
| `GET /episodes/{id}` | Status (`queued`, `writing`, `recording`, `ready`, `failed`), script, who to call, and an MP3 link that expires within an hour. |
| `GET /health` | `{"status": "ok"}` |

After creating or joining, send `Authorization: Bearer <token>` with every request. The server stores
only a SHA-256 hash of the token. Every note, show and audio link is checked against the member's family;
another family's things answer "not found".

Limits, to protect credits: 20 notes and 6 new shows per family per day, and a daily rupee budget for
all families together (`DAILY_RUPEE_LIMIT`, default 50), counted from the `sarvam_costs` table. "Today"
starts at midnight in India.

## Set up Supabase (once)

1. Create a project at [supabase.com](https://supabase.com) (free plan; region Mumbai is closest).
2. **SQL Editor** > **New query**: paste all of `supabase/migrations/0001_init.sql` and press **Run**.
   Then do the same with `0002_episode_progress.sql` and `0003_accounts.sql`.
   This makes the tables and the private `audio` bucket. Row level security is on with no policies,
   so the public key can read nothing.
3. **Project Settings** > **API Keys**: copy the **secret** key (`sb_secret_...`, or the legacy
   `service_role` key). **Project Settings** > **Data API**: copy the **Project URL**.
4. Put both in `api/.env` as `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Never put the secret key in
   the web app or in Git.

## Start the server locally

```
uv run uvicorn app.main:app --reload
```

It needs `SARVAM_API_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `api/.env`.
Interactive docs: http://127.0.0.1:8000/docs

## Deploy on Render

1. [render.com](https://render.com) > **New** > **Web Service** > connect the GitHub repo.
2. **Language**: Docker. **Root Directory**: `api`. **Instance type**: Free.
3. **Health Check Path** (under Advanced): `/health`.
4. **Environment Variables**: `SARVAM_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`,
   `DAILY_RUPEE_LIMIT` = `50`, and later `WEB_ORIGINS` = your Vercel address.
5. **Deploy**. The first build takes a few minutes. Check `https://<your-service>.onrender.com/health`.

The free plan sleeps after about 15 minutes without requests and takes up to a minute to wake. If it
restarts while making a show, that show is marked failed when it starts again, and can be made again.

## Settings

The host voice for each language is set in `app/config.py`. You can change it in `.env` with
`TAMIL_TTS_MODEL`, `TAMIL_TTS_SPEAKER`, `ENGLISH_TTS_MODEL` and `ENGLISH_TTS_SPEAKER`.
Only Tamil and English shows are set up and tested.

## Privacy

`.env`, audio files and `out/` are excluded from Git. Recordings and transcripts are sent to Sarvam
to be processed.
