"""Past shows (Prompt 6.1): GET /episodes lists a family's ready shows, newest first."""

from tests.test_api import auth, env, join, make_show, new_family, send_note  # noqa: F401 (env is a fixture)


def past(env, token):
    r = env.client.get("/episodes", headers=auth(token))
    assert r.status_code == 200, r.text
    return r.json()["shows"]


def test_ready_shows_are_listed_newest_first_with_title_language_and_who_spoke(env):
    family = new_family(env.client, name="Meera")
    arjun = join(env.client, family["family"]["invite_code"], name="Arjun").json()
    send_note(env, family["token"])
    send_note(env, arjun["token"], filename="arjun.webm")
    tamil = make_show(env, family["token"], "ta-IN").json()
    english = make_show(env, family["token"], "en-IN").json()

    shows = past(env, family["token"])
    assert [s["id"] for s in shows] == [english["id"], tamil["id"]]
    assert shows[0]["language"] == "en-IN"
    assert shows[0]["title"] == "Meera has news today."  # the fake client's title
    assert shows[0]["speakers"] == ["Meera", "Arjun"]
    assert shows[0]["created_at"]
    # The list never hands out audio links: opening a show asks for a fresh one.
    assert "audio_url" not in shows[0]


def test_unfinished_and_failed_shows_are_not_listed(env):
    family = new_family(env.client)
    send_note(env, family["token"])
    show = make_show(env, family["token"]).json()
    env.store.episodes[show["id"]]["status"] = "failed"
    assert past(env, family["token"]) == []
    env.store.episodes[show["id"]]["status"] = "recording"
    assert past(env, family["token"]) == []


def test_a_family_with_no_shows_gets_an_empty_list(env):
    family = new_family(env.client)
    assert past(env, family["token"]) == []


def test_another_family_cannot_list_or_open_my_past_shows(env):
    a = new_family(env.client, family="Family A", name="Meera")
    b = new_family(env.client, family="Family B", name="Ravi")
    send_note(env, a["token"])
    show = make_show(env, a["token"]).json()

    assert past(env, b["token"]) == []
    r = env.client.get(f"/episodes/{show['id']}", headers=auth(b["token"]))
    assert r.status_code == 404 and "audio_url" not in r.text


def test_listing_needs_a_valid_token(env):
    assert env.client.get("/episodes").status_code == 401
    assert env.client.get("/episodes", headers=auth("made-up-token")).status_code == 401


def test_replaying_a_past_show_never_calls_sarvam_and_gives_a_fresh_link(env):
    family = new_family(env.client)
    send_note(env, family["token"])
    show = make_show(env, family["token"]).json()
    calls = (len(env.sarvam.transcribe_calls), len(env.sarvam.chat_calls), len(env.sarvam.speak_calls))
    costs = len(env.store.costs)

    for _ in range(3):
        past(env, family["token"])
        r = env.client.get(f"/episodes/{show['id']}", headers=auth(family["token"]))
        assert r.status_code == 200 and r.json()["audio_url"]

    assert (len(env.sarvam.transcribe_calls), len(env.sarvam.chat_calls), len(env.sarvam.speak_calls)) == calls
    assert len(env.store.costs) == costs


def test_deleting_a_note_removes_its_past_shows(env):
    family = new_family(env.client)
    note = send_note(env, family["token"]).json()
    make_show(env, family["token"])
    assert len(past(env, family["token"])) == 1

    env.client.delete(f"/notes/{note['id']}", headers=auth(family["token"]))
    assert past(env, family["token"]) == []


def test_an_old_show_without_a_timeline_names_its_speakers_from_its_notes(env):
    # Shows made before 26 December have no timeline in their script.
    family = new_family(env.client, name="Meera")
    send_note(env, family["token"])
    show = make_show(env, family["token"]).json()
    env.store.episodes[show["id"]]["script"].pop("timeline")
    assert past(env, family["token"])[0]["speakers"] == ["Meera"]
