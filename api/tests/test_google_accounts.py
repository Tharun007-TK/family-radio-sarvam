"""Optional Google accounts (Prompt 7B). Sign-in tokens are signed here with a test key pair made for
each run: no Google, no Supabase, no network. Every route is also tried from another family and
another account."""

import time
import uuid
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app.accounts import AccountTokens
from app.fake_sarvam import FakeSarvam
from app.fake_store import FakeStore
from app.main import create_app
from tests.test_api import auth, send_note

PROJECT = "https://test-project.supabase.co"
OUR_KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())  # someone else's key: tokens signed with it are forged


def sign_in_token(account=None, *, key=OUR_KEY, issuer=f"{PROJECT}/auth/v1", expires_in=3600, **extra):
    now = int(time.time())
    claims = {"sub": account or str(uuid.uuid4()), "aud": "authenticated", "role": "authenticated",
              "iss": issuer, "iat": now, "exp": now + expires_in, **extra}
    return jwt.encode(claims, key, algorithm="ES256")


@pytest.fixture
def env(make_audio):
    store = FakeStore()
    tokens = AccountTokens(PROJECT, key_for=lambda token: OUR_KEY.public_key())
    app = create_app(store, lambda on_cost: FakeSarvam(), account_tokens=tokens)
    with TestClient(app) as client:
        yield SimpleNamespace(client=client, store=store, make_audio=make_audio)


def signed_in(account_token, family_id):
    return {"Authorization": f"Bearer {account_token}", "X-Family-Id": family_id}


def create(env, family="Pickle House", name="Meera", account_token=None):
    headers = {"X-Account-Token": account_token} if account_token else {}
    r = env.client.post("/families", headers=headers, json={"family_name": family, "name": name, "language": "ta-IN"})
    assert r.status_code == 201, r.text
    return r.json()


def join(env, code, name="Arjun", account_token=None):
    headers = {"X-Account-Token": account_token} if account_token else {}
    return env.client.post("/families/join", headers=headers, json={"invite_code": code, "name": name, "language": "ta-IN"})


def link(env, guest_token, account_token):
    return env.client.post("/account/link", headers={**auth(guest_token), "X-Account-Token": account_token})


def my_families(env, account_token):
    return env.client.get("/account/families", headers={"Authorization": f"Bearer {account_token}"})


# --- guest to account, and a second device ---

def test_a_guest_saves_their_family_and_opens_it_on_a_second_device(env):
    guest = create(env)
    google = sign_in_token()
    r = link(env, guest["token"], google)
    assert r.status_code == 200 and r.json()["member"]["linked"] is True

    # A second device: only the Google sign-in, no guest token, no invite code.
    families = my_families(env, google).json()["families"]
    assert [f["family_id"] for f in families] == [guest["family"]["id"]]
    assert families[0]["family_name"] == "Pickle House" and families[0]["member_name"] == "Meera"
    me = env.client.get("/me", headers=signed_in(google, guest["family"]["id"]))
    assert me.status_code == 200 and me.json()["member"]["id"] == guest["member"]["id"]

    # The first device's guest token keeps working.
    assert env.client.get("/me", headers=auth(guest["token"])).status_code == 200


def test_a_signed_in_device_can_do_everything_a_guest_can(env):
    guest = create(env)
    google = sign_in_token()
    link(env, guest["token"], google)
    headers = signed_in(google, guest["family"]["id"])
    path = env.make_audio("n.webm", seconds=3)
    with open(path, "rb") as f:
        note = env.client.post("/notes", headers=headers, files={"file": ("n.webm", f, "audio/webm")})
    assert note.status_code == 201
    assert env.client.post("/episodes", headers=headers, json={"language": "ta-IN"}).status_code in (200, 202)
    assert env.client.patch("/me", headers=headers, json={"name": "Meera K"}).json()["member"]["name"] == "Meera K"
    assert env.client.delete(f"/notes/{note.json()['id']}", headers=headers).status_code == 204


def test_linking_twice_with_the_same_account_is_fine(env):
    guest = create(env)
    google = sign_in_token()
    assert link(env, guest["token"], google).status_code == 200
    assert link(env, guest["token"], google).status_code == 200


def test_me_says_whether_i_am_saved_to_an_account(env):
    guest = create(env)
    assert env.client.get("/me", headers=auth(guest["token"])).json()["member"]["linked"] is False
    link(env, guest["token"], sign_in_token())
    assert env.client.get("/me", headers=auth(guest["token"])).json()["member"]["linked"] is True


# --- two families ---

def test_one_account_holds_two_families(env):
    google = sign_in_token()
    first = create(env, family="Pickle House", account_token=google)  # already signed in: saved at once
    second = create(env, family="Chennai Cousins", name="Meera", account_token=google)
    names = [f["family_name"] for f in my_families(env, google).json()["families"]]
    assert names == ["Pickle House", "Chennai Cousins"]
    me1 = env.client.get("/me", headers=signed_in(google, first["family"]["id"])).json()
    me2 = env.client.get("/me", headers=signed_in(google, second["family"]["id"])).json()
    assert me1["family"]["name"] == "Pickle House" and me2["family"]["name"] == "Chennai Cousins"


def test_joining_while_signed_in_saves_the_family(env):
    family = create(env)
    google = sign_in_token()
    r = join(env, family["family"]["invite_code"], account_token=google)
    assert r.status_code == 201 and r.json()["member"]["linked"] is True
    assert [f["family_id"] for f in my_families(env, google).json()["families"]] == [family["family"]["id"]]


def test_joining_a_family_i_am_already_in_points_me_to_it(env):
    google = sign_in_token()
    family = create(env, account_token=google)
    r = join(env, family["family"]["invite_code"], name="Meera again", account_token=google)
    assert r.status_code == 409 and "already in this family" in r.text
    assert len(env.store.list_members(family["family"]["id"])) == 1  # no second Meera was made


def test_no_families_yet(env):
    assert my_families(env, sign_in_token()).json() == {"families": []}


# --- another person's account, and another family ---

def test_a_member_saved_to_one_account_cannot_be_taken_by_another(env):
    guest = create(env)
    link(env, guest["token"], sign_in_token())
    r = link(env, guest["token"], sign_in_token())  # someone with the guest token signs in as someone else
    assert r.status_code == 409 and "another Google account" in r.text


def test_an_account_gets_one_place_in_each_family(env):
    family = create(env)
    arjun = join(env, family["family"]["invite_code"]).json()
    google = sign_in_token()
    link(env, family["token"], google)
    r = link(env, arjun["token"], google)
    assert r.status_code == 409 and "already has a place in this family" in r.text


def test_an_account_cannot_open_a_family_it_is_not_in(env):
    mine, theirs = create(env, family="Mine"), create(env, family="Theirs")
    google = sign_in_token()
    link(env, mine["token"], google)
    other_family = theirs["family"]["id"]
    headers = signed_in(google, other_family)
    for method, path in (("get", "/me"), ("get", "/episodes"), ("patch", "/me"), ("delete", "/me"),
                         ("post", "/family/invite-code"), ("patch", "/family")):
        r = env.client.request(method.upper(), path, headers=headers, json={"name": "x"})
        assert r.status_code == 403, (method, path, r.status_code)
    assert env.client.get("/me", headers=auth(theirs["token"])).status_code == 200  # untouched


def test_another_persons_account_sees_none_of_my_families(env):
    guest = create(env)
    link(env, guest["token"], sign_in_token())
    stranger = sign_in_token()
    assert my_families(env, stranger).json() == {"families": []}
    assert env.client.get("/me", headers=signed_in(stranger, guest["family"]["id"])).status_code == 403


def test_the_family_must_be_named_and_real(env):
    google = sign_in_token()
    assert env.client.get("/me", headers={"Authorization": f"Bearer {google}"}).status_code == 400
    assert env.client.get("/me", headers=signed_in(google, "not-a-uuid")).status_code == 400
    assert env.client.get("/me", headers=signed_in(google, str(uuid.uuid4()))).status_code == 403


# --- tokens we refuse ---

@pytest.mark.parametrize("bad", [
    sign_in_token(expires_in=-120),                                   # expired
    sign_in_token(key=OTHER_KEY),                                     # forged: someone else's key
    sign_in_token(issuer="https://other-project.supabase.co/auth/v1"),  # another Supabase project
    sign_in_token(aud="anon"),                                        # not a signed-in person
    sign_in_token(role="anon"),
    sign_in_token(is_anonymous=True),
    sign_in_token(account="not-a-uuid"),
    "a.b.c",                                                          # broken
])
def test_bad_sign_in_tokens_are_refused_everywhere(env, bad):
    guest = create(env)
    assert my_families(env, bad).status_code == 401
    assert env.client.get("/me", headers=signed_in(bad, guest["family"]["id"])).status_code == 401
    assert link(env, guest["token"], bad).status_code == 401
    assert env.client.post("/families", headers={"X-Account-Token": bad},
                           json={"family_name": "F", "name": "N", "language": "ta-IN"}).status_code == 401


def test_an_expired_sign_in_asks_to_sign_in_again(env):
    r = my_families(env, sign_in_token(expires_in=-120))
    assert r.json()["detail"] == "Your sign-in has ended. Please sign in again."


def test_a_shared_secret_token_is_refused(env):
    # Only the project's own key pair is trusted, never a token signed with a shared secret.
    token = jwt.encode({"sub": str(uuid.uuid4()), "aud": "authenticated", "role": "authenticated",
                        "iss": f"{PROJECT}/auth/v1", "exp": int(time.time()) + 60}, "a-shared-secret-of-at-least-32-bytes!", algorithm="HS256")
    assert my_families(env, token).status_code == 401


def test_my_families_needs_a_sign_in(env):
    guest = create(env)
    assert env.client.get("/account/families").status_code == 401
    assert env.client.get("/account/families", headers=auth(guest["token"])).status_code == 401
    assert env.client.post("/account/link", headers=auth(guest["token"])).status_code == 401


def test_linking_needs_a_guest_token(env):
    r = env.client.post("/account/link", headers={"X-Account-Token": sign_in_token()})
    assert r.status_code == 401


# --- sign out and delete ---

def test_delete_everything_removes_the_link_and_the_account_when_no_family_is_left(env):
    google = sign_in_token()
    account = jwt.decode(google, options={"verify_signature": False})["sub"]
    first = create(env, family="One", account_token=google)
    second = create(env, family="Two", account_token=google)

    assert env.client.delete("/me", headers=signed_in(google, first["family"]["id"])).status_code == 204
    assert env.store.deleted_accounts == []  # one family is left, so the account stays
    assert [f["family_name"] for f in my_families(env, google).json()["families"]] == ["Two"]

    assert env.client.delete("/me", headers=auth(second["token"])).status_code == 204
    assert env.store.deleted_accounts == [account]
    assert my_families(env, google).json() == {"families": []}


def test_deleting_one_member_never_touches_another_persons_account(env):
    family = create(env, account_token=sign_in_token())
    arjun_google = sign_in_token()
    arjun = join(env, family["family"]["invite_code"], account_token=arjun_google).json()
    assert env.client.delete("/me", headers=auth(family["token"])).status_code == 204
    assert len(env.store.deleted_accounts) == 1
    assert env.client.get("/me", headers=signed_in(arjun_google, family["family"]["id"])).status_code == 200
    assert env.client.get("/me", headers=auth(arjun["token"])).status_code == 200


def test_guest_notes_still_work_untouched(env):
    guest = create(env)
    assert send_note(env, guest["token"]).status_code == 201
