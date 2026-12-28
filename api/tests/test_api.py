"""API tests with an in-memory store and a fake Sarvam client: no database, no network, no credits."""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app import config
from app.fake_sarvam import FakeSarvam
from app.fake_store import FakeStore
from app.jobs import FAILED_MESSAGE, RESTART_MESSAGE
from app.main import create_app
from app.security import INVITE_ALPHABET, new_invite_code


def build(store=None, sarvam=None):
    store = store or FakeStore()
    sarvam = sarvam or FakeSarvam()

    def factory(on_cost):
        sarvam.on_cost = on_cost
        return sarvam

    return store, sarvam, create_app(store, factory)


@pytest.fixture
def env(make_audio):
    store, sarvam, app = build()
    with TestClient(app) as client:
        yield SimpleNamespace(client=client, store=store, sarvam=sarvam, make_audio=make_audio)


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def new_family(client, family="Pickle House", name="Meera", language="en-IN"):
    r = client.post("/families", json={"family_name": family, "name": name, "language": language})
    assert r.status_code == 201, r.text
    return r.json()


def join(client, code, name="Arjun", language="ta-IN"):
    return client.post("/families/join", json={"invite_code": code, "name": name, "language": language})


def send_note(env, token, filename="note.webm", seconds=3):
    path = env.make_audio(filename, seconds=seconds)
    with open(path, "rb") as f:
        return env.client.post("/notes", headers=auth(token), files={"file": (filename, f, "audio/webm")})


def make_show(env, token, language="ta-IN"):
    return env.client.post("/episodes", headers=auth(token), json={"language": language})


# --- families, invites and tokens ---

def test_create_family_gives_a_token_and_a_long_random_invite_code(env):
    data = new_family(env.client)
    code = data["family"]["invite_code"]
    assert len(code) >= 10 and all(ch in INVITE_ALPHABET for ch in code)
    stored = next(iter(env.store.members.values()))
    assert data["token"] not in str(stored)  # only the hash is stored
    assert len(stored["token_hash"]) == 64


SIGNUP = {"family_name": "Pickle House", "name": "Meera", "language": "en-IN"}


def test_the_same_signup_sent_five_times_makes_one_family(env):
    body = {**SIGNUP, "request_id": "5d0c6f3a-1f2b-4c8e-9a7d-2b1e0f9c8a11"}
    answers = [env.client.post("/families", json=body) for _ in range(5)]
    assert all(r.status_code == 201 for r in answers)
    assert len({r.json()["family"]["id"] for r in answers}) == 1
    assert len({r.json()["token"] for r in answers}) == 1  # the same token, so the phone stays signed in
    assert len(env.store.families) == 1 and len(env.store.members) == 1
    assert env.client.get("/me", headers=auth(answers[0].json()["token"])).status_code == 200


def test_the_same_signup_sent_at_the_same_time_makes_one_family(env):
    import threading
    import time

    slow_create = env.store.create_family

    def create_family(*args):
        time.sleep(0.3)  # the second request arrives while the first is still writing
        return slow_create(*args)

    env.store.create_family = create_family
    body = {**SIGNUP, "request_id": "a9e2c1d4-77f0-4b52-8c3e-6f1d2a0b9e44"}
    answers = []
    threads = [threading.Thread(target=lambda: answers.append(env.client.post("/families", json=body))) for _ in range(3)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len({r.json()["family"]["id"] for r in answers}) == 1
    assert len(env.store.families) == 1


def test_a_retry_after_a_failed_signup_can_still_make_the_family(env):
    body = {**SIGNUP, "request_id": "0f4b8e2a-3c6d-4e1f-a5b7-9c8d7e6f5a43"}
    real_create = env.store.create_family

    def broken(*args):
        raise RuntimeError("database hiccup")

    env.store.create_family = broken
    with pytest.raises(RuntimeError):
        env.client.post("/families", json=body)
    env.store.create_family = real_create
    assert env.client.post("/families", json=body).status_code == 201
    assert len(env.store.families) == 1


def test_the_same_join_sent_five_times_makes_one_member(env):
    code = env.client.post("/families", json=SIGNUP).json()["family"]["invite_code"]
    body = {"invite_code": code, "name": "Arjun", "language": "ta-IN", "request_id": "7c1e9b2a-4d3f-4a8b-b6e5-1f0a9d8c7b62"}
    answers = [env.client.post("/families/join", json=body) for _ in range(5)]
    assert all(r.status_code == 201 for r in answers)
    assert len({r.json()["token"] for r in answers}) == 1
    assert len(env.store.members) == 2  # the founder and one Arjun
    other = {**body, "name": "Kavi", "request_id": "3" * 32}
    assert env.client.post("/families/join", json=other).status_code == 201
    assert len(env.store.members) == 3


def test_a_join_id_never_returns_another_family(env):
    a = env.client.post("/families", json=SIGNUP).json()["family"]["invite_code"]
    b = env.client.post("/families", json={**SIGNUP, "family_name": "Other"}).json()["family"]["invite_code"]
    body = {"name": "Arjun", "language": "ta-IN", "request_id": "4" * 32}
    first = env.client.post("/families/join", json={**body, "invite_code": a}).json()
    second = env.client.post("/families/join", json={**body, "invite_code": b}).json()
    assert first["family"]["id"] != second["family"]["id"]


def test_different_signups_make_different_families(env):
    a = env.client.post("/families", json={**SIGNUP, "request_id": "1" * 32}).json()
    b = env.client.post("/families", json={**SIGNUP, "request_id": "2" * 32}).json()
    c = env.client.post("/families", json=SIGNUP).json()  # older websites send no request ID
    assert len({a["family"]["id"], b["family"]["id"], c["family"]["id"]}) == 3


def test_join_with_invite_code_typed_loosely(env):
    family = new_family(env.client)
    code = family["family"]["invite_code"]
    loose = f"{code[:4].lower()}-{code[4:8]}-{code[8:]}"
    r = join(env.client, loose)
    assert r.status_code == 201
    assert r.json()["family"]["id"] == family["family"]["id"]


def test_wrong_invite_code_is_refused_kindly(env):
    r = join(env.client, "WRONGCODE99")
    assert r.status_code == 404
    assert "doesn't match a family" in r.json()["detail"]


def test_join_attempts_are_limited_by_ip(env):
    for _ in range(config.JOIN_ATTEMPTS_PER_WINDOW):
        join(env.client, "WRONGCODE99")
    r = join(env.client, "WRONGCODE99")
    assert r.status_code == 429


def test_only_the_six_show_languages_are_offered(env):
    r = env.client.post("/families", json={"family_name": "X", "name": "Y", "language": "bn-IN"})
    assert r.status_code == 422
    r = env.client.post("/families", json={"family_name": "X", "name": "Y", "language": "hi-IN"})
    assert r.status_code == 201


def test_requests_without_a_valid_token_are_refused(env):
    assert env.client.get("/me").status_code == 401
    assert env.client.get("/me", headers=auth("made-up-token")).status_code == 401


def test_me_shows_family_members_and_todays_notes(env):
    family = new_family(env.client)
    arjun = join(env.client, family["family"]["invite_code"]).json()
    send_note(env, arjun["token"])
    me = env.client.get("/me", headers=auth(family["token"])).json()
    assert [m["name"] for m in me["members"]] == ["Meera", "Arjun"]
    assert me["notes"][0]["member_name"] == "Arjun"
    assert me["family"]["invite_code"] == family["family"]["invite_code"]


# --- notes ---

def test_a_note_is_converted_transcribed_once_and_stored_privately(env):
    family = new_family(env.client)
    r = send_note(env, family["token"])
    assert r.status_code == 201, r.text
    note = r.json()
    assert note["transcript"].startswith("Fake words")
    assert note["duration"] == pytest.approx(3, abs=0.2)
    assert len(env.sarvam.transcribe_calls) == 1
    assert env.sarvam.transcribe_calls[0]["keyterms"] == ["Meera"]
    stored = env.store.notes[note["id"]]
    assert stored["audio_path"] == f"{family['family']['id']}/notes/{note['id']}.wav"
    assert stored["audio_path"] in env.store.files


def test_unreadable_upload_is_refused_before_any_sarvam_call(env):
    family = new_family(env.client)
    r = env.client.post("/notes", headers=auth(family["token"]), files={"file": ("x.webm", b"not audio", "audio/webm")})
    assert r.status_code == 422
    assert "couldn't read this recording" in r.json()["detail"]
    assert env.sarvam.transcribe_calls == []


def test_too_long_note_is_refused_before_any_sarvam_call(env):
    family = new_family(env.client)
    r = send_note(env, family["token"], "long.webm", seconds=31)
    assert r.status_code == 422
    assert "under 30 seconds" in r.json()["detail"]
    assert env.sarvam.transcribe_calls == []


def test_daily_note_limit(env, monkeypatch):
    monkeypatch.setattr(config, "NOTES_PER_FAMILY_PER_DAY", 2)
    family = new_family(env.client)
    assert send_note(env, family["token"], "a.webm").status_code == 201
    assert send_note(env, family["token"], "b.webm").status_code == 201
    r = send_note(env, family["token"], "c.webm")
    assert r.status_code == 429
    assert "again tomorrow" in r.json()["detail"]


def test_daily_rupee_budget_stops_sarvam_calls(make_audio, monkeypatch):
    monkeypatch.setattr(config, "DAILY_RUPEE_LIMIT", 1.0)
    store, sarvam, app = build(sarvam=FakeSarvam(cost_per_call=0.6))
    with TestClient(app) as client:
        env = SimpleNamespace(client=client, store=store, sarvam=sarvam, make_audio=make_audio)
        family = new_family(client)
        assert send_note(env, family["token"], "a.webm").status_code == 201  # Rs 0.6 spent
        assert send_note(env, family["token"], "b.webm").status_code == 201  # Rs 1.2 spent
        r = send_note(env, family["token"], "c.webm")
        assert r.status_code == 429
        assert "limit for today" in r.json()["detail"]
        assert len(sarvam.transcribe_calls) == 2
        assert store.total_cost_since("2000-01-01") == pytest.approx(1.2)
        assert {c["family_id"] for c in store.costs} == {family["family"]["id"]}


# --- episodes ---

def test_a_show_is_made_in_the_background_and_can_be_played(env):
    family = new_family(env.client)
    arjun = join(env.client, family["family"]["invite_code"]).json()
    send_note(env, family["token"], "meera.webm")
    send_note(env, arjun["token"], "arjun.webm")

    r = make_show(env, family["token"])
    assert r.status_code == 202
    episode = env.client.get(f"/episodes/{r.json()['id']}", headers=auth(arjun["token"])).json()
    assert episode["status"] == "ready"
    assert set(episode["script"]) >= {"title", "intro_1", "intro_2", "call_note_number", "call_reason"}
    assert episode["call_member"]["name"] == "Meera"  # the fake always suggests note 1
    # The player shows whose real voice is playing from this timeline.
    assert [p.get("name") for p in episode["script"]["timeline"] if p["kind"] == "note"] == ["Meera", "Arjun"]
    assert "expires_in=3600" in episode["audio_url"]
    assert any(path.endswith(f"/episodes/{episode['id']}.mp3") for path in env.store.files)


def test_asking_for_the_same_show_twice_costs_nothing(env):
    family = new_family(env.client)
    send_note(env, family["token"])
    first = make_show(env, family["token"]).json()
    calls = (len(env.sarvam.transcribe_calls), len(env.sarvam.chat_calls), len(env.sarvam.speak_calls))

    again = make_show(env, family["token"])
    assert again.status_code == 200
    assert again.json()["id"] == first["id"]
    assert (len(env.sarvam.transcribe_calls), len(env.sarvam.chat_calls), len(env.sarvam.speak_calls)) == calls


def test_a_new_note_or_another_language_makes_a_new_show(env):
    family = new_family(env.client)
    send_note(env, family["token"], "a.webm")
    tamil = make_show(env, family["token"], "ta-IN").json()
    english = make_show(env, family["token"], "en-IN").json()
    send_note(env, family["token"], "b.webm")
    tamil_again = make_show(env, family["token"], "ta-IN").json()
    assert len({tamil["id"], english["id"], tamil_again["id"]}) == 3


def test_no_show_before_anyone_has_spoken(env):
    family = new_family(env.client)
    r = make_show(env, family["token"])
    assert r.status_code == 409
    assert "Leave a note first" in r.json()["detail"]


def test_daily_episode_limit(env, monkeypatch):
    monkeypatch.setattr(config, "EPISODES_PER_FAMILY_PER_DAY", 1)
    family = new_family(env.client)
    send_note(env, family["token"])
    assert make_show(env, family["token"], "ta-IN").status_code == 202
    r = make_show(env, family["token"], "en-IN")
    assert r.status_code == 429
    # The app shows "That's all for today." as the title, so the message must not repeat it.
    assert r.json()["detail"].startswith("Your family has made 1 new")


def test_a_failed_show_can_be_made_again_and_still_counts(env):
    family = new_family(env.client)
    send_note(env, family["token"])
    env.sarvam.chat_replies = ["broken", "broken", "broken"]
    failed = make_show(env, family["token"]).json()
    failed = env.client.get(f"/episodes/{failed['id']}", headers=auth(family["token"])).json()
    assert failed["status"] == "failed"
    assert failed["error"] == FAILED_MESSAGE

    retry = make_show(env, family["token"])
    assert retry.status_code == 202
    assert retry.json()["id"] != failed["id"]
    assert env.client.get(f"/episodes/{retry.json()['id']}", headers=auth(family["token"])).json()["status"] == "ready"
    assert env.store.count_episodes_since(family["family"]["id"], "2000-01-01") == 2


def minutes_ago(minutes):
    from datetime import datetime, timedelta, timezone
    return (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat()


def unfinished_show(store, status="recording", last_progress_minutes_ago=0):
    family = store.create_family("F", new_invite_code())
    show = store.create_episode({"family_id": family["id"], "language": "ta-IN", "notes_hash": "h", "note_ids": []})
    store.episodes[show["id"]].update(status=status, updated_at=minutes_ago(last_progress_minutes_ago))
    return show["id"]


def start_a_server(store):
    _, _, app = build(store=store)
    with TestClient(app):
        pass  # starting the app runs the startup check


def test_a_second_server_starting_does_not_fail_a_show_in_progress():
    # On 27 December a local API shared the live database: each start used to fail every unfinished show.
    store = FakeStore()
    busy = unfinished_show(store, "writing", last_progress_minutes_ago=0)
    nearly = unfinished_show(store, "recording", last_progress_minutes_ago=9)
    start_a_server(store)
    assert store.episodes[busy]["status"] == "writing"
    assert store.episodes[nearly]["status"] == "recording"


def test_a_show_with_no_progress_for_10_minutes_is_failed_at_startup_as_a_restart():
    store = FakeStore()
    stuck = unfinished_show(store, "recording", last_progress_minutes_ago=11)
    start_a_server(store)
    assert store.episodes[stuck]["status"] == "failed"
    assert store.episodes[stuck]["error"] == RESTART_MESSAGE
    assert store.episodes[stuck]["failed_step"] == "restart"


def test_looking_at_an_abandoned_show_marks_it_failed_so_it_can_be_made_again(env):
    family = new_family(env.client)
    send_note(env, family["token"])
    show = make_show(env, family["token"]).json()
    # Pretend a restart stopped it while writing, 11 minutes ago.
    env.store.episodes[show["id"]].update(status="writing", updated_at=minutes_ago(11), script=None)
    r = env.client.get(f"/episodes/{show['id']}", headers=auth(family["token"]))
    assert r.json()["status"] == "failed" and r.json()["error"] == RESTART_MESSAGE
    again = make_show(env, family["token"])
    assert again.status_code == 202 and again.json()["id"] != show["id"]


def test_every_step_counts_as_progress(env):
    """updated_at moves at every step, not only when the show is created."""
    seen = []
    real_update = env.store.update_episode

    def update(episode_id, fields):
        env.store.episodes[episode_id]["updated_at"] = "2000-01-01T00:00:00+00:00"  # an old time...
        real_update(episode_id, fields)
        seen.append((fields.get("status"), env.store.episodes[episode_id]["updated_at"]))  # ...replaced?

    env.store.update_episode = update
    family = new_family(env.client)
    send_note(env, family["token"])
    make_show(env, family["token"])
    statuses = [status for status, _ in seen]
    assert statuses == ["writing", "recording", "recording", "recording", "ready"]  # script, voice, joining, upload, done
    assert all(t > "2000-01-01T00:00:00+00:00" for _, t in seen)  # every step set it again


@pytest.mark.parametrize("break_at,step", [
    ("chat", "script"), ("speak", "voice"), ("join", "joining"), ("upload", "upload"), ("download", "prepare"),
])
def test_a_failed_show_saves_the_step_it_stopped_at_and_a_safe_message(env, monkeypatch, break_at, step):
    family = new_family(env.client)
    send_note(env, family["token"])

    def boom(*args, **kwargs):
        raise RuntimeError("secret detail that must not reach the screen")

    if break_at in ("chat", "speak"):
        monkeypatch.setattr(env.sarvam, break_at, boom)
    elif break_at == "join":
        monkeypatch.setattr("app.audio.join_to_mp3", boom)
    elif break_at == "upload":
        monkeypatch.setattr(env.store, "upload_audio", boom)
    else:
        monkeypatch.setattr(env.store, "download_audio", boom)
    show = make_show(env, family["token"]).json()
    saved = env.store.episodes[show["id"]]
    assert saved["status"] == "failed" and saved["failed_step"] == step
    assert saved["error"] == FAILED_MESSAGE
    shown = env.client.get(f"/episodes/{show['id']}", headers=auth(family["token"])).json()
    assert "secret" not in str(shown) and "failed_step" not in shown


# --- deleting ---

def test_deleting_my_note_removes_its_audio_and_every_show_that_used_it(env):
    family = new_family(env.client)
    note = send_note(env, family["token"]).json()
    show = make_show(env, family["token"]).json()
    show_audio = env.store.episodes[show["id"]]["audio_path"]
    note_audio = env.store.notes[note["id"]]["audio_path"]

    r = env.client.delete(f"/notes/{note['id']}", headers=auth(family["token"]))
    assert r.status_code == 204
    assert note["id"] not in env.store.notes and note_audio not in env.store.files
    assert show["id"] not in env.store.episodes and show_audio not in env.store.files


def test_i_cannot_delete_someone_elses_note_in_my_family(env):
    family = new_family(env.client)
    arjun = join(env.client, family["family"]["invite_code"]).json()
    note = send_note(env, arjun["token"]).json()
    r = env.client.delete(f"/notes/{note['id']}", headers=auth(family["token"]))
    assert r.status_code == 403
    assert note["id"] in env.store.notes


# --- one family can never reach another family's things ---

def test_another_family_cannot_see_read_or_delete_anything(env):
    a = new_family(env.client, family="Family A", name="Meera")
    b = new_family(env.client, family="Family B", name="Ravi")
    note = send_note(env, a["token"]).json()
    show = make_show(env, a["token"]).json()

    # B's view of today has none of A's notes, and B cannot make a show from them.
    assert env.client.get("/me", headers=auth(b["token"])).json()["notes"] == []
    assert make_show(env, b["token"]).status_code == 409

    # A's show and its audio link: "not found" for B, the same as a show that does not exist.
    r = env.client.get(f"/episodes/{show['id']}", headers=auth(b["token"]))
    assert r.status_code == 404 and "audio_url" not in r.text

    # A's note cannot be deleted by B, and is still there.
    assert env.client.delete(f"/notes/{note['id']}", headers=auth(b["token"])).status_code == 404
    assert note["id"] in env.store.notes and show["id"] in env.store.episodes


def test_made_up_ids_are_simply_not_found(env):
    family = new_family(env.client)
    assert env.client.get("/episodes/not-a-uuid", headers=auth(family["token"])).status_code == 404
    assert env.client.get("/episodes/00000000-0000-0000-0000-000000000000",
                          headers=auth(family["token"])).status_code == 404
    assert env.client.delete("/notes/not-a-uuid", headers=auth(family["token"])).status_code == 404


# --- the fake Sarvam switch for local work ---

def test_fake_sarvam_is_off_by_default(monkeypatch):
    import importlib
    monkeypatch.delenv("FAKE_SARVAM", raising=False)
    assert importlib.reload(config).FAKE_SARVAM is False


def test_fake_sarvam_refuses_to_run_on_render(monkeypatch):
    monkeypatch.setattr(config, "FAKE_SARVAM", True)
    monkeypatch.setattr(config, "ON_RENDER", True)
    app = create_app(FakeStore(), None)
    with pytest.raises(RuntimeError, match="FAKE_SARVAM is set on Render"):
        with TestClient(app):
            pass


def test_fake_sarvam_makes_a_whole_show_locally_without_credits(monkeypatch, make_audio):
    monkeypatch.setattr(config, "FAKE_SARVAM", True)
    monkeypatch.setattr(config, "ON_RENDER", False)
    store = FakeStore()
    with TestClient(create_app(store, None)) as client:
        env = SimpleNamespace(client=client, store=store, make_audio=make_audio)
        family = new_family(client)
        assert send_note(env, family["token"]).status_code == 201
        show = make_show(env, family["token"]).json()
        assert store.episodes[show["id"]]["status"] == "ready"


def test_logs_keep_our_costs_and_errors_but_not_every_database_address(env):
    """httpx logs each request's full address, which includes token hashes and family IDs. Those stay
    out of the server logs. Our own cost and error lines still appear."""
    import logging

    assert logging.getLogger("httpx").getEffectiveLevel() == logging.WARNING
    for ours in ("family_radio.sarvam", "family_radio.jobs", "family_radio.script", "family_radio.api"):
        assert logging.getLogger(ours).isEnabledFor(logging.INFO)


# --- the visitor's address ---
# On Render, Cloudflare sits in front. It sets CF-Connecting-IP to the address that connected to it,
# replacing any value the visitor sent. X-Forwarded-For arrives as "<anything the visitor sent>,
# visitor, Cloudflare edge, Render internal", so its last entry is Render's own proxy.

VISITOR_A, VISITOR_B = "203.0.113.7", "198.51.100.1"


def via_cloudflare(visitor, faked_forwarded=None):
    """The headers Render passes on for a visitor, optionally with a faked X-Forwarded-For in front."""
    chain = ([faked_forwarded] if faked_forwarded else []) + [visitor, "172.71.0.1", "10.226.0.1"]
    return {"cf-connecting-ip": visitor, "x-forwarded-for": ", ".join(chain)}


def test_the_visitor_address_comes_from_cloudflare_not_the_forwarded_list(env):
    from app.main import client_ip

    class Req:
        def __init__(self, headers):
            self.headers, self.client = headers, None

    assert client_ip(Req(via_cloudflare(VISITOR_A))) == VISITOR_A
    assert client_ip(Req(via_cloudflare(VISITOR_A, faked_forwarded="6.6.6.6"))) == VISITOR_A


def test_two_visitors_do_not_share_the_join_limit(env):
    for _ in range(config.JOIN_ATTEMPTS_PER_WINDOW):
        join_from(env, VISITOR_A)
    assert join_from(env, VISITOR_A).status_code == 429
    assert join_from(env, VISITOR_B).status_code == 404  # someone else is not blocked


def test_faking_the_forwarded_address_does_not_escape_the_join_limit(env):
    for i in range(config.JOIN_ATTEMPTS_PER_WINDOW):
        join_from(env, VISITOR_A, faked_forwarded=f"10.0.0.{i}")
    assert join_from(env, VISITOR_A, faked_forwarded="10.9.9.9").status_code == 429


def test_the_address_check_logs_yes_or_no_never_an_address(env, caplog):
    with caplog.at_level("INFO", logger="family_radio.api"):
        join_from(env, VISITOR_A, faked_forwarded="6.6.6.6")
    line = next(r.getMessage() for r in caplog.records if "visitor address" in r.getMessage())
    assert "forwarded entries=4" in line and "matches the entry Cloudflare added=yes" in line
    assert VISITOR_A not in caplog.text and "6.6.6.6" not in caplog.text


def join_from(env, visitor, faked_forwarded=None):
    return env.client.post("/families/join", headers=via_cloudflare(visitor, faked_forwarded),
                           json={"invite_code": "WRONGCODE99", "name": "Arjun", "language": "ta-IN"})


# --- making families: a generous limit per network ---

def create_from(env, visitor, request_id=None, family="Pickle House", faked_forwarded=None):
    body = {"family_name": family, "name": "Meera", "language": "en-IN"}
    if request_id:
        body["request_id"] = request_id
    return env.client.post("/families", headers=via_cloudflare(visitor, faked_forwarded), json=body)


def test_the_family_limit_is_on_by_default():
    assert config.FAMILY_LIMIT_ON is True


def test_making_families_is_limited_per_network_with_a_kind_message(env):
    for _ in range(config.FAMILIES_PER_IP_PER_HOUR):
        assert create_from(env, VISITOR_A).status_code == 201
    r = create_from(env, VISITOR_A)
    assert r.status_code == 429
    assert "try again" in r.json()["detail"] and "network" in r.json()["detail"]
    assert create_from(env, VISITOR_B).status_code == 201  # another network is not blocked


def test_faking_the_forwarded_address_does_not_escape_the_family_limit(env):
    for i in range(config.FAMILIES_PER_IP_PER_HOUR):
        assert create_from(env, VISITOR_A, faked_forwarded=f"10.0.0.{i}").status_code == 201
    assert create_from(env, VISITOR_A, faked_forwarded="10.9.9.9").status_code == 429


def test_the_family_limit_is_generous_for_people_sharing_one_network():
    assert config.FAMILIES_PER_IP_PER_HOUR >= 10


def test_a_normal_family_is_never_blocked(env):
    # One person starts a family; everyone else joins from the same home network with the code.
    family = create_from(env, VISITOR_A).json()
    for name in ("Arjun", "Paati", "Ravi", "Kavya", "Thatha"):
        r = env.client.post("/families/join", headers=via_cloudflare(VISITOR_A),
                            json={"invite_code": family["family"]["invite_code"], "name": name, "language": "ta-IN"})
        assert r.status_code == 201


def test_the_same_signup_sent_again_does_not_count_toward_the_family_limit(env):
    request_id = "a" * 32
    for _ in range(config.FAMILIES_PER_IP_PER_HOUR + 3):
        assert create_from(env, VISITOR_A, request_id=request_id).status_code == 201
    assert len(env.store.families) == 1
    assert create_from(env, VISITOR_A).status_code == 201  # still room for new families


# --- "Delete everything of mine" ---

def erase(env, token):
    return env.client.delete("/me", headers=auth(token))


def test_delete_everything_of_mine_keeps_everyone_else(env):
    meera = new_family(env.client)
    arjun = join(env.client, meera["family"]["invite_code"]).json()
    mine = send_note(env, arjun["token"]).json()
    theirs = send_note(env, meera["token"]).json()
    shared_show = make_show(env, meera["token"]).json()       # uses both notes
    env.store.notes[mine["id"]]["created_at"] = "2026-12-01T00:00:00+00:00"  # an old note counts too

    assert erase(env, arjun["token"]).status_code == 204

    assert mine["id"] not in env.store.notes and theirs["id"] in env.store.notes
    assert shared_show["id"] not in env.store.episodes
    assert not any(mine["id"] in path or shared_show["id"] in path for path in env.store.files)
    assert any(theirs["id"] in path for path in env.store.files)
    assert arjun["member"]["id"] not in env.store.members and meera["member"]["id"] in env.store.members
    assert env.client.get("/me", headers=auth(arjun["token"])).status_code == 401  # signed out everywhere
    me = env.client.get("/me", headers=auth(meera["token"])).json()
    assert [m["name"] for m in me["members"]] == ["Meera"] and [n["id"] for n in me["notes"]] == [theirs["id"]]


def test_a_show_without_my_notes_stays(env):
    meera = new_family(env.client)
    arjun = join(env.client, meera["family"]["invite_code"]).json()
    send_note(env, meera["token"])
    only_meera = make_show(env, meera["token"]).json()
    assert erase(env, arjun["token"]).status_code == 204
    assert only_meera["id"] in env.store.episodes


def test_the_last_member_leaving_deletes_the_family_and_all_its_audio(env):
    meera = new_family(env.client)
    send_note(env, meera["token"])
    make_show(env, meera["token"])
    family_id = meera["family"]["id"]
    env.store.files[f"{family_id}/episodes/left-over.mp3"] = b"x"  # anything else in the family's folder
    assert erase(env, meera["token"]).status_code == 204
    assert family_id not in env.store.families
    assert not env.store.members and not env.store.notes and not env.store.episodes
    assert not [p for p in env.store.files if p.startswith(family_id)]


def test_a_show_being_made_while_i_delete_leaves_nothing_behind(make_audio):
    from app.fake_store import FakeStore
    from app.main import erase_member

    store = FakeStore()
    state = {}

    class DeletesDuringShow(FakeSarvam):
        def speak(self, text, language, voice):
            if "member" in state and not state.get("done"):
                state["done"] = True
                erase_member(store, store.get_member_by_token_hash(state["member"]))  # while the voice is made
            return super().speak(text, language, voice)

    store, sarvam, app = build(store=store, sarvam=DeletesDuringShow())
    with TestClient(app) as client:
        env = SimpleNamespace(client=client, store=store, sarvam=sarvam, make_audio=make_audio)
        meera = new_family(client)
        send_note(env, meera["token"])
        from app.security import hash_token
        state["member"] = hash_token(meera["token"])
        make_show(env, meera["token"])  # the background job runs here and meets the deletion
    assert state.get("done")
    assert not store.files and not store.episodes and not store.notes and not store.families


def test_if_storage_fails_halfway_it_never_says_deleted_and_a_retry_finishes(make_audio):
    from app.fake_store import FakeStore

    class FlakyStore(FakeStore):
        fail_next = False

        def remove_audio(self, paths):
            if self.fail_next and paths:
                self.fail_next = False
                raise ConnectionError("storage is down")
            super().remove_audio(paths)

    store, sarvam, app = build(store=FlakyStore())
    with TestClient(app) as client:
        env = SimpleNamespace(client=client, store=store, sarvam=sarvam, make_audio=make_audio)
        meera = new_family(client)
        arjun = join(client, meera["family"]["invite_code"]).json()
        send_note(env, arjun["token"])
        send_note(env, arjun["token"])
        make_show(env, arjun["token"])

        store.fail_next = True
        r = erase(env, arjun["token"])
        assert r.status_code == 503
        assert "deleted" not in r.json()["detail"].lower().replace("not everything is deleted", "")
        assert "try again" in r.json()["detail"]
        assert client.get("/me", headers=auth(arjun["token"])).status_code == 200  # can still retry

        assert erase(env, arjun["token"]).status_code == 204
    assert not [n for n in store.notes.values() if n["member_id"] == arjun["member"]["id"]]
    assert not store.episodes
    assert all(arjun["member"]["id"] not in p for p in store.files) and len(store.files) == 0
    assert arjun["member"]["id"] not in store.members


def test_the_show_names_the_note_the_call_reason_came_from(env, monkeypatch):
    import json as _json
    from app import fake_sarvam

    plain = fake_sarvam.valid_script_reply

    def last_note(messages):  # the model picks the person's second note, not their first
        data = _json.loads(plain(messages))
        data["call_note_number"] = len(fake_sarvam._notes_from_messages(messages))
        return _json.dumps(data, ensure_ascii=False)

    monkeypatch.setattr(fake_sarvam, "valid_script_reply", last_note)
    meera = new_family(env.client)
    send_note(env, meera["token"])
    second = send_note(env, meera["token"]).json()
    started = make_show(env, meera["token"]).json()
    show = env.client.get(f"/episodes/{started['id']}", headers=auth(meera["token"])).json()
    assert show["status"] == "ready" and show["script"]["call_note_number"] == 2
    assert show["script"]["call_note_id"] == second["id"]
