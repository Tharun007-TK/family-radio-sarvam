"""Audio work with ffmpeg: convert any recording to one WAV format, check length, join, save MP3.

Phones record webm, mp4 or ogg. We turn everything into 24 kHz mono 16-bit WAV first, so
transcription and joining always see the same format.
"""

import subprocess
import wave
from pathlib import Path

import imageio_ffmpeg

from app import config

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
GAP_SECONDS = 0.4  # a short pause between each part of the show
# A small file can hold hours of audio. We convert at most 31 seconds: enough to see that a note is
# over the 30-second limit, without tying up the server on the rest.
CONVERT_SECONDS = 31
CONVERT_TIMEOUT = 30  # seconds; converting 31 seconds of audio takes about one
JOIN_TIMEOUT = 120  # seconds; a show is a few minutes of audio


class AudioError(Exception):
    """A recording we cannot use. The message is safe to show to the person."""


def _run_ffmpeg(args: list[str], timeout: float) -> subprocess.CompletedProcess:
    """Raises subprocess.TimeoutExpired if ffmpeg takes longer than timeout seconds (it is then stopped)."""
    return subprocess.run(
        [FFMPEG, "-hide_banner", "-loglevel", "error", "-y", *args],
        capture_output=True,
        text=True,
        timeout=timeout,
    )


def to_wav(source: Path, target: Path) -> Path:
    """Convert any audio file to 24 kHz mono 16-bit WAV, with even loudness.

    loudnorm makes a quiet phone and a loud phone sound about the same in the show.
    Only the first CONVERT_SECONDS are converted, within CONVERT_TIMEOUT.
    """
    unreadable = AudioError("We couldn't read this recording. Please record it again.")
    try:
        result = _run_ffmpeg(
            [
                "-i", str(source),
                "-t", str(CONVERT_SECONDS),
                "-vn",
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ac", "1",
                "-ar", str(config.SAMPLE_RATE),
                "-sample_fmt", "s16",
                str(target),
            ],
            timeout=CONVERT_TIMEOUT,
        )
    except subprocess.TimeoutExpired as e:
        raise unreadable from e
    if result.returncode != 0 or not target.exists() or duration(target) == 0:
        raise unreadable
    return target


def duration(wav_path: Path) -> float:
    """Length of a WAV file in seconds."""
    try:
        with wave.open(str(wav_path), "rb") as w:
            return w.getnframes() / w.getframerate()
    except (wave.Error, EOFError, FileNotFoundError):
        return 0.0


def check_note_length(wav_path: Path) -> float:
    seconds = duration(wav_path)
    if seconds > config.MAX_NOTE_SECONDS:
        # Not the exact length: conversion stops at 31 seconds, so a longer file would look 31 seconds long.
        raise AudioError(
            f"This recording is over {config.MAX_NOTE_SECONDS} seconds. Please keep notes under "
            f"{config.MAX_NOTE_SECONDS} seconds."
        )
    return seconds


def join_to_mp3(parts: list[Path], target: Path) -> Path:
    """Join WAV files in order, with a short pause between them, and save one MP3.

    All parts are already the same WAV format, so we can join the raw samples with
    Python's wave module and only use ffmpeg for the final MP3.
    """
    if not parts:
        raise ValueError("Nothing to join.")
    joined = target.with_suffix(".joined.wav")
    silence = b"\x00\x00" * int(config.SAMPLE_RATE * GAP_SECONDS)
    with wave.open(str(joined), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(config.SAMPLE_RATE)
        for i, part in enumerate(parts):
            with wave.open(str(part), "rb") as w:
                if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (1, 2, config.SAMPLE_RATE):
                    raise ValueError(f"{part.name} is not 24 kHz mono 16-bit WAV.")
                out.writeframes(w.readframes(w.getnframes()))
            if i < len(parts) - 1:
                out.writeframes(silence)
    result = _run_ffmpeg(["-i", str(joined), "-codec:a", "libmp3lame", "-b:a", "96k", str(target)], timeout=JOIN_TIMEOUT)
    joined.unlink(missing_ok=True)
    if result.returncode != 0:
        raise RuntimeError(f"Could not save the MP3: {result.stderr.strip()}")
    return target
