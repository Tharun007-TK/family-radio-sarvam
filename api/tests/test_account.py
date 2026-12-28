"""Edit my account (Prompt 6.2): PATCH /me for my own details, PATCH /family for the family's name.

The person who made the family is its first member. If they leave, the earliest remaining member
takes over, so the family can always be renamed by someone.
"""

from tests.test_api import auth, env, join, make_show, new_family, send_note  # noqa: F401 (env is a fixture)

MINE = {"name": "Meera K", "language": "hi-IN", "phone": "+91 98765 43210"}


def edit_me(env, token, **changes):
    return env.client.patch("/me", headers=auth(token), json={**MINE, **changes})


def rename(env, token, name="The Pickle House"):
    return env.client.patch("/family", headers=auth(token), json={"name": name})


def test_i_can_edit_my_name_language_and_phone(env):
    family = new_family(env.client)
    r = edit_me(env, family["token"])
    assert r.status_code == 200, r.text
    # The number is saved in full international form (Prompt 7A).
    assert r.json()["member"] == {**r.json()["member"], **MINE, "phone": "+919876543210"}
    me = env.client.get("/me", headers=auth(family["token"])).json()
    assert me["member"]["name"] == "Meera K" and me["member"]["language"] == "hi-IN"


def test_i_can_remove_my_phone_number(env):
    family = new_family(env.client)
    edit_me(env, family["token"])
    r = edit_me(env, family["token"], phone="")
    assert r.status_code == 200 and r.json()["member"]["phone"] is None


def test_my_details_are_checked_like_when_joining(env):
    family = new_family(env.client)
    assert edit_me(env, family["token"], name="  ").status_code == 422
    assert edit_me(env, family["token"], language="bn-IN").status_code == 422
    assert edit_me(env, family["token"], phone="call me").status_code == 422


def test_editing_my_details_never_changes_anyone_else(env):
    family = new_family(env.client, name="Meera")
    arjun = join(env.client, family["family"]["invite_code"], name="Arjun").json()
    other = new_family(env.client, family="Family B", name="Ravi")
    edit_me(env, arjun["token"], name="Arjun S")
    names = sorted(m["name"] for m in env.store.members.values())
    assert names == ["Arjun S", "Meera", "Ravi"]
    # The body has no member id: PATCH /me can only ever reach the caller.
    r = env.client.patch("/me", headers=auth(other["token"]), json={**MINE, "id": arjun["member"]["id"]})
    assert r.status_code == 200
    assert env.store.members[arjun["member"]["id"]]["name"] == "Arjun S"


def test_editing_needs_a_valid_token(env):
    assert env.client.patch("/me", json=MINE).status_code == 401
    assert env.client.patch("/family", json={"name": "X"}).status_code == 401


def test_only_the_person_who_made_the_family_can_rename_it(env):
    family = new_family(env.client, name="Meera")
    arjun = join(env.client, family["family"]["invite_code"], name="Arjun").json()
    assert rename(env, arjun["token"]).status_code == 403
    r = rename(env, family["token"])
    assert r.status_code == 200 and r.json()["family"]["name"] == "The Pickle House"
    me = env.client.get("/me", headers=auth(arjun["token"])).json()
    assert me["family"]["name"] == "The Pickle House"
    assert me["family"]["creator_id"] == family["member"]["id"]


def test_another_family_cannot_rename_mine(env):
    a = new_family(env.client, family="Family A")
    b = new_family(env.client, family="Family B", name="Ravi")
    rename(env, b["token"], "Taken over")
    assert env.store.families[a["family"]["id"]]["name"] == "Family A"


def test_a_family_name_is_checked(env):
    family = new_family(env.client)
    assert rename(env, family["token"], "   ").status_code == 422
    assert rename(env, family["token"], "x" * 61).status_code == 422


def test_when_the_creator_deletes_everything_the_earliest_remaining_member_takes_over(env):
    family = new_family(env.client, name="Meera")
    arjun = join(env.client, family["family"]["invite_code"], name="Arjun").json()
    paati = join(env.client, family["family"]["invite_code"], name="Paati").json()
    assert rename(env, arjun["token"]).status_code == 403

    assert env.client.delete("/me", headers=auth(family["token"])).status_code == 204
    me = env.client.get("/me", headers=auth(paati["token"])).json()
    assert me["family"]["creator_id"] == arjun["member"]["id"]
    assert rename(env, arjun["token"]).status_code == 200
    assert rename(env, paati["token"]).status_code == 403


def test_past_shows_keep_the_name_i_had_that_day(env):
    family = new_family(env.client, name="Meera")
    send_note(env, family["token"])
    make_show(env, family["token"])
    edit_me(env, family["token"], name="Meera K")
    shows = env.client.get("/episodes", headers=auth(family["token"])).json()["shows"]
    assert shows[0]["speakers"] == ["Meera"]
