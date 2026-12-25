# Family Radio

Family members leave short voice notes. Family Radio turns them into one small radio show in each
listener's language, keeps everyone's real voice, and suggests who to call.

Solo entry for the Sarvam Year-End Hackathon, "Call Family More" track.

## Status

Phase 1 of 5: the pipeline in `api/` turns voice notes into a finished MP3 show from the command line.
The web app comes later. Setup, tests and usage: [api/README.md](api/README.md).

## How it uses Sarvam

| Step | Sarvam product |
|---|---|
| Voice note to text, keeping mixed Tamil and English | Saaras v4 (`codemix`) |
| Notes to a short host script and a call suggestion | Sarvam-105B (structured output) |
| Script to the host's voice | Bulbul v3 (Tamil), Bulbul v4 Flash (English) |

The family's own recordings play in the show as they are. They are never re-voiced.
