"""The only file that talks to Supabase: the database tables and the private audio bucket.

Tests use FakeStore (app/fake_store.py) instead, which has the same methods and keeps
everything in memory. Rows are plain dicts, exactly as Supabase returns them.

This file does not check who is asking. The API (main.py) checks family ownership on
every request before it calls these methods.
"""

from postgrest.exceptions import APIError
from supabase import Client, create_client

from app import config

UNIQUE_VIOLATION = "23505"  # Postgres error code when a unique constraint stops an insert


class SupabaseStore:
    def __init__(self, url: str | None = None, key: str | None = None):
        url, key = url or config.SUPABASE_URL, key or config.SUPABASE_SECRET_KEY
        if not url or not key:
            raise RuntimeError("SUPABASE_URL and SUPABASE_SECRET_KEY must be set in api/.env.")
        self.db: Client = create_client(url, key)
        self.bucket = self.db.storage.from_(config.AUDIO_BUCKET)

    # --- families and members ---

    def create_family(self, name: str, invite_code: str) -> dict:
        return self.db.table("families").insert({"name": name, "invite_code": invite_code}).execute().data[0]

    def get_family(self, family_id: str) -> dict | None:
        rows = self.db.table("families").select("*").eq("id", family_id).execute().data
        return rows[0] if rows else None

    def get_family_by_invite(self, invite_code: str) -> dict | None:
        rows = self.db.table("families").select("*").eq("invite_code", invite_code).execute().data
        return rows[0] if rows else None

    def create_member(self, family_id: str, name: str, language: str, phone: str | None, token_hash: str) -> dict:
        row = {"family_id": family_id, "name": name, "language": language, "phone": phone, "token_hash": token_hash}
        return self.db.table("members").insert(row).execute().data[0]

    def get_member_by_token_hash(self, token_hash: str) -> dict | None:
        rows = self.db.table("members").select("*").eq("token_hash", token_hash).execute().data
        return rows[0] if rows else None

    def get_member_by_account(self, family_id: str, account_id: str) -> dict | None:
        rows = (self.db.table("members").select("*").eq("family_id", family_id).eq("auth_user_id", account_id)
                .execute().data)
        return rows[0] if rows else None

    def list_members_by_account(self, account_id: str) -> list[dict]:
        return (self.db.table("members").select("*").eq("auth_user_id", account_id).order("created_at").order("id")
                .execute().data)

    def link_member(self, member_id: str, account_id: str) -> dict | None:
        """Only while the member is still unlinked. None if someone else won, or the account already
        has a place in that family (the unique index refuses it)."""
        try:
            rows = (self.db.table("members").update({"auth_user_id": account_id}).eq("id", member_id)
                    .is_("auth_user_id", "null").execute().data)
        except Exception:  # unique index members_family_account
            return None
        return rows[0] if rows else None

    def delete_account(self, account_id: str) -> None:
        """The Supabase Auth user (email and name from Google). Needs the secret key, so server only."""
        self.db.auth.admin.delete_user(account_id)

    def list_members(self, family_id: str) -> list[dict]:
        """Oldest first. The first member is the one who started the family (see family_creator_id)."""
        return (
            self.db.table("members").select("*").eq("family_id", family_id).order("created_at").order("id")
            .execute().data
        )

    def update_member(self, member_id: str, fields: dict) -> dict:
        return self.db.table("members").update(fields).eq("id", member_id).execute().data[0]

    def update_family(self, family_id: str, fields: dict) -> dict:
        return self.db.table("families").update(fields).eq("id", family_id).execute().data[0]

    def delete_member(self, member_id: str) -> None:
        self.db.table("members").delete().eq("id", member_id).execute()

    def delete_family(self, family_id: str) -> None:
        """Also deletes its members, notes and shows (on delete cascade). Not its audio files."""
        self.db.table("families").delete().eq("id", family_id).execute()

    # --- notes ---

    def create_note(self, row: dict) -> dict:
        return self.db.table("notes").insert(row).execute().data[0]

    def get_note(self, note_id: str) -> dict | None:
        rows = self.db.table("notes").select("*").eq("id", note_id).execute().data
        return rows[0] if rows else None

    def list_notes_since(self, family_id: str, since: str) -> list[dict]:
        return (
            self.db.table("notes").select("*").eq("family_id", family_id).gte("created_at", since)
            .order("created_at").execute().data
        )

    def list_notes_by_member(self, member_id: str) -> list[dict]:
        """Every note this member ever left, not only today's."""
        return self.db.table("notes").select("*").eq("member_id", member_id).execute().data

    def delete_note(self, note_id: str) -> None:
        self.db.table("notes").delete().eq("id", note_id).execute()

    # --- episodes ---

    def create_episode(self, row: dict) -> dict | None:
        """Returns None if an episode with the same family, language and notes already exists."""
        try:
            return self.db.table("episodes").insert(row).execute().data[0]
        except APIError as e:
            if e.code == UNIQUE_VIOLATION:
                return None
            raise

    def get_episode(self, episode_id: str) -> dict | None:
        rows = self.db.table("episodes").select("*").eq("id", episode_id).execute().data
        return rows[0] if rows else None

    def find_episode(self, family_id: str, language: str, notes_hash: str) -> dict | None:
        rows = (
            self.db.table("episodes").select("*").eq("family_id", family_id).eq("language", language)
            .eq("notes_hash", notes_hash).execute().data
        )
        return rows[0] if rows else None

    def update_episode(self, episode_id: str, fields: dict) -> None:
        self.db.table("episodes").update(fields).eq("id", episode_id).execute()

    def delete_episode(self, episode_id: str) -> None:
        self.db.table("episodes").delete().eq("id", episode_id).execute()

    def list_episodes_with_note(self, note_id: str) -> list[dict]:
        return self.db.table("episodes").select("*").contains("note_ids", [note_id]).execute().data

    def list_ready_episodes(self, family_id: str, limit: int) -> list[dict]:
        """This family's finished shows, newest first."""
        return (
            self.db.table("episodes").select("id, language, script, note_ids, created_at")
            .eq("family_id", family_id).eq("status", "ready").order("created_at", desc=True).limit(limit)
            .execute().data
        )

    def count_episodes_since(self, family_id: str, since: str) -> int:
        rows = self.db.table("episodes").select("id").eq("family_id", family_id).gte("created_at", since).execute().data
        return len(rows)

    def fail_unfinished_episodes(self, error: str, no_progress_since: str) -> int:
        """Fails shows that are unfinished and have not moved since no_progress_since (a UTC time)."""
        rows = (
            self.db.table("episodes").update({"status": "failed", "error": error, "failed_step": "restart"})
            .in_("status", ["queued", "writing", "recording"]).lt("updated_at", no_progress_since)
            .execute().data
        )
        return len(rows)

    # --- cost log ---

    def add_cost(self, family_id: str | None, kind: str, rupees: float) -> None:
        self.db.table("sarvam_costs").insert({"family_id": family_id, "kind": kind, "rupees": rupees}).execute()

    def total_cost_since(self, since: str) -> float:
        rows = self.db.table("sarvam_costs").select("rupees").gte("created_at", since).execute().data
        return sum(float(row["rupees"]) for row in rows)

    # --- audio files ---

    def upload_audio(self, path: str, data: bytes, content_type: str) -> None:
        self.bucket.upload(path, data, {"content-type": content_type})

    def download_audio(self, path: str) -> bytes:
        return self.bucket.download(path)

    def remove_audio(self, paths: list[str]) -> None:
        if paths:
            self.bucket.remove(paths)

    def list_family_audio(self, family_id: str) -> list[str]:
        """Every audio file in a family's folder: {family}/notes/... and {family}/episodes/..."""
        paths = []
        for folder in ("notes", "episodes"):
            for item in self.bucket.list(f"{family_id}/{folder}", {"limit": 1000}):
                if item.get("name") and item["name"] != ".emptyFolderPlaceholder":
                    paths.append(f"{family_id}/{folder}/{item['name']}")
        return paths

    def signed_audio_url(self, path: str, seconds: int) -> str:
        return self.bucket.create_signed_url(path, seconds)["signedURL"]
