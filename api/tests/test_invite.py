"""Replace the invite code (Prompt 6.3). Only the person who started the family can do it, and the
old link and QR code stop working at once. People already in the family stay in."""

from app.security import INVITE_ALPHABET
from tests.test_api import auth, env, join, new_family  # noqa: F401 (env is a fixture)


def replace(env, token):
    return env.client.post("/family/invite-code", headers=auth(token))


def test_the_creator_gets_a_new_code_and_the_old_one_stops_working(env):
    family = new_family(env.client, name="Meera")
    old = family["family"]["invite_code"]
    arjun = join(env.client, old, name="Arjun").json()

    r = replace(env, family["token"])
    assert r.status_code == 200, r.text
    new = r.json()["family"]["invite_code"]
    assert new != old and len(new) >= 10 and all(ch in INVITE_ALPHABET for ch in new)

    assert join(env.client, old, name="Late").status_code == 404
    assert join(env.client, new, name="Paati").status_code == 201
    # Someone who joined with the old code is still in.
    assert env.client.get("/me", headers=auth(arjun["token"])).json()["family"]["invite_code"] == new


def test_only_the_creator_can_replace_the_code(env):
    family = new_family(env.client)
    arjun = join(env.client, family["family"]["invite_code"]).json()
    assert replace(env, arjun["token"]).status_code == 403
    assert env.store.families[family["family"]["id"]]["invite_code"] == family["family"]["invite_code"]


def test_another_family_cannot_replace_my_code(env):
    a = new_family(env.client, family="Family A")
    b = new_family(env.client, family="Family B", name="Ravi")
    replace(env, b["token"])
    assert env.store.families[a["family"]["id"]]["invite_code"] == a["family"]["invite_code"]


def test_replacing_needs_a_valid_token(env):
    assert env.client.post("/family/invite-code").status_code == 401


def test_a_new_code_never_reuses_another_familys_code(env, monkeypatch):
    a = new_family(env.client, family="Family A")
    b = new_family(env.client, family="Family B", name="Ravi")
    codes = iter([a["family"]["invite_code"], "NEWCODE234"])
    monkeypatch.setattr("app.main.new_invite_code", lambda: next(codes))
    r = replace(env, b["token"])
    assert r.json()["family"]["invite_code"] == "NEWCODE234"
