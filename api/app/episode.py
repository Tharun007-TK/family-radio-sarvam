"""The whole pipeline: voice notes in, one finished MP3 episode out.

1. prepare_notes: convert each recording to WAV, check its length, transcribe it once.
2. make_episode: write the script in one language, voice the host, join everything into an MP3.

Notes are prepared once and can then be used for every language, so a Tamil and an
English show from the same notes only pay for transcription once.
"""

import json
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app import audio, config
from app.script import NoteForScript, Script, write_script
from app.transcribe import transcribe_note
from app.voice import record_show


class EmptyNoteError(audio.AudioError):
    pass


@dataclass
class Note:
    name: str
    audio_path: Path


@dataclass
class PreparedNote:
    name: str
    wav_path: Path
    seconds: float
    transcript: str
    spoken_language: str | None


@dataclass
class Episode:
    language: str
    mp3_path: Path
    script: Script
    call_member: str  # worked out in code from script.call_note_number
    timeline: list[dict]  # when each part starts and ends, and whose voice it is


def prepare_notes(client, notes: list[Note], workdir: Path) -> list[PreparedNote]:
    workdir.mkdir(parents=True, exist_ok=True)
    names = [note.name for note in notes]
    prepared: list[PreparedNote] = []
    # Convert and check every file first, so a bad file fails before we spend any credits.
    wavs = []
    for i, note in enumerate(notes, start=1):
        wav = audio.to_wav(Path(note.audio_path), workdir / f"note_{i:02d}.wav")
        wavs.append((wav, audio.check_note_length(wav)))
    for note, (wav, seconds) in zip(notes, wavs):
        transcript = transcribe_note(client, wav, seconds, names)
        if not transcript.text:
            raise EmptyNoteError(f"We couldn't hear any words in {note.name}'s note.")
        prepared.append(PreparedNote(note.name, wav, seconds, transcript.text, transcript.language))
    return prepared


def make_episode(client, notes: list[PreparedNote], language: str, out_dir: Path,
                 on_stage: Callable[[str], None] | None = None) -> Episode:
    """on_stage, if given, is called with "writing", "recording" and then "joining", so the server can
    save progress and knows which step a failure happened in."""
    if language not in config.VOICES:
        raise ValueError(f"No host voice is set up for {language}. Set up: {', '.join(config.VOICES)}")
    out_dir.mkdir(parents=True, exist_ok=True)

    if on_stage:
        on_stage("writing")
    script = write_script(client, [NoteForScript(n.name, n.transcript) for n in notes], language)
    call_member = notes[script.call_note_number - 1].name  # the number was checked in parse_script

    if on_stage:
        on_stage("recording")
    mp3, timeline = record_show(client, script, [n.wav_path for n in notes], [n.name for n in notes],
                                language, out_dir, out_dir / f"episode_{language}.mp3",
                                on_joining=(lambda: on_stage("joining")) if on_stage else None)
    for leftover in out_dir.glob(f"{language}_host_*.wav"):
        leftover.unlink()

    script_file = out_dir / f"episode_{language}.json"
    script_file.write_text(
        json.dumps({**script.to_dict(), "call_member": call_member, "timeline": timeline}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return Episode(language, mp3, script, call_member, timeline)
