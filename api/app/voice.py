"""Speak the host's lines with Bulbul and join them with the family's real recordings."""

from pathlib import Path

from app import audio, config
from app.script import Script


def show_order(script: Script, note_wavs: list[Path]) -> list[tuple[str, str | Path]]:
    """The running order: opening, then intro 1 + note 1, intro 2 + note 2, ..., then closing.

    Each item is ("host", text to speak) or ("note", path of the real recording).
    """
    if len(script.intros) != len(note_wavs):
        raise ValueError("Each note needs exactly one intro.")
    order: list[tuple[str, str | Path]] = [("host", script.opening)]
    for intro, wav in zip(script.intros, note_wavs):
        order.append(("host", intro))
        order.append(("note", wav))
    order.append(("host", script.closing))
    return order


def speak_line(client, text: str, language: str, target: Path) -> Path:
    if len(text) > config.TTS_MAX_CHARS:
        raise ValueError(f"A host line is longer than {config.TTS_MAX_CHARS} characters.")
    raw = target.with_suffix(".tts.wav")
    raw.write_bytes(client.speak(text, language, config.VOICES[language]))
    audio.to_wav(raw, target)  # same format and loudness as the notes
    raw.unlink(missing_ok=True)
    return target


def record_show(client, script: Script, note_wavs: list[Path], note_names: list[str], language: str,
                workdir: Path, target_mp3: Path, on_joining=None) -> tuple[Path, list[dict]]:
    """Returns the MP3 and its timeline: when each part starts and ends, and whose voice it is.

    The player uses the timeline to show "Now, Paati's own voice" while her real recording plays.
    """
    parts: list[Path] = []
    timeline: list[dict] = []
    start = 0.0
    note_number = 0
    for i, (kind, item) in enumerate(show_order(script, note_wavs)):
        if kind == "host":
            spoken = speak_line(client, item, language, workdir / f"{language}_host_{i:02d}.wav")
            part = audio.balance(spoken, workdir / f"{language}_host_{i:02d}_show.wav", "host")
            entry = {"kind": "host"}
        else:
            # A copy at show loudness; the stored note itself is never changed.
            part = audio.balance(Path(item), workdir / f"{language}_note_{i:02d}_show.wav", "note")
            entry = {"kind": "note", "name": note_names[note_number]}
            note_number += 1
        end = start + audio.duration(part)
        timeline.append({**entry, "start": round(start, 2), "end": round(end, 2)})
        start = end + audio.GAP_SECONDS  # join_to_mp3 puts this pause between parts
        parts.append(part)
    if on_joining:
        on_joining()
    return audio.join_to_mp3(parts, target_mp3), timeline
