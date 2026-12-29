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
    pace: float = 1.0
    temperature: float = 0.8


# The host's voice for each show language. Notes can still be spoken in any language Saaras understands.
# Chosen by listening on 29 December: reviewers found the old voices (vijay, shubh) robotic in Tamil,
# Telugu and Kannada. Every voice is at temperature 0.8 (a little more expressive than Sarvam's 0.6);
# Tamil ishita is slowed to pace 0.92, because at 1.0 she rushed.
VOICES: dict[str, Voice] = {
    "ta-IN": Voice(
        model=os.getenv("TAMIL_TTS_MODEL", "bulbul:v3"),
        speaker=os.getenv("TAMIL_TTS_SPEAKER", "ishita"),
        pace=0.92,
    ),
    "en-IN": Voice(
        model=os.getenv("ENGLISH_TTS_MODEL", "bulbul:v4-flash"),
        speaker=os.getenv("ENGLISH_TTS_SPEAKER", "neha_en_latenight"),
    ),
    "hi-IN": Voice(model="bulbul:v3", speaker="priya"),
    "te-IN": Voice(model="bulbul:v3", speaker="priya"),
    "kn-IN": Voice(model="bulbul:v3", speaker="neha"),
    "ml-IN": Voice(model="bulbul:v3", speaker="pooja"),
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


# --- Phase 2: server settings ---
# Local work only. FAKE_SARVAM=1 uses app/fake_sarvam.py instead of Sarvam: a canned transcript and
# script, and beeps for the host's voice. No credits are spent. Off unless set, and the server refuses
# to start with it on Render (Render sets RENDER=true on every service).
FAKE_SARVAM = os.getenv("FAKE_SARVAM", "").strip().lower() in ("1", "true", "yes")
ON_RENDER = bool(os.getenv("RENDER"))

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY", "")  # secret / service role key: server only
AUDIO_BUCKET = "audio"

# Credit protection
NOTES_PER_FAMILY_PER_DAY = int(os.getenv("NOTES_PER_FAMILY_PER_DAY", "20"))
EPISODES_PER_FAMILY_PER_DAY = int(os.getenv("EPISODES_PER_FAMILY_PER_DAY", "6"))
DAILY_RUPEE_LIMIT = float(os.getenv("DAILY_RUPEE_LIMIT", "50"))  # all families together

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
SIGNED_URL_SECONDS = 3600  # audio links stop working within an hour
JOIN_ATTEMPTS_PER_WINDOW = 10
JOIN_WINDOW_SECONDS = 15 * 60
# New families per network address per hour. Generous, because a home, office or campus shares one
# address. It slows down throwaway families; DAILY_RUPEE_LIMIT is what caps the credits.
FAMILIES_PER_IP_PER_HOUR = int(os.getenv("FAMILIES_PER_IP_PER_HOUR", "10"))
# On unless FAMILY_LIMIT_ON is set to 0. It counts by Cloudflare's CF-Connecting-IP (see client_ip).
FAMILY_LIMIT_ON = os.getenv("FAMILY_LIMIT_ON", "1").strip().lower() in ("1", "true", "yes")

# The web app's address, for CORS. Comma-separated.
WEB_ORIGINS = [o.strip() for o in os.getenv("WEB_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
