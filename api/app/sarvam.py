"""A thin wrapper around the Sarvam SDK.

The rest of the app only uses these three methods: transcribe, chat and speak.
Tests pass a FakeSarvam with the same three methods instead, so tests never call
the real API or spend credits.
"""

import base64
import logging
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from sarvamai import SarvamAI

from app import config

log = logging.getLogger("family_radio.sarvam")


@dataclass
class Transcript:
    text: str
    language: str | None


def chat_request(messages: list[dict], schema: dict | None, max_tokens: int) -> dict:
    """The settings for one script request to sarvam-105b."""
    response_format = None
    if schema is not None:
        response_format = {
            "type": "json_schema",
            "json_schema": {"name": "family_radio_script", "strict": True, "schema": schema},
        }
    return {
        "model": config.SCRIPT_MODEL,
        "messages": messages,
        # The string "none" turns thinking off on sarvam-105b (docs.sarvam.ai, Models > Reasoning).
        # Python None is sent as null, which the v2 endpoint treated as "use the default" (low):
        # without a schema the model then thought until max_tokens and returned an empty reply.
        "reasoning_effort": "none",
        "max_tokens": max_tokens,
        "response_format": response_format,
    }


class SarvamClient:
    def __init__(self, api_key: str | None = None, on_cost: Callable[[str, float], None] | None = None):
        self._client = SarvamAI(api_subscription_key=api_key or config.sarvam_api_key())
        self.total_cost = 0.0  # estimated rupees spent by this client
        self.on_cost = on_cost  # called as on_cost(kind, rupees) after every call, e.g. to save it

    def _log_cost(self, kind: str, detail: str, rupees: float) -> None:
        self.total_cost += rupees
        log.info("Sarvam %s, %s: about Rs %.3f (running total Rs %.3f)", kind, detail, rupees, self.total_cost)
        if self.on_cost:
            self.on_cost(kind, rupees)

    def transcribe(self, wav_path: Path, seconds: float, keyterms: list[str]) -> Transcript:
        with open(wav_path, "rb") as audio:
            response = self._client.speech_to_text.transcribe(
                file=audio,
                model=config.STT_MODEL,
                mode=config.STT_MODE,
                language_code="unknown",
                keyterms=keyterms or None,
            )
        self._log_cost("speech_to_text", f"{seconds:.1f}s", seconds / 60 * config.PRICE_STT_PER_MINUTE)
        return Transcript(text=response.transcript or "", language=response.language_code)

    def chat(self, messages: list[dict], schema: dict | None, max_tokens: int) -> str:
        response = self._client.chat.completions_v2(**chat_request(messages, schema, max_tokens))
        usage = response.usage
        if usage:
            rupees = (
                usage.prompt_tokens * config.PRICE_CHAT_INPUT_PER_MILLION
                + usage.completion_tokens * config.PRICE_CHAT_OUTPUT_PER_MILLION
            ) / 1_000_000
            finish = response.choices[0].finish_reason  # "stop" is normal; "length" means it hit max_tokens
            # Thinking should be off. If a thinking trace comes back anyway, its size shows up here.
            thinking = len(getattr(response.choices[0].message, "reasoning_content", None) or "")
            self._log_cost("script", f"{usage.prompt_tokens} in / {usage.completion_tokens} out tokens, "
                                     f"finished: {finish}, thinking: {thinking} chars, "
                                     f"request: {getattr(response, 'id', None)}", rupees)
        return response.choices[0].message.content or ""

    def speak(self, text: str, language: str, voice: config.Voice) -> bytes:
        if not voice.speaker:
            raise RuntimeError(f"No host speaker is set for {language}. Set it in api/.env.")
        response = self._client.text_to_speech.convert(
            text=text,
            language_code=language,
            model=voice.model,
            speaker=voice.speaker,
            speech_sample_rate=config.SAMPLE_RATE,
            pace=voice.pace,
            temperature=voice.temperature,
        )
        price = config.PRICE_TTS_PER_1000_CHARS.get(voice.model, 3.00)
        self._log_cost("voice", f"{voice.model}, {len(text)} chars", len(text) / 1000 * price)
        # We send one text, so we get back one WAV file.
        return base64.b64decode(response.audios[0])
