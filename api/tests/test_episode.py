import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import audio, cli
from app.episode import EmptyNoteError, Note, make_episode, prepare_notes
from app.fake_sarvam import FakeSarvam
from app.fake_store import FakeStore
from app.main import create_app
from app.script import Script
from app.voice import show_order


@pytest.fixture
def two_notes(make_audio):
    return [
        Note("Paati", make_audio("paati.webm", seconds=3, frequency=300)),
        Note("Arjun", make_audio("arjun.m4a", seconds=2, frequency=600)),
    ]


def test_two_notes_make_a_tamil_and_an_english_show(two_notes, tmp_path):
    client = FakeSarvam()
    prepared = prepare_notes(client, two_notes, tmp_path / "notes")
    ta = make_episode(client, prepared, "ta-IN", tmp_path / "out")
    en = make_episode(client, prepared, "en-IN", tmp_path / "out")

    # Each note is transcribed once, even for two languages, with family names as keyterms.
    assert len(client.transcribe_calls) == 2
    assert client.transcribe_calls[0]["keyterms"] == ["Paati", "Arjun"]

    for episode in (ta, en):
        assert episode.mp3_path.exists()
        saved = json.loads(episode.mp3_path.with_suffix(".json").read_text(encoding="utf-8"))
        assert saved["call_member"] == "Paati"
        assert "intro_1" in saved and "intro_2" in saved

    # Each language uses its own host voice: opening + 2 intros + closing = 4 lines each.
    voices = [(c["language"], c["voice"].model) for c in client.speak_calls]
    assert voices == [("ta-IN", "bulbul:v3")] * 4 + [("en-IN", "bulbul:v4-flash")] * 4
    assert not list((tmp_path / "out").glob("*_host_*.wav"))  # temporary files cleaned up


def test_show_length_adds_up_in_order(two_notes, tmp_path):
    client = FakeSarvam()
    prepared = prepare_notes(client, two_notes, tmp_path / "notes")
    episode = make_episode(client, prepared, "en-IN", tmp_path / "out")
    back = audio.to_wav(episode.mp3_path, tmp_path / "back.wav")
    host_seconds = sum(min(3.0, 0.3 + len(c["text"]) * 0.02) for c in client.speak_calls)
    expected = host_seconds + 3 + 2 + 5 * audio.GAP_SECONDS  # 6 parts, 5 pauses
    assert audio.duration(back) == pytest.approx(expected, abs=0.3)


def test_timeline_says_who_is_speaking_and_when(two_notes, tmp_path):
    # The player uses this to show "Now, Paati's own voice" while her real recording plays.
    client = FakeSarvam()
    prepared = prepare_notes(client, two_notes, tmp_path / "notes")
    episode = make_episode(client, prepared, "en-IN", tmp_path / "out")
    timeline = episode.timeline
    assert [(part["kind"], part.get("name")) for part in timeline] == [
        ("host", None), ("host", None), ("note", "Paati"), ("host", None), ("note", "Arjun"), ("host", None),
    ]
    assert timeline[0]["start"] == 0
    for part, following in zip(timeline, timeline[1:]):
        assert following["start"] == pytest.approx(part["end"] + audio.GAP_SECONDS, abs=0.02)
    assert timeline[2]["end"] - timeline[2]["start"] == pytest.approx(3, abs=0.05)
    back = audio.to_wav(episode.mp3_path, tmp_path / "back.wav")
    assert timeline[-1]["end"] == pytest.approx(audio.duration(back), abs=0.3)
    saved = json.loads(episode.mp3_path.with_suffix(".json").read_text(encoding="utf-8"))
    assert saved["timeline"] == timeline


def test_running_order_is_opening_then_intro_and_note_pairs_then_closing():
    script = Script("t", "open", ["intro one", "intro two"], "close", 1, "reason")
    order = show_order(script, [Path("n1.wav"), Path("n2.wav")])
    assert order == [
        ("host", "open"),
        ("host", "intro one"), ("note", Path("n1.wav")),
        ("host", "intro two"), ("note", Path("n2.wav")),
        ("host", "close"),
    ]


def test_call_member_is_worked_out_from_the_note_number(two_notes, tmp_path):
    reply = json.dumps({
        "title": "Arjun had a big day.", "opening": "Hello.", "intro_1": "Paati.", "intro_2": "Arjun.",
        "closing": "Someone give Arjun a call tonight.", "call_note_number": 2,
        "call_reason": "My first presentation is done!",
    })
    client = FakeSarvam(chat_replies=[reply])
    prepared = prepare_notes(client, two_notes, tmp_path / "notes")
    assert make_episode(client, prepared, "en-IN", tmp_path / "out").call_member == "Arjun"


def test_unreadable_audio_stops_before_any_sarvam_call(make_audio, tmp_path):
    broken = tmp_path / "broken.webm"
    broken.write_text("not audio")
    client = FakeSarvam()
    with pytest.raises(audio.AudioError):
        prepare_notes(client, [Note("Paati", make_audio("ok.webm")), Note("Arjun", broken)], tmp_path / "notes")
    assert client.transcribe_calls == []


def test_too_long_recording_stops_before_any_sarvam_call(make_audio, tmp_path):
    client = FakeSarvam()
    with pytest.raises(audio.AudioError, match="under 30 seconds"):
        prepare_notes(client, [Note("Paati", make_audio("long.ogg", seconds=31))], tmp_path / "notes")
    assert client.transcribe_calls == []


def test_a_silent_note_gives_a_kind_error(make_audio, tmp_path):
    client = FakeSarvam(transcripts={"note_01.wav": "   "})
    with pytest.raises(EmptyNoteError, match="couldn't hear any words in Paati"):
        prepare_notes(client, [Note("Paati", make_audio("quiet.webm"))], tmp_path / "notes")


def test_a_language_without_a_host_voice_is_refused(two_notes, tmp_path):
    client = FakeSarvam()
    prepared = prepare_notes(client, two_notes, tmp_path / "notes")
    with pytest.raises(ValueError, match="No host voice"):
        make_episode(client, prepared, "bn-IN", tmp_path / "out")
    assert client.chat_calls == []


def test_command_line_runs_end_to_end_with_the_fake_client(two_notes, tmp_path, capsys):
    code = cli.main([
        "episode", "--fake", "--out", str(tmp_path / "cli"),
        "--note", f"Paati={two_notes[0].audio_path}", "--note", f"Arjun={two_notes[1].audio_path}",
        "--language", "ta-IN", "--language", "en-IN",
    ])
    assert code == 0
    assert (tmp_path / "cli" / "episode_ta-IN.mp3").exists()
    assert (tmp_path / "cli" / "episode_en-IN.mp3").exists()
    assert "Call Paati" in capsys.readouterr().out


def test_health():
    response = TestClient(create_app(FakeStore(), lambda on_cost: FakeSarvam())).get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


# Chosen by listening on 29 December (the reviewers found the old voices robotic in ta, te and kn).
CHOSEN = {"ta-IN": "ishita", "en-IN": "neha_en_latenight", "hi-IN": "priya", "te-IN": "priya",
          "kn-IN": "neha", "ml-IN": "pooja"}


@pytest.mark.parametrize("language", ["ta-IN", "en-IN", "hi-IN", "te-IN", "kn-IN", "ml-IN"])
def test_a_show_uses_the_voice_chosen_for_its_language(two_notes, tmp_path, language):
    client = FakeSarvam()
    prepared = prepare_notes(client, two_notes, tmp_path / "notes")
    episode = make_episode(client, prepared, language, tmp_path / "out")
    assert episode.mp3_path.exists()
    assert {(c["language"], c["voice"].speaker) for c in client.speak_calls} == {(language, CHOSEN[language])}
