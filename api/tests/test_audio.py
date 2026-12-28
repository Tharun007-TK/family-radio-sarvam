import wave

import pytest

from app import audio


@pytest.mark.parametrize("name", ["note.webm", "note.ogg", "note.m4a", "note.wav"])
def test_any_phone_format_becomes_24khz_mono_16bit_wav(make_audio, tmp_path, name):
    wav = audio.to_wav(make_audio(name, seconds=2), tmp_path / "out.wav")
    with wave.open(str(wav), "rb") as w:
        assert (w.getnchannels(), w.getsampwidth(), w.getframerate()) == (1, 2, 24000)
    assert audio.duration(wav) == pytest.approx(2.0, abs=0.1)


def test_unreadable_audio_gives_a_kind_error(tmp_path):
    broken = tmp_path / "broken.webm"
    broken.write_text("this is not audio")
    with pytest.raises(audio.AudioError, match="couldn't read this recording"):
        audio.to_wav(broken, tmp_path / "out.wav")


def test_empty_file_gives_a_kind_error(tmp_path):
    empty = tmp_path / "empty.m4a"
    empty.write_bytes(b"")
    with pytest.raises(audio.AudioError):
        audio.to_wav(empty, tmp_path / "out.wav")


def test_recording_that_is_too_long_is_refused(make_audio, tmp_path):
    wav = audio.to_wav(make_audio("long.webm", seconds=31), tmp_path / "long.wav")
    with pytest.raises(audio.AudioError, match="under 30 seconds"):
        audio.check_note_length(wav)


def test_a_long_recording_is_only_converted_up_to_31_seconds_then_refused(make_audio, tmp_path):
    # A small file can hold hours of audio. Converting all of it would tie up the free server.
    wav = audio.to_wav(make_audio("two-minutes.wav", seconds=120), tmp_path / "converted.wav")
    assert audio.duration(wav) <= audio.CONVERT_SECONDS + 0.05
    with pytest.raises(audio.AudioError, match="over 30 seconds"):
        audio.check_note_length(wav)


def test_conversion_has_a_time_limit_and_a_kind_error(monkeypatch, tmp_path):
    seen = {}

    def too_slow(args, **kwargs):
        seen.update(kwargs)
        raise audio.subprocess.TimeoutExpired(args, kwargs.get("timeout"))

    monkeypatch.setattr(audio.subprocess, "run", too_slow)
    source = tmp_path / "note.webm"
    source.write_bytes(b"x")
    with pytest.raises(audio.AudioError, match="couldn't read this recording"):
        audio.to_wav(source, tmp_path / "out.wav")
    assert 0 < seen["timeout"] <= 60


def test_recording_of_29_seconds_is_fine(make_audio, tmp_path):
    wav = audio.to_wav(make_audio("ok.webm", seconds=29), tmp_path / "ok.wav")
    assert audio.check_note_length(wav) == pytest.approx(29, abs=0.1)


def test_join_keeps_every_part_with_short_pauses(make_audio, tmp_path):
    one = audio.to_wav(make_audio("a.ogg", seconds=1), tmp_path / "a.wav")
    two = audio.to_wav(make_audio("b.ogg", seconds=2), tmp_path / "b.wav")
    mp3 = audio.join_to_mp3([one, two], tmp_path / "show.mp3")
    assert mp3.exists()
    back = audio.to_wav(mp3, tmp_path / "back.wav")
    assert audio.duration(back) == pytest.approx(1 + audio.GAP_SECONDS + 2, abs=0.15)
    assert not (tmp_path / "show.joined.wav").exists()


def test_join_refuses_parts_in_the_wrong_format(make_audio, tmp_path):
    wrong = make_audio("wrong.wav", seconds=1)  # 48 kHz, never converted
    with pytest.raises(ValueError, match="24 kHz"):
        audio.join_to_mp3([wrong], tmp_path / "show.mp3")


# --- Balancing host and family (29 December): the notes were about 4 dB quieter than the host ---

import math
from array import array


def samples(wav_path):
    with wave.open(str(wav_path), "rb") as w:
        return array("h", w.readframes(w.getnframes()))


def rms_db(wav_path):
    s = samples(wav_path)
    return 20 * math.log10(math.sqrt(sum(x * x for x in s) / len(s)) / 32768)


def peak_db(wav_path):
    return 20 * math.log10(max(abs(x) for x in samples(wav_path)) / 32768)


def tone(make_audio, tmp_path, name, volume_db):
    """A 24 kHz test tone at a chosen level."""
    out = tmp_path / f"{name}.wav"
    audio._run_ffmpeg(["-i", str(make_audio(f"{name}.src.wav", seconds=2)), "-af", f"volume={volume_db}dB",
                       "-ac", "1", "-ar", "24000", "-sample_fmt", "s16", str(out)], timeout=30)
    return out


def test_host_lines_come_down_2_db_and_keep_their_length(make_audio, tmp_path):
    host = tone(make_audio, tmp_path, "host", -6)
    out = audio.balance(host, tmp_path / "host_b.wav", "host")
    assert rms_db(out) - rms_db(host) == pytest.approx(-2.0, abs=0.1)
    assert audio.duration(out) == pytest.approx(audio.duration(host), abs=0.01)


def test_notes_go_up_2_db_and_keep_their_length(make_audio, tmp_path):
    note = tone(make_audio, tmp_path, "note", -12)  # quiet enough that the limiter never acts
    out = audio.balance(note, tmp_path / "note_b.wav", "note")
    assert rms_db(out) - rms_db(note) == pytest.approx(2.0, abs=0.1)
    assert audio.duration(out) == pytest.approx(audio.duration(note), abs=0.01)


def test_a_loud_note_is_held_under_the_peak_limit_and_never_clips(make_audio, tmp_path):
    note = tone(make_audio, tmp_path, "loud", 0)  # already at full scale: +2 dB would clip
    out = audio.balance(note, tmp_path / "loud_b.wav", "note")
    assert peak_db(out) <= audio.PEAK_LIMIT_DB + 0.1
    assert max(abs(x) for x in samples(out)) < 32767


def test_balancing_writes_a_copy_and_never_changes_the_stored_note(make_audio, tmp_path):
    note = tone(make_audio, tmp_path, "kept", -12)
    before = note.read_bytes()
    audio.balance(note, tmp_path / "kept_b.wav", "note")
    assert note.read_bytes() == before
