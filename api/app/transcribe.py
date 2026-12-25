"""Turn one voice note into text with Saaras."""

from pathlib import Path

from app import config
from app.sarvam import Transcript


def family_keyterms(names: list[str]) -> list[str]:
    """Family names help Saaras spell them right. Unique, at most 50, each at most 64 characters."""
    terms: list[str] = []
    for name in names:
        name = name.strip()[: config.MAX_KEYTERM_CHARS]
        if name and name not in terms:
            terms.append(name)
    return terms[: config.MAX_KEYTERMS]


def transcribe_note(client, wav_path: Path, seconds: float, names: list[str]) -> Transcript:
    transcript = client.transcribe(wav_path, seconds, family_keyterms(names))
    transcript.text = transcript.text.strip()
    return transcript
