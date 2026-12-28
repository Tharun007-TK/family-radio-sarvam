"""The Family Radio API.

Who is asking: every request after joining sends `Authorization: Bearer <token>`. We look up the
member by the token's hash, and every note, episode and audio link is checked against that
member's family. Another family's things answer "not found", the same as things that don't exist.

Someone signed in with Google (optional) sends their Supabase sign-in token instead, plus
`X-Family-Id`: which of their families to open. We check the sign-in token ourselves (app/accounts.py)
and then look for the member of that family who is linked to that account. The browser picks the
family; only the database says whether the account belongs to it.
"""

import hashlib
import logging
import re
import tempfile
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, field_validator

from app import audio, config
from app.accounts import SIGNED_OUT_MESSAGE, AccountError, AccountTokens, looks_like_account_token
from app.jobs import RESTART_MESSAGE, STALE_MINUTES, run_episode_job
from app.security import RateLimiter, SignupMemory, hash_token, new_invite_code, new_token, normalise_invite_code, today_start_utc
from app.transcribe import transcribe_note

log = logging.getLogger("family_radio.api")
router = APIRouter()

LANGUAGE_MESSAGE = "Please choose one of the show languages."
# Full international form: + then the country code and number, 8 to 15 digits (E.164), no leading 0.
INTERNATIONAL_PHONE = re.compile(r"^\+[1-9][0-9]{7,14}$")


def clean_phone(value: str | None) -> str | None:
    """"+91 98765 43210" becomes "+919876543210". Empty means no number. A number without a country
    code is refused: we never guess the country."""
    value = (value or "").strip()
    if not value:
        return None
    compact = re.sub(r"[\s().-]", "", value)
    if not compact.startswith("+"):
        raise ValueError("Please add the country code, like +91.")
    if not INTERNATIONAL_PHONE.match(compact):
        raise ValueError("That phone number doesn't look right. Check the country code and the number.")
    return compact


# --- request bodies ---

class MemberDetails(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    language: str
    phone: str | None = Field(default=None, max_length=20)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Please tell us your name.")
        return value

    @field_validator("language")
    @classmethod
    def known_language(cls, value: str) -> str:
        if value not in config.VOICES:
            raise ValueError(LANGUAGE_MESSAGE)
        return value

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return clean_phone(value)


class MemberEdit(BaseModel):
    """PATCH /me: only the fields that are sent change. So changing your language never touches an
    older number saved without a country code; that number changes only when its owner confirms it."""
    name: str | None = Field(default=None, max_length=40)
    language: str | None = None
    phone: str | None = Field(default=None, max_length=24)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str:
        value = (value or "").strip()
        if not value:
            raise ValueError("Please tell us your name.")
        return value

    @field_validator("language")
    @classmethod
    def known_language(cls, value: str | None) -> str:
        if value not in config.VOICES:
            raise ValueError(LANGUAGE_MESSAGE)
        return value

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return clean_phone(value)


class NewFamily(MemberDetails):
    family_name: str = Field(min_length=1, max_length=60)
    # One random ID per sign-up form, so the same sign-up sent twice makes one family (see SignupMemory).
    request_id: str | None = Field(default=None, min_length=16, max_length=64)

    @field_validator("family_name")
    @classmethod
    def clean_family_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Please give your family a name.")
        return value


class JoinFamily(MemberDetails):
    invite_code: str = Field(min_length=1, max_length=40)
    # One random ID per join form, so the same join sent twice makes one member (see SignupMemory).
    request_id: str | None = Field(default=None, min_length=16, max_length=64)


class FamilyName(BaseModel):
    name: str = Field(min_length=1, max_length=60)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Please give your family a name.")
        return value


class NewEpisode(BaseModel):
    language: str

    @field_validator("language")
    @classmethod
    def known_language(cls, value: str) -> str:
        if value not in config.VOICES:
            raise ValueError(LANGUAGE_MESSAGE)
        return value


# --- helpers ---

def get_store(request: Request):
    return request.app.state.store


# The database is in another region, so every read is a slow round trip. Reads that don't depend on
# each other are sent at the same time: the page waits for one trip instead of three.
_reads = ThreadPoolExecutor(max_workers=16, thread_name_prefix="db-read")


def together(*reads):
    """Run independent reads at the same time and return their results in the same order.
    Only for reads: each is a separate request, so none of them can see another half-done."""
    futures = [_reads.submit(read) for read in reads]
    return [future.result() for future in futures]


GUEST_MESSAGE = "Please join your family again from your invite link."


def bearer(authorization: str | None) -> str | None:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    return authorization.removeprefix("Bearer ").strip() or None


def account_id_from(request: Request, token: str | None) -> str:
    """The account id inside a sign-in token we have checked ourselves. Never one the browser sends."""
    if not token:
        raise HTTPException(401, SIGNED_OUT_MESSAGE)
    try:
        return request.app.state.account_tokens.account_id(token)
    except AccountError as e:
        raise HTTPException(401, SIGNED_OUT_MESSAGE) from e


def current_member(request: Request, authorization: str | None = Header(default=None),
                   x_family_id: str | None = Header(default=None)) -> dict:
    token = bearer(authorization)
    if token and looks_like_account_token(token):
        account_id = account_id_from(request, token)
        if not x_family_id or not valid_uuid(x_family_id):
            raise HTTPException(400, "Please choose your family again from My families.")
        member = get_store(request).get_member_by_account(x_family_id, account_id)
        if member is None:  # not their family, or a family that is gone
            raise HTTPException(403, "This Google account isn't saved to that family.")
        return member
    member = get_store(request).get_member_by_token_hash(hash_token(token)) if token else None
    if member is None:
        raise HTTPException(401, GUEST_MESSAGE)
    return member


def current_account(request: Request, authorization: str | None = Header(default=None)) -> str:
    """Routes for the account itself (My families) take only a sign-in token."""
    token = bearer(authorization)
    if not token or not looks_like_account_token(token):
        raise HTTPException(401, SIGNED_OUT_MESSAGE)
    return account_id_from(request, token)


def optional_account(request: Request, x_account_token: str | None = Header(default=None)) -> str | None:
    """Create and Join: someone already signed in has the new family saved to their account at once."""
    return account_id_from(request, x_account_token) if x_account_token else None


def link_to_account(store, member: dict, account_id: str) -> dict:
    """Link a member to an account. A member already linked to an account stays with it, and an account
    gets one place in each family. The database enforces the second rule too (a unique index), and
    the update only happens while the member is still unlinked, so two requests at once can't both win."""
    if member.get("auth_user_id") == account_id:
        return member
    if member.get("auth_user_id"):
        raise HTTPException(409, "This family member is already saved to another Google account.")
    if store.get_member_by_account(member["family_id"], account_id):
        raise HTTPException(409, "This Google account already has a place in this family.")
    linked = store.link_member(member["id"], account_id)
    if linked is None:
        raise HTTPException(409, "This family member is already saved to another Google account.")
    return linked


def client_ip(request: Request) -> str:
    """The visitor's address, for rate limits. On Render, Cloudflare sits in front of the server and
    sets CF-Connecting-IP to the address that connected to it, replacing any value the visitor sent.
    X-Forwarded-For can't be used: its last entry is Render's own proxy, and the visitor can put
    anything at its start. Without Cloudflare (on a laptop) we use the connection's address."""
    visitor = (request.headers.get("cf-connecting-ip") or "").strip()
    forwarded = [e.strip() for e in (request.headers.get("x-forwarded-for") or "").split(",") if e.strip()]

    # A check on the live server: Cloudflare adds the visitor third from the end of X-Forwarded-For
    # (then its own edge, then Render). "yes" means both agree. Only yes or no is logged, never an address.
    added_by_cloudflare = forwarded[-3] if len(forwarded) >= 3 else None
    log.info("visitor address: forwarded entries=%d, cf-connecting-ip=%s, matches the entry Cloudflare added=%s",
             len(forwarded), "present" if visitor else "missing",
             "yes" if visitor and visitor == added_by_cloudflare else "no")

    if visitor:
        return visitor
    return request.client.host if request.client else "unknown"


def valid_uuid(value: str) -> bool:
    try:
        uuid.UUID(value)
        return True
    except ValueError:
        return False


def check_daily_budget(store) -> None:
    if store.total_cost_since(today_start_utc()) >= config.DAILY_RUPEE_LIMIT:
        raise HTTPException(429, "Family Radio has reached its limit for today. Please try again tomorrow.")


def public_family(family: dict) -> dict:
    return {"id": family["id"], "name": family["name"], "invite_code": family["invite_code"]}


def family_creator_id(members: list[dict]) -> str | None:
    """The person who started the family is its first member: the family and that member are made
    together, before anyone else can join. If they leave, the earliest remaining member takes over.
    So no column is needed, and the family can always be renamed by someone."""
    return members[0]["id"] if members else None


def public_member(member: dict) -> dict:
    return {"id": member["id"], "name": member["name"], "language": member["language"], "phone": member["phone"]}


def my_member(member: dict) -> dict:
    """What I see about myself: also whether I'm saved to a Google account. Never the account id."""
    return {**public_member(member), "linked": bool(member.get("auth_user_id"))}


def public_note(note: dict, member_name: str) -> dict:
    return {
        "id": note["id"], "member_id": note["member_id"], "member_name": member_name,
        "duration": note["duration"], "transcript": note["transcript"],
        "spoken_language": note["spoken_language"], "created_at": note["created_at"],
    }


def episode_response(store, episode: dict) -> dict:
    want_members = bool(episode["nudge_member_id"])
    want_audio = episode["status"] == "ready" and bool(episode["audio_path"])
    members, audio_url = together(
        lambda: store.list_members(episode["family_id"]) if want_members else [],
        lambda: store.signed_audio_url(episode["audio_path"], config.SIGNED_URL_SECONDS) if want_audio else None,
    )
    member = next((m for m in members if m["id"] == episode["nudge_member_id"]), None)
    call_member = public_member(member) if member else None
    return {
        "id": episode["id"], "language": episode["language"], "status": episode["status"],
        "error": episode["error"], "script": episode["script"], "call_member": call_member,
        "audio_url": audio_url, "created_at": episode["created_at"],
    }


def no_progress_since() -> str:
    """Shows that have not moved since this time (10 minutes ago) are treated as abandoned."""
    return (datetime.now(timezone.utc) - timedelta(minutes=STALE_MINUTES)).isoformat()


UNFINISHED = ("queued", "writing", "recording")


def fail_if_abandoned(store, episode: dict) -> dict:
    """A show left unfinished by a restart would otherwise say "making" forever. When someone looks
    at it and it has not moved for 10 minutes, mark it failed so they can make it again."""
    updated = episode.get("updated_at")
    if episode["status"] in UNFINISHED and updated and datetime.fromisoformat(updated) < datetime.fromisoformat(no_progress_since()):
        store.update_episode(episode["id"], {"status": "failed", "error": RESTART_MESSAGE, "failed_step": "restart"})
        return store.get_episode(episode["id"]) or episode
    return episode


def episode_audio_path(family_id: str, episode_id: str) -> str:
    return f"{family_id}/episodes/{episode_id}.mp3"


def remove_episode(store, episode: dict) -> None:
    """Audio first, then the row, so a failure leaves the row to find and try again.
    Always removes the show's usual file too: a show still being made has uploaded it before
    audio_path is saved."""
    paths = {episode_audio_path(episode["family_id"], episode["id"])}
    if episode.get("audio_path"):
        paths.add(episode["audio_path"])
    store.remove_audio(sorted(paths))
    store.delete_episode(episode["id"])


def erase_member(store, member: dict) -> None:
    """Delete everything of one member: every show that used any of their notes (from any day), their
    notes' recordings and words, then their name, phone number and token. If they were the last member,
    the family and anything left in its audio folder go too. Other members' notes stay.

    Every step deletes audio before rows, and the member row goes last, so if anything fails halfway
    the person is still signed in and can simply try again: a retry finishes what is left."""
    family_id = member["family_id"]
    notes = store.list_notes_by_member(member["id"])
    for note in notes:
        for episode in store.list_episodes_with_note(note["id"]):
            if episode["family_id"] == family_id:
                remove_episode(store, episode)
    store.remove_audio([note["audio_path"] for note in notes])
    for note in notes:
        store.delete_note(note["id"])

    last = all(m["id"] == member["id"] for m in store.list_members(family_id))
    if last:  # nobody else is left to hear anything in the family's folder
        store.remove_audio(store.list_family_audio(family_id))
    store.delete_member(member["id"])
    if last:
        store.delete_family(family_id)


# --- endpoints ---

@router.get("/health")
def health() -> dict:
    return {"status": "ok"}


@router.post("/families", status_code=201)
def create_family(body: NewFamily, request: Request, account_id: str | None = Depends(optional_account)) -> dict:
    store = get_store(request)
    ip = client_ip(request)

    def make() -> dict:
        # Counted only when a family is really made: a repeated sign-up gets its saved answer instead.
        if config.FAMILY_LIMIT_ON and not request.app.state.family_limiter.allow(ip):
            raise HTTPException(429, "Lots of families were started from this network in the last hour. "
                                     "Please try again in a little while.")
        family = store.create_family(body.family_name, new_invite_code())
        token = new_token()
        member = store.create_member(family["id"], body.name, body.language, body.phone, hash_token(token))
        if account_id:
            member = link_to_account(store, member, account_id)
        return {"token": token, "family": public_family(family), "member": my_member(member)}

    if body.request_id is None:
        return make()
    return request.app.state.signups.once(body.request_id, make)


@router.post("/families/join", status_code=201)
def join_family(body: JoinFamily, request: Request, account_id: str | None = Depends(optional_account)) -> dict:
    if not request.app.state.join_limiter.allow(client_ip(request)):
        raise HTTPException(429, "Too many tries. Please wait 15 minutes and try again.")
    store = get_store(request)
    family = store.get_family_by_invite(normalise_invite_code(body.invite_code))
    if family is None:
        raise HTTPException(404, "That invite code doesn't match a family. Please check it and try again.")

    def make() -> dict:
        if account_id and store.get_member_by_account(family["id"], account_id):
            raise HTTPException(409, "You're already in this family. Open it from My families.")
        token = new_token()
        member = store.create_member(family["id"], body.name, body.language, body.phone, hash_token(token))
        if account_id:
            member = link_to_account(store, member, account_id)
        return {"token": token, "family": public_family(family), "member": my_member(member)}

    if body.request_id is None:
        return make()
    # Keyed by family too, so one ID can never return someone else's family.
    return request.app.state.signups.once(f"join:{family['id']}:{body.request_id}", make)


@router.get("/me")
def me(request: Request, member: dict = Depends(current_member)) -> dict:
    store, family_id = get_store(request), member["family_id"]
    family, members, notes = together(
        lambda: store.get_family(family_id),
        lambda: store.list_members(family_id),
        lambda: store.list_notes_since(family_id, today_start_utc()),
    )
    names = {m["id"]: m["name"] for m in members}
    return {
        "member": my_member(member),
        "family": {**public_family(family), "creator_id": family_creator_id(members)},
        "members": [public_member(m) for m in members],
        "notes": [public_note(n, names.get(n["member_id"], "")) for n in notes],
    }


@router.patch("/me")
def edit_me(body: MemberEdit, request: Request, member: dict = Depends(current_member)) -> dict:
    """My own name, listening language or phone number (empty removes it): only the fields sent.
    There is no member id in the request: this can only ever change the person asking.
    Past shows keep the name they had."""
    fields = {key: getattr(body, key) for key in body.model_fields_set & {"name", "language", "phone"}}
    updated = get_store(request).update_member(member["id"], fields) if fields else member
    return {"member": my_member(updated)}


@router.patch("/family")
def rename_family(body: FamilyName, request: Request, member: dict = Depends(current_member)) -> dict:
    store = get_store(request)
    members = store.list_members(member["family_id"])
    creator = family_creator_id(members)
    if member["id"] != creator:
        raise HTTPException(403, "Only the person who started the family can rename it.")
    family = store.update_family(member["family_id"], {"name": body.name})
    return {"family": {**public_family(family), "creator_id": creator}}


@router.post("/family/invite-code")
def replace_invite_code(request: Request, member: dict = Depends(current_member)) -> dict:
    """A new invite code. The old link and QR code stop working at once; everyone already in the
    family stays in. Only the person who started the family can do this."""
    store = get_store(request)
    members = store.list_members(member["family_id"])
    creator = family_creator_id(members)
    if member["id"] != creator:
        raise HTTPException(403, "Only the person who started the family can make a new invite code.")
    for _ in range(5):  # 31^10 codes, so a clash is very unlikely; never reuse another family's code
        code = new_invite_code()
        if store.get_family_by_invite(code) is None:
            break
    else:
        raise HTTPException(503, "We couldn't make a new code just now. Please try again.")
    family = store.update_family(member["family_id"], {"invite_code": code})
    return {"family": {**public_family(family), "creator_id": creator}}


@router.delete("/me", status_code=204)
def delete_me(request: Request, member: dict = Depends(current_member)) -> Response:
    """Delete everything of mine. Answers 204 only when nothing of this member is left."""
    store = get_store(request)
    try:
        erase_member(store, member)
    except Exception as e:
        log.exception("Delete everything of mine stopped halfway")
        raise HTTPException(503, "We couldn't finish just now, so not everything is deleted yet. "
                                 "Please try again.") from e
    # The account link went with the member. Once no family is left, the account itself goes too:
    # its email address and name, which Supabase keeps for Google sign-in.
    account_id = member.get("auth_user_id")
    if account_id and not store.list_members_by_account(account_id):
        try:
            store.delete_account(account_id)
        except Exception:
            log.exception("The Google account record could not be deleted")  # never the id or email
    return Response(status_code=204)


@router.get("/account/families")
def my_families(request: Request, account_id: str = Depends(current_account)) -> dict:
    """Every family this account is saved to, oldest first. With only a sign-in token: no family id."""
    store = get_store(request)
    families = []
    for member in store.list_members_by_account(account_id):
        family = store.get_family(member["family_id"])
        if family:
            families.append({"family_id": family["id"], "family_name": family["name"], "member_name": member["name"]})
    return {"families": families}


@router.post("/account/link")
def link_account(request: Request, authorization: str | None = Header(default=None),
                 x_account_token: str | None = Header(default=None)) -> dict:
    """Save this device's family to a Google account. Needs both: the guest token (who I am in the
    family) and the sign-in token (which account). Neither id comes from the browser as plain data."""
    token = bearer(authorization)
    member = get_store(request).get_member_by_token_hash(hash_token(token)) if token and not looks_like_account_token(token) else None
    if member is None:
        raise HTTPException(401, GUEST_MESSAGE)
    account_id = account_id_from(request, x_account_token)
    return {"member": my_member(link_to_account(get_store(request), member, account_id))}


@router.post("/notes", status_code=201)
def create_note(request: Request, file: UploadFile = File(...), member: dict = Depends(current_member)) -> dict:
    store = get_store(request)
    family_id = member["family_id"]
    if len(store.list_notes_since(family_id, today_start_utc())) >= config.NOTES_PER_FAMILY_PER_DAY:
        raise HTTPException(429, f"Your family has left {config.NOTES_PER_FAMILY_PER_DAY} notes today. "
                                 "New notes can be added again tomorrow.")
    check_daily_budget(store)

    data = file.file.read(config.MAX_UPLOAD_BYTES + 1)
    if len(data) > config.MAX_UPLOAD_BYTES:
        raise HTTPException(413, "This recording is too large. Please keep notes under 30 seconds.")
    if not data:
        raise HTTPException(422, "We couldn't read this recording. Please record it again.")

    with tempfile.TemporaryDirectory() as tmp:
        upload = Path(tmp) / "upload"
        upload.write_bytes(data)
        try:
            wav = audio.to_wav(upload, Path(tmp) / "note.wav")
            seconds = audio.check_note_length(wav)
        except audio.AudioError as e:
            raise HTTPException(422, str(e)) from e

        names = [m["name"] for m in store.list_members(family_id)]
        client = request.app.state.sarvam_factory(lambda kind, rupees: store.add_cost(family_id, kind, rupees))
        try:
            transcript = transcribe_note(client, wav, seconds, names)
        except Exception as e:
            log.exception("Transcription failed")
            raise HTTPException(503, "We couldn't listen to your note just now. Please try sending it again.") from e
        if not transcript.text:
            raise HTTPException(422, "We couldn't hear any words. Please try again, a little closer to the phone.")

        note_id = str(uuid.uuid4())
        audio_path = f"{family_id}/notes/{note_id}.wav"
        store.upload_audio(audio_path, wav.read_bytes(), "audio/wav")

    note = store.create_note({
        "id": note_id, "family_id": family_id, "member_id": member["id"], "audio_path": audio_path,
        "transcript": transcript.text, "spoken_language": transcript.language, "duration": round(seconds, 1),
    })
    return public_note(note, member["name"])


@router.delete("/notes/{note_id}", status_code=204)
def delete_note(note_id: str, request: Request, member: dict = Depends(current_member)) -> Response:
    store = get_store(request)
    note = store.get_note(note_id) if valid_uuid(note_id) else None
    if note is None or note["family_id"] != member["family_id"]:
        raise HTTPException(404, "We couldn't find that note.")
    if note["member_id"] != member["id"]:
        raise HTTPException(403, "You can only delete your own notes.")
    # Delete means delete: every show that used this note goes too, with its audio.
    for episode in store.list_episodes_with_note(note_id):
        if episode["family_id"] == member["family_id"]:
            remove_episode(store, episode)
    store.remove_audio([note["audio_path"]])
    store.delete_note(note_id)
    return Response(status_code=204)


@router.post("/episodes")
def create_episode(body: NewEpisode, request: Request, background: BackgroundTasks,
                   member: dict = Depends(current_member)) -> JSONResponse:
    store = get_store(request)
    family_id = member["family_id"]
    since = today_start_utc()
    notes = store.list_notes_since(family_id, since)
    if not notes:
        raise HTTPException(409, "Nobody has spoken yet today. Leave a note first.")

    note_ids = [n["id"] for n in notes]
    notes_hash = hashlib.sha256(",".join(note_ids).encode()).hexdigest()

    # Same notes, same language: reuse the show. This costs nothing.
    existing = store.find_episode(family_id, body.language, notes_hash)
    if existing:
        existing = fail_if_abandoned(store, existing)
    if existing and existing["status"] != "failed":
        return JSONResponse(episode_response(store, existing), status_code=200)

    if store.count_episodes_since(family_id, since) >= config.EPISODES_PER_FAMILY_PER_DAY:
        raise HTTPException(429, f"Your family has made {config.EPISODES_PER_FAMILY_PER_DAY} "
                                 "new shows today. You can still replay them. New shows start again tomorrow.")
    check_daily_budget(store)

    if existing:  # a failed show: keep it (it still counts toward today's limit) but free its slot
        store.update_episode(existing["id"], {"notes_hash": f"{notes_hash}:failed:{existing['id']}"})

    episode = store.create_episode({
        "family_id": family_id, "language": body.language, "notes_hash": notes_hash, "note_ids": note_ids,
    })
    if episode is None:  # someone else asked at the same moment; share their show
        return JSONResponse(episode_response(store, store.find_episode(family_id, body.language, notes_hash)))

    background.add_task(run_episode_job, store, request.app.state.sarvam_factory, episode["id"])
    return JSONResponse(episode_response(store, episode), status_code=202)


PAST_SHOWS_LIMIT = 30


def show_speakers(store, episode: dict, member_names: dict[str, str]) -> list[str]:
    """Who spoke in a show, in show order. The timeline keeps the names as they were that day, so
    renaming yourself later leaves past shows unchanged. Shows made before 26 December have no
    timeline: their notes give the speakers instead."""
    timeline = (episode.get("script") or {}).get("timeline")
    if timeline:
        names = [part["name"] for part in timeline if part.get("kind") == "note" and part.get("name")]
    else:
        notes = [store.get_note(note_id) for note_id in episode.get("note_ids") or []]
        names = [member_names.get(n["member_id"], "") for n in notes if n]
    return list(dict.fromkeys(name for name in names if name))  # each person once


@router.get("/episodes")
def list_past_shows(request: Request, member: dict = Depends(current_member)) -> dict:
    """This family's finished shows, newest first. No audio links here: opening a show asks
    GET /episodes/{id} for a fresh one. Nothing here calls Sarvam."""
    store = get_store(request)
    family_id = member["family_id"]
    members, episodes = together(
        lambda: store.list_members(family_id),
        lambda: store.list_ready_episodes(family_id, PAST_SHOWS_LIMIT),
    )
    member_names = {m["id"]: m["name"] for m in members}
    shows = []
    for episode in episodes:
        shows.append({
            "id": episode["id"], "language": episode["language"], "created_at": episode["created_at"],
            "title": (episode.get("script") or {}).get("title") or "",
            "speakers": show_speakers(store, episode, member_names),
        })
    return {"shows": shows}


@router.get("/episodes/{episode_id}")
def get_episode(episode_id: str, request: Request, member: dict = Depends(current_member)) -> dict:
    store = get_store(request)
    episode = store.get_episode(episode_id) if valid_uuid(episode_id) else None
    if episode is None or episode["family_id"] != member["family_id"]:
        raise HTTPException(404, "We couldn't find that show.")
    return episode_response(store, fail_if_abandoned(store, episode))


# --- the app ---

def real_or_fake_sarvam():
    """Real Sarvam, unless FAKE_SARVAM is set for local work. Never fake on Render."""
    if config.FAKE_SARVAM:
        if config.ON_RENDER:
            raise RuntimeError("FAKE_SARVAM is set on Render. The live API must use real Sarvam; remove FAKE_SARVAM.")
        from app.fake_sarvam import FakeSarvam

        log.warning("FAKE_SARVAM is on: no real Sarvam calls. Transcripts and scripts are canned; voices are beeps.")

        def fake(on_cost):
            client = FakeSarvam()
            client.on_cost = on_cost
            return client

        return fake
    from app.sarvam import SarvamClient
    return lambda on_cost: SarvamClient(on_cost=on_cost)


def create_app(store=None, sarvam_factory=None, account_tokens=None) -> FastAPI:
    """Tests pass a FakeStore, a FakeSarvam factory and a test key for sign-in tokens.
    The real server builds Supabase and Sarvam at startup."""

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        logging.basicConfig(level=logging.INFO)
        # httpx logs every request's full address: token hashes, family and note IDs. Warnings only.
        logging.getLogger("httpx").setLevel(logging.WARNING)
        logging.getLogger("family_radio").setLevel(logging.INFO)  # our cost, progress and error lines
        if app.state.store is None:
            from app.store import SupabaseStore
            app.state.store = SupabaseStore()
        if app.state.sarvam_factory is None:
            app.state.sarvam_factory = real_or_fake_sarvam()
        # Shows that were being made when a server stopped will never finish. Mark them failed:
        # Only shows with no progress for 10 minutes: another server (or this one, a moment ago)
        # may be making a show right now, and starting a server must never fail it.
        stuck = app.state.store.fail_unfinished_episodes(RESTART_MESSAGE, no_progress_since())
        if stuck:
            log.info("Marked %d abandoned episode(s) as failed (no progress for %d minutes)", stuck, STALE_MINUTES)
        yield

    app = FastAPI(title="Family Radio API", lifespan=lifespan)
    app.state.store = store
    app.state.sarvam_factory = sarvam_factory
    # Fetches the project's public key only when the first sign-in token arrives, then caches it.
    app.state.account_tokens = account_tokens or AccountTokens(config.SUPABASE_URL or "https://not-configured.invalid")
    app.state.join_limiter = RateLimiter(config.JOIN_ATTEMPTS_PER_WINDOW, config.JOIN_WINDOW_SECONDS)
    app.state.signups = SignupMemory()
    app.state.family_limiter = RateLimiter(config.FAMILIES_PER_IP_PER_HOUR, 60 * 60)
    app.add_middleware(
        CORSMiddleware, allow_origins=config.WEB_ORIGINS,
        allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type", "X-Family-Id", "X-Account-Token"],
    )
    app.include_router(router)
    return app


app = create_app()
