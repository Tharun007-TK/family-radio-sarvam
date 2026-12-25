"""Tokens, invite codes, the join rate limit, and what "today" means."""

import hashlib
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

# Invite codes avoid letters that look alike (O and 0, I and 1, L), so they are easy to read aloud.
INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
INVITE_LENGTH = 10  # 31^10 is about 8 * 10^14 possible codes
IST = timezone(timedelta(hours=5, minutes=30))


def new_token() -> str:
    """A random secret for one member's phone. Only its hash is stored."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_invite_code() -> str:
    return "".join(secrets.choice(INVITE_ALPHABET) for _ in range(INVITE_LENGTH))


def normalise_invite_code(code: str) -> str:
    """People may type it in lower case or with the dashes shown on screen (K7QM-2XRD-9T)."""
    return "".join(ch for ch in code.upper() if ch.isalnum())


def today_start_utc() -> str:
    """Midnight today in India, as a UTC timestamp string. Daily limits and "today's notes" start here."""
    now_ist = datetime.now(IST)
    midnight = now_ist.replace(hour=0, minute=0, second=0, microsecond=0)
    return midnight.astimezone(timezone.utc).isoformat()


class RateLimiter:
    """Allows `limit` attempts per `window` seconds per key (an IP address). Kept in memory,
    which is enough for one server; it resets when the server restarts."""

    def __init__(self, limit: int, window: float):
        self.limit, self.window = limit, window
        self.attempts: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        with self._lock:
            recent = self.attempts[key]
            while recent and now - recent[0] > self.window:
                recent.popleft()
            if len(recent) >= self.limit:
                return False
            recent.append(now)
            return True
