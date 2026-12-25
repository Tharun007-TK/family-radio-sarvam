# Family Radio

Family members leave short voice notes. Family Radio turns them into one small radio show in each
listener's language, keeps everyone's real voice, and suggests who to call.

Solo entry for the Sarvam Year-End Hackathon, "Call Family More" track.

## Status

Phase 3 of 5: a working phone app.

- `api/`: FastAPI on Render. Voice notes in, a finished MP3 show out, with credit limits and privacy
  checks. Setup, tests and deploy: [api/README.md](api/README.md).
- `web/`: Next.js on Vercel. Create or join a family, record a note, play the show, call someone.
  Setup, deploy and the phone test checklist: [web/README.md](web/README.md).

## How it uses Sarvam

| Step | Sarvam product |
|---|---|
| Voice note to text, keeping mixed Tamil and English | Saaras v4 (`codemix`) |
| Notes to a short host script and a call suggestion | Sarvam-105B (structured output) |
| Script to the host's voice | Bulbul v3 (Tamil), Bulbul v4 Flash (English) |

The family's own recordings play in the show as they are. They are never re-voiced.
