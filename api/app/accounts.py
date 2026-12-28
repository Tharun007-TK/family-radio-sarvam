"""Optional Google accounts (Prompt 7B), through Supabase Auth.

The browser signs in with Google through Supabase and sends us the Supabase access token. We check
that token here ourselves, every time:
- it is signed by our Supabase project's key (the public half is fetched from the project's JWKS
  address and cached; the private half never leaves Supabase),
- it was made for a signed-in person of this project (issuer and audience), and has not expired.
The account id we use is the token's `sub`, never an id sent by the browser.
"""

import logging
import uuid

import jwt

log = logging.getLogger("family_radio.accounts")

SIGNED_OUT_MESSAGE = "Your sign-in has ended. Please sign in again."


class AccountError(Exception):
    """The sign-in token is missing, broken, expired, or not from our project."""


class AccountTokens:
    """Checks Supabase access tokens. Tests pass their own `key_for` (a fake key pair)."""

    ALGORITHMS = ["ES256", "RS256"]  # asymmetric only: a shared secret could be used to forge tokens

    def __init__(self, supabase_url: str, key_for=None):
        self.issuer = f"{supabase_url.rstrip('/')}/auth/v1"
        if key_for is None:
            jwks = jwt.PyJWKClient(f"{self.issuer}/.well-known/jwks.json", cache_keys=True, lifespan=600)
            key_for = lambda token: jwks.get_signing_key_from_jwt(token).key  # noqa: E731
        self.key_for = key_for

    def account_id(self, token: str) -> str:
        try:
            claims = jwt.decode(
                token, self.key_for(token), algorithms=self.ALGORITHMS, audience="authenticated",
                issuer=self.issuer, options={"require": ["exp", "sub", "iss", "aud"]}, leeway=30,
            )
        except jwt.ExpiredSignatureError as e:
            raise AccountError("expired") from e
        except (jwt.PyJWTError, ValueError) as e:  # bad signature, wrong project, broken token, unknown key
            log.info("A sign-in token was refused: %s", type(e).__name__)  # never the token itself
            raise AccountError("invalid") from e
        if claims.get("role") != "authenticated" or claims.get("is_anonymous"):
            raise AccountError("not a signed-in person")
        try:
            return str(uuid.UUID(claims["sub"]))
        except (ValueError, TypeError) as e:
            raise AccountError("bad account id") from e


def looks_like_account_token(token: str) -> bool:
    """Supabase tokens are JWTs (three parts joined by dots). Our guest tokens never contain a dot."""
    return token.count(".") == 2
