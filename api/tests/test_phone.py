"""Phone numbers (Prompt 7A): saved in full international form, +<country code><number>.
Older numbers saved without a country code are kept as they are until their owner confirms one."""

import pytest

from tests.test_api import auth, env, join, new_family  # noqa: F401 (env is a fixture)


def create(env, phone):
    return env.client.post("/families", json={"family_name": "F", "name": "Meera", "language": "ta-IN", "phone": phone})


@pytest.mark.parametrize("typed,saved", [
    ("+91 98765 43210", "+919876543210"),
    ("+91-98765-43210", "+919876543210"),
    ("+44 (20) 7946 0958", "+442079460958"),
    ("+1 415 555 0134", "+14155550134"),
])
def test_numbers_are_saved_in_full_international_form(env, typed, saved):
    r = create(env, typed)
    assert r.status_code == 201, r.text
    assert r.json()["member"]["phone"] == saved


@pytest.mark.parametrize("typed", ["98765 43210", "+91", "+0 98765 43210", "+91 98765 43210 12345 6", "call me"])
def test_a_number_without_a_country_code_or_the_wrong_length_is_refused(env, typed):
    r = create(env, typed)
    assert r.status_code == 422
    if typed == "98765 43210":
        assert "country code" in r.text


def test_joining_checks_the_number_the_same_way(env):
    family = new_family(env.client)
    code = family["family"]["invite_code"]
    r = env.client.post("/families/join", json={"invite_code": code, "name": "A", "language": "ta-IN", "phone": "98765 43210"})
    assert r.status_code == 422
    r = env.client.post("/families/join", json={"invite_code": code, "name": "A", "language": "ta-IN", "phone": "+91 98765 43210"})
    assert r.json()["member"]["phone"] == "+919876543210"


def test_no_number_is_fine(env):
    assert create(env, None).json()["member"]["phone"] is None
    assert create(env, "  ").json()["member"]["phone"] is None


def old_member(env):
    """A member saved before 28 December, with a number that has no country code."""
    family = new_family(env.client)
    env.store.members[family["member"]["id"]]["phone"] = "98765 43210"
    return family


def test_an_old_number_is_never_changed_silently(env):
    family = old_member(env)
    me = env.client.get("/me", headers=auth(family["token"])).json()
    assert me["member"]["phone"] == "98765 43210"
    # Changing only the language leaves the old number exactly as it was.
    r = env.client.patch("/me", headers=auth(family["token"]), json={"language": "hi-IN"})
    assert r.status_code == 200 and r.json()["member"]["phone"] == "98765 43210"
    assert r.json()["member"]["language"] == "hi-IN"


def test_the_owner_confirms_the_country_of_an_old_number(env):
    family = old_member(env)
    r = env.client.patch("/me", headers=auth(family["token"]), json={"phone": "+91 98765 43210"})
    assert r.status_code == 200 and r.json()["member"]["phone"] == "+919876543210"


def test_an_edit_only_changes_what_is_sent(env):
    family = new_family(env.client, name="Meera")
    env.client.patch("/me", headers=auth(family["token"]), json={"phone": "+91 98765 43210"})
    r = env.client.patch("/me", headers=auth(family["token"]), json={"name": "Meera K"})
    assert r.json()["member"] == {**r.json()["member"], "name": "Meera K", "phone": "+919876543210", "language": "en-IN"}
    r = env.client.patch("/me", headers=auth(family["token"]), json={"phone": None})
    assert r.json()["member"]["phone"] is None


def test_an_edit_still_checks_each_field(env):
    family = new_family(env.client)
    assert env.client.patch("/me", headers=auth(family["token"]), json={"phone": "98765 43210"}).status_code == 422
    assert env.client.patch("/me", headers=auth(family["token"]), json={"name": " "}).status_code == 422
    assert env.client.patch("/me", headers=auth(family["token"]), json={"language": "bn-IN"}).status_code == 422
    assert env.client.patch("/me", headers=auth(family["token"]), json={"name": None}).status_code == 422
