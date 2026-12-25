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


def record_show(client, script: Script, note_wavs: list[Path], language: str, workdir: Path, target_mp3: Path) -> Path:
    parts: list[Path] = []
    for i, (kind, item) in enumerate(show_order(script, note_wavs)):
        if kind == "host":
            parts.append(speak_line(client, item, language, workdir / f"{language}_host_{i:02d}.wav"))
        else:
            parts.append(Path(item))
    return audio.join_to_mp3(parts, target_mp3)
