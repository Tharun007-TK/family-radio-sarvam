"""A fake Sarvam client with the same three methods as SarvamClient. It never touches the network.

Used by every test, and by `python -m app.cli --fake` to try the whole flow for free.
"""

import io
import json
import math
import wave
from pathlib import Path

from app import config
from app.sarvam import Transcript


def tone_wav(seconds: float, frequency: float = 440.0, rate: int = config.SAMPLE_RATE) -> bytes:
    """A short beep as WAV bytes, standing in for Bulbul's voice."""
    frames = bytearray()
    for i in range(int(seconds * rate)):
        sample = int(8000 * math.sin(2 * math.pi * frequency * i / rate))
        frames += sample.to_bytes(2, "little", signed=True)
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(bytes(frames))
    return buffer.getvalue()


def _notes_from_messages(messages: list[dict]) -> list[dict]:
    user = messages[-1]["content"]
    return json.loads(user.split("\n", 1)[1])["notes"]


def valid_script_reply(messages: list[dict]) -> str:
    """A correct script for whatever notes were sent."""
    notes = _notes_from_messages(messages)
    data = {"title": f"{notes[0]['name']} has news today.", "opening": "Hello family, here is today's show."}
    for note in notes:
        data[f"intro_{note['number']}"] = f"Next, here is {note['name']}."
    data["closing"] = f"That's the show. Someone give {notes[0]['name']} a call tonight."
    data["call_note_number"] = 1
    data["call_reason"] = notes[0]["transcript"][:80]
    return json.dumps(data, ensure_ascii=False)


class FakeSarvam:
    def __init__(self, chat_replies: list[str] | None = None, transcripts: dict[str, str] | None = None,
                 cost_per_call: float = 0.0):
        # chat_replies: replies to give in order; when they run out, a valid script is returned.
        self.chat_replies = list(chat_replies or [])
        self.transcripts = transcripts or {}
        self.transcribe_calls: list[dict] = []
        self.chat_calls: list[dict] = []
        self.speak_calls: list[dict] = []
        self.total_cost = 0.0
        self.cost_per_call = cost_per_call  # pretend price, to test the daily rupee budget
        self.on_cost = None  # same hook as SarvamClient.on_cost

    def _charge(self, kind: str) -> None:
        self.total_cost += self.cost_per_call
        if self.on_cost:
            self.on_cost(kind, self.cost_per_call)

    def transcribe(self, wav_path: Path, seconds: float, keyterms: list[str]) -> Transcript:
        self.transcribe_calls.append({"path": Path(wav_path), "seconds": seconds, "keyterms": keyterms})
        self._charge("speech_to_text")
        text = self.transcripts.get(Path(wav_path).name, f"Fake words from {Path(wav_path).stem}.")
        return Transcript(text=text, language="ta-IN")

    def chat(self, messages: list[dict], schema: dict | None, max_tokens: int) -> str:
        self.chat_calls.append({"messages": messages, "schema": schema, "max_tokens": max_tokens})
        self._charge("script")
        if self.chat_replies:
            return self.chat_replies.pop(0)
        return valid_script_reply(messages)

    def speak(self, text: str, language: str, voice: config.Voice) -> bytes:
        self.speak_calls.append({"text": text, "language": language, "voice": voice})
        self._charge("voice")
        return tone_wav(min(3.0, 0.3 + len(text) * 0.02))
