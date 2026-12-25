# Family Radio API

Family members leave short voice notes. This API turns them into one small radio show in each
listener's language, with everyone's real voice inside, and suggests who to call.

Phase 1: the pipeline works from the command line. The web endpoints come in Phase 2.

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

## Start the server

```
uv run uvicorn app.main:app --reload
```

`GET /health` returns `{"status": "ok"}`.

## Settings

The host voice for each language is set in `app/config.py`. You can change it in `.env` with
`TAMIL_TTS_MODEL`, `TAMIL_TTS_SPEAKER`, `ENGLISH_TTS_MODEL` and `ENGLISH_TTS_SPEAKER`.
Only Tamil and English shows are set up and tested.

## Privacy

`.env`, audio files and `out/` are excluded from Git. Recordings and transcripts are sent to Sarvam
to be processed.
