"""Command line for Phase 1.

Make episodes from voice notes:
    uv run python -m app.cli episode --note "Paati=paati.m4a" --note "Arjun=arjun.webm" \
        --language ta-IN --language en-IN --out out

Try the whole flow for free with a fake Sarvam client:
    uv run python -m app.cli episode --fake --note "Paati=paati.m4a" --out out

Hear one line in a chosen voice, to compare voices:
    uv run python -m app.cli say --language ta-IN --model bulbul:v4-flash --speaker <speaker> \
        --text "..." --out sample.wav
"""

import argparse
import logging
import sys
from pathlib import Path

from app import config
from app.audio import AudioError


def parse_note(value: str):
    from app.episode import Note

    name, sep, path = value.partition("=")
    if not sep or not name.strip() or not path.strip():
        raise argparse.ArgumentTypeError('Use --note "Name=path/to/audio"')
    if not Path(path.strip()).is_file():
        raise argparse.ArgumentTypeError(f"File not found: {path.strip()}")
    return Note(name.strip(), Path(path.strip()))


def make_client(fake: bool):
    if fake:
        from app.fake_sarvam import FakeSarvam

        return FakeSarvam()
    from app.sarvam import SarvamClient

    return SarvamClient()


def run_episode(args) -> int:
    from app.episode import make_episode, prepare_notes

    client = make_client(args.fake)
    out = Path(args.out)
    languages = args.language or ["ta-IN"]
    for language in languages:
        if language not in config.VOICES:
            print(f"No host voice is set up for {language}. Set up: {', '.join(config.VOICES)}")
            return 2

    prepared = prepare_notes(client, args.note, out / "notes")
    for note in prepared:
        print(f"{note.name}: {note.seconds:.1f}s, heard as {note.spoken_language}: {note.transcript}")

    for language in languages:
        episode = make_episode(client, prepared, language, out)
        print(f"\n[{language}] {episode.mp3_path}")
        print(f"  Title: {episode.script.title}")
        print(f"  Call {episode.call_member} (note {episode.script.call_note_number}): {episode.script.call_reason}")

    print(f"\nEstimated Sarvam cost: Rs {client.total_cost:.2f}")
    return 0


def run_say(args) -> int:
    client = make_client(args.fake)
    voice = config.Voice(model=args.model, speaker=args.speaker)
    Path(args.out).write_bytes(client.speak(args.text, args.language, voice))
    print(f"Saved {args.out}. Estimated Sarvam cost: Rs {client.total_cost:.2f}")
    return 0


def main(argv: list[str] | None = None) -> int:
    # Windows terminals default to a code page without Tamil letters; print in UTF-8 instead.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(prog="app.cli", description="Family Radio, Phase 1 command line.")
    sub = parser.add_subparsers(dest="command", required=True)

    ep = sub.add_parser("episode", help="Make episodes from voice notes.")
    ep.add_argument("--note", type=parse_note, action="append", required=True, help='"Name=path/to/audio", in show order')
    ep.add_argument("--language", action="append", choices=sorted(config.LANGUAGE_NAMES), help="Show language; repeat for more")
    ep.add_argument("--out", default="out", help="Folder for the episodes (default: out)")
    ep.add_argument("--fake", action="store_true", help="Use the fake Sarvam client: free, beeps instead of voices")
    ep.set_defaults(func=run_episode)

    say = sub.add_parser("say", help="Speak one line in a chosen voice.")
    say.add_argument("--language", required=True, choices=sorted(config.LANGUAGE_NAMES))
    say.add_argument("--model", required=True)
    say.add_argument("--speaker", required=True)
    say.add_argument("--text", required=True)
    say.add_argument("--out", required=True)
    say.add_argument("--fake", action="store_true")
    say.set_defaults(func=run_say)

    args = parser.parse_args(argv)
    try:
        return args.func(args)
    except AudioError as e:
        print(f"Problem with a recording: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
