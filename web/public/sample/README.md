# The website's sample show

The home, How and Listen pages play a sample show from this folder, so it works even while the API
is asleep. Until `sample.json` exists the site says there is no sample yet, so nothing breaks.

Use only a sample family who agreed to be heard, with real voices they recorded themselves.
Never put a real family's phone number here.

1. Make the show in the app (one in Tamil, one in English) and download each MP3.
2. Save them here as `show-ta.mp3` and `show-en.mp3`. These are the only audio files Git keeps
   (see the exception at the end of the root `.gitignore`).
3. Copy `sample.example.json` to `sample.json`. For each show, copy the parts from the show's
   `script.timeline` (from `GET /episodes/{id}`): `kind`, `name` for notes, `start` and `end` in seconds,
   and the words heard in `text` (the host line, or the note's transcript).
4. The last part's `end` is the show's length. Check that it matches the MP3.
5. Open `/listen` locally and check the names light up as each voice plays.
