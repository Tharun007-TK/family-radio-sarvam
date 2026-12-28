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


# Host and family at the same loudness (29 December). to_wav aims everything at -16 LUFS, but a phone
# recording with sharp peaks can't get there, so notes ended up about 4 dB quieter than the host.
# Each part gets a fixed gain instead: the host comes down 2 dB, the notes go up 2 dB. A gentle limiter
# then holds back only a note's highest peaks, so nothing clips; a fixed gain never pumps.
HOST_GAIN_DB = -2.0
NOTE_GAIN_DB = 2.0
PEAK_LIMIT_DB = -1.5
# 5 ms attack, 80 ms release, no make-up gain, and its 5 ms look-ahead taken back out (latency=1),
# so the part keeps its exact length and the timeline stays right.
_LIMITER = f"alimiter=limit={10 ** (PEAK_LIMIT_DB / 20):.4f}:attack=5:release=80:level=disabled:latency=1"


def balance(source: Path, target: Path, kind: str) -> Path:
    """A copy of one show part at its show loudness. kind is "host" or "note". The source is not changed."""
    gain = HOST_GAIN_DB if kind == "host" else NOTE_GAIN_DB
    # The gain is applied in floating point, so a peak pushed over the limit is still there for the
    # limiter to bring back down, instead of being clipped first.
    chain = f"volume={gain}dB" if kind == "host" else f"aformat=sample_fmts=flt,volume={gain}dB,{_LIMITER}"
    result = _run_ffmpeg(["-i", str(source), "-af", chain, "-ac", "1", "-ar", str(config.SAMPLE_RATE),
                          "-sample_fmt", "s16", str(target)], timeout=CONVERT_TIMEOUT)
    if result.returncode != 0 or not target.exists():
        raise RuntimeError(f"Could not balance {source.name}: {result.stderr.strip()}")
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
