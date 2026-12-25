"""Settings for the API, read once from environment variables (and api/.env)."""

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

API_DIR = Path(__file__).resolve().parent.parent
load_dotenv(API_DIR / ".env")

# Speech to text
STT_MODEL = "saaras:v4"
STT_MODE = "codemix"
MAX_KEYTERMS = 50
MAX_KEYTERM_CHARS = 64

# Script writing
SCRIPT_MODEL = "sarvam-105b"
# Chat Completions v2 has no default output limit for sarvam-105b, so we always send one.
# Tamil uses many tokens per word; 3,000 leaves room for a show with several notes.
SCRIPT_MAX_TOKENS = int(os.getenv("SCRIPT_MAX_TOKENS", "3000"))

# Audio
SAMPLE_RATE = 24000  # one format for everything: 24 kHz, mono, 16-bit WAV
MAX_NOTE_SECONDS = 30  # the instant speech-to-text API accepts up to 30 seconds
TTS_MAX_CHARS = 2500  # Bulbul's limit per request


@dataclass(frozen=True)
class Voice:
    model: str
    speaker: str


# The host's voice for each show language. Only Tamil and English are set up and tested.
# Notes can still be spoken in any language Saaras understands.
VOICES: dict[str, Voice] = {
    "ta-IN": Voice(
        model=os.getenv("TAMIL_TTS_MODEL", "bulbul:v3"),
        speaker=os.getenv("TAMIL_TTS_SPEAKER", "vijay"),
    ),
    "en-IN": Voice(
        model=os.getenv("ENGLISH_TTS_MODEL", "bulbul:v4-flash"),
        speaker=os.getenv("ENGLISH_TTS_SPEAKER", "neha_en_latenight"),
    ),
}

LANGUAGE_NAMES = {
    "ta-IN": "Tamil",
    "en-IN": "English",
    "hi-IN": "Hindi",
    "te-IN": "Telugu",
    "kn-IN": "Kannada",
    "ml-IN": "Malayalam",
    "mr-IN": "Marathi",
    "bn-IN": "Bengali",
    "gu-IN": "Gujarati",
    "pa-IN": "Punjabi",
    "od-IN": "Odia",
}

# Estimated prices in rupees (Sarvam pricing page, December 2026, pay-as-you-go).
PRICE_STT_PER_MINUTE = 0.49
PRICE_TTS_PER_1000_CHARS = {"bulbul:v3": 3.00, "bulbul:v4-flash": 2.00}
PRICE_CHAT_INPUT_PER_MILLION = 10.0
PRICE_CHAT_OUTPUT_PER_MILLION = 25.0


def sarvam_api_key() -> str:
    key = os.getenv("SARVAM_API_KEY", "")
    if not key:
        raise RuntimeError("SARVAM_API_KEY is missing. Add it to api/.env.")
    return key
