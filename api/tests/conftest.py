import subprocess
from pathlib import Path

import pytest

from app import audio, sarvam


@pytest.fixture(autouse=True)
def block_real_sarvam(monkeypatch):
    """Safety net: if any test ever builds the real Sarvam client, it fails instead of spending credits."""

    class NoRealSarvam:
        def __init__(self, *args, **kwargs):
            raise AssertionError("Tests must never create the real Sarvam client. Use FakeSarvam.")

    monkeypatch.setattr(sarvam, "SarvamAI", NoRealSarvam)
    monkeypatch.setenv("SARVAM_API_KEY", "")


@pytest.fixture
def make_audio(tmp_path):
    """Make a short test recording (a tone) in any format ffmpeg can write: webm, ogg, m4a, wav..."""

    def _make(name: str, seconds: float = 2.0, frequency: int = 440) -> Path:
        path = tmp_path / name
        subprocess.run(
            [audio.FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
             "-i", f"sine=frequency={frequency}:duration={seconds}:sample_rate=48000", str(path)],
            check=True,
        )
        return path

    return _make
