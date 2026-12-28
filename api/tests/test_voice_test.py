"""The listening-test plan: no Sarvam calls here."""
from app import config, voice_test


def test_round1_has_every_candidate_and_the_live_voice_once_at_temperature_0_6():
    plan = voice_test.plan_round1()
    for lang, names in voice_test.CANDIDATES.items():
        speakers = [s for l, s, _ in plan if l == lang]
        assert set(names) <= set(speakers) and config.VOICES[lang].speaker in speakers
        assert len(speakers) == len(set(speakers))
    assert {t for _, _, t in plan} == {0.6}


def test_round1_stays_under_six_rupees():
    assert voice_test.cost(voice_test.plan_round1())[1] < voice_test.LIMIT_RUPEES


def test_round2_remakes_each_pick_at_0_8_and_0_95():
    plan = voice_test.plan_round2({"kn-IN": ["neha", "ratan"]})
    assert sorted(plan) == sorted([("kn-IN", s, t) for s in ("neha", "ratan") for t in (0.8, 0.95)])


def test_every_language_uses_one_line_of_about_100_characters():
    assert all(80 <= len(line) <= 130 for line in voice_test.LINES.values())
