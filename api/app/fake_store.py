"""An in-memory store with the same methods as SupabaseStore. Used by tests: no network, no database."""

import threading
import uuid
from datetime import datetime, timedelta, timezone


_last = datetime.min.replace(tzinfo=timezone.utc)
_clock = threading.Lock()


def _now() -> str:
    """Always later than the last one. The Windows clock can give two rows made in a row the same time,
    and then "oldest first" (the family's creator) would fall to their random ids."""
    global _last
    with _clock:
        now = max(datetime.now(timezone.utc), _last + timedelta(microseconds=1))
        _last = now
    return now.isoformat()


class FakeStore:
    def __init__(self):
        self.families: dict[str, dict] = {}
        self.members: dict[str, dict] = {}
        self.notes: dict[str, dict] = {}
        self.episodes: dict[str, dict] = {}
        self.costs: list[dict] = []
        self.files: dict[str, bytes] = {}
        self.deleted_accounts: list[str] = []
        self._lock = threading.Lock()

    def _new(self, table: dict, row: dict) -> dict:
        row = {"id": str(uuid.uuid4()), "created_at": _now(), **row}
        table[row["id"]] = row
        return dict(row)

    # --- families and members ---

    def create_family(self, name, invite_code):
        if any(f["invite_code"] == invite_code for f in self.families.values()):
            raise ValueError("invite_code must be unique")
        return self._new(self.families, {"name": name, "invite_code": invite_code})

    def get_family(self, family_id):
        row = self.families.get(family_id)
        return dict(row) if row else None

    def get_family_by_invite(self, invite_code):
        return next((dict(f) for f in self.families.values() if f["invite_code"] == invite_code), None)

    def create_member(self, family_id, name, language, phone, token_hash):
        row = {"family_id": family_id, "name": name, "language": language, "phone": phone, "token_hash": token_hash}
        return self._new(self.members, row)

    def get_member_by_token_hash(self, token_hash):
        return next((dict(m) for m in self.members.values() if m["token_hash"] == token_hash), None)

    def get_member_by_account(self, family_id, account_id):
        return next((dict(m) for m in self.members.values()
                     if m["family_id"] == family_id and m.get("auth_user_id") == account_id), None)

    def list_members_by_account(self, account_id):
        rows = [dict(m) for m in self.members.values() if m.get("auth_user_id") == account_id]
        return sorted(rows, key=lambda m: (m["created_at"], m["id"]))

    def link_member(self, member_id, account_id):
        with self._lock:
            member = self.members.get(member_id)
            if not member or member.get("auth_user_id"):
                return None
            if self.get_member_by_account(member["family_id"], account_id):  # like the unique index
                return None
            member["auth_user_id"] = account_id
            return dict(member)

    def delete_account(self, account_id):
        # Like the database: deleting the account clears its links (on delete set null).
        self.deleted_accounts.append(account_id)
        for m in self.members.values():
            if m.get("auth_user_id") == account_id:
                m["auth_user_id"] = None

    def list_members(self, family_id):
        rows = [dict(m) for m in self.members.values() if m["family_id"] == family_id]
        return sorted(rows, key=lambda m: (m["created_at"], m["id"]))

    def update_member(self, member_id, fields):
        self.members[member_id].update(fields)
        return dict(self.members[member_id])

    def update_family(self, family_id, fields):
        self.families[family_id].update(fields)
        return dict(self.families[family_id])

    def delete_member(self, member_id):
        self.members.pop(member_id, None)

    def delete_family(self, family_id):
        # Like the database: deleting a family also deletes its members, notes and shows (not audio files).
        self.families.pop(family_id, None)
        for table in (self.members, self.notes, self.episodes):
            for key in [k for k, row in table.items() if row["family_id"] == family_id]:
                del table[key]

    # --- notes ---

    def create_note(self, row):
        return self._new(self.notes, dict(row))

    def get_note(self, note_id):
        row = self.notes.get(note_id)
        return dict(row) if row else None

    def list_notes_since(self, family_id, since):
        rows = [dict(n) for n in self.notes.values() if n["family_id"] == family_id and n["created_at"] >= since]
        return sorted(rows, key=lambda n: n["created_at"])

    def list_notes_by_member(self, member_id):
        return [dict(n) for n in self.notes.values() if n["member_id"] == member_id]

    def delete_note(self, note_id):
        self.notes.pop(note_id, None)

    # --- episodes ---

    def create_episode(self, row):
        with self._lock:  # the unique rule, like Postgres: one show per family, language and notes
            if self.find_episode(row["family_id"], row["language"], row["notes_hash"]):
                return None
            return self._new(self.episodes, {"status": "queued", "script": None, "audio_path": None,
                                             "nudge_member_id": None, "error": None, "failed_step": None,
                                             "updated_at": _now(), **row})

    def get_episode(self, episode_id):
        row = self.episodes.get(episode_id)
        return dict(row) if row else None

    def find_episode(self, family_id, language, notes_hash):
        return next(
            (dict(e) for e in self.episodes.values()
             if (e["family_id"], e["language"], e["notes_hash"]) == (family_id, language, notes_hash)),
            None,
        )

    def update_episode(self, episode_id, fields):
        if episode_id in self.episodes:  # like the database trigger: every update is progress
            self.episodes[episode_id].update(fields, updated_at=_now())

    def delete_episode(self, episode_id):
        self.episodes.pop(episode_id, None)

    def list_episodes_with_note(self, note_id):
        return [dict(e) for e in self.episodes.values() if note_id in e["note_ids"]]

    def list_ready_episodes(self, family_id, limit):
        rows = [dict(e) for e in self.episodes.values() if e["family_id"] == family_id and e["status"] == "ready"]
        return sorted(rows, key=lambda e: e["created_at"], reverse=True)[:limit]

    def count_episodes_since(self, family_id, since):
        return sum(1 for e in self.episodes.values() if e["family_id"] == family_id and e["created_at"] >= since)

    def fail_unfinished_episodes(self, error, no_progress_since):
        count = 0
        for e in self.episodes.values():
            if e["status"] in ("queued", "writing", "recording") and e["updated_at"] < no_progress_since:
                e.update(status="failed", error=error, failed_step="restart", updated_at=_now())
                count += 1
        return count

    # --- cost log ---

    def add_cost(self, family_id, kind, rupees):
        self.costs.append({"family_id": family_id, "kind": kind, "rupees": rupees, "created_at": _now()})

    def total_cost_since(self, since):
        return sum(c["rupees"] for c in self.costs if c["created_at"] >= since)

    # --- audio files ---

    def upload_audio(self, path, data, content_type):
        self.files[path] = data

    def download_audio(self, path):
        if path not in self.files:
            raise FileNotFoundError(path)
        return self.files[path]

    def remove_audio(self, paths):
        for path in paths:
            self.files.pop(path, None)

    def list_family_audio(self, family_id):
        return [p for p in self.files if p.startswith(f"{family_id}/")]

    def signed_audio_url(self, path, seconds):
        return f"https://fake-storage.local/{path}?expires_in={seconds}"
