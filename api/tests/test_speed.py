"""Pages wait on GET /me, GET /episodes and GET /episodes/{id}. The database is far from the server,
so each read is a slow round trip. Reads that don't depend on each other run at the same time."""

import time

from fastapi.testclient import TestClient

from app.fake_store import FakeStore
from tests.test_api import auth, build, make_show, new_family, send_note  # noqa: F401

TRIP = 0.3  # seconds per database read, like a far-away database


class SlowStore(FakeStore):
    """A FakeStore whose reads each take TRIP seconds."""
    slow = False

    def _wait(self):
        if self.slow:
            time.sleep(TRIP)


for _name in ("get_member_by_token_hash", "get_family", "list_members", "list_notes_since",
              "list_ready_episodes", "get_episode", "signed_audio_url"):
    def _slowed(self, *args, _orig=getattr(FakeStore, _name), **kwargs):
        self._wait()
        return _orig(self, *args, **kwargs)
    setattr(SlowStore, _name, _slowed)


def timed(client, path, token):
    started = time.perf_counter()
    r = client.get(path, headers=auth(token))
    assert r.status_code == 200, r.text
    return r.json(), time.perf_counter() - started


def test_me_reads_family_members_and_notes_at_the_same_time(make_audio):
    store, _, app = build(SlowStore())
    with TestClient(app) as client:
        meera = new_family(client)
        store.slow = True
        me, took = timed(client, "/me", meera["token"])
    # Who is asking (1 trip), then family, members and notes together (1 trip). One after another was 4.
    assert took < 3 * TRIP, f"/me took {took:.2f}s"
    assert me["family"]["name"] == "Pickle House" and [m["name"] for m in me["members"]] == ["Meera"]


def test_past_shows_read_members_and_shows_at_the_same_time(make_audio):
    store, _, app = build(SlowStore())
    with TestClient(app) as client:
        meera = new_family(client)
        store.slow = True
        data, took = timed(client, "/episodes", meera["token"])
    assert took < 2.5 * TRIP, f"/episodes took {took:.2f}s"  # was 3 trips
    assert data == {"shows": []}


def test_opening_a_ready_show_reads_members_and_signs_the_audio_link_at_the_same_time(make_audio):
    store, _, app = build(SlowStore())
    with TestClient(app) as client:
        meera = new_family(client)
        assert send_note(_Env(client, make_audio), meera["token"]).status_code == 201
        show = make_show(_Env(client, make_audio), meera["token"]).json()
        assert store.get_episode(show["id"])["status"] == "ready" and store.get_episode(show["id"])["nudge_member_id"]
        store.slow = True
        data, took = timed(client, f"/episodes/{show['id']}", meera["token"])
    # Who is asking, the show, then members and the audio link together: 3 trips. One after another was 4.
    assert took < 3.6 * TRIP, f"/episodes/{{id}} took {took:.2f}s"
    assert data["audio_url"] and data["call_member"]["name"] == "Meera"


class _Env:
    def __init__(self, client, make_audio):
        self.client, self.make_audio = client, make_audio
