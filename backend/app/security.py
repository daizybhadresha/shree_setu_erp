"""Password hashing and signed access-token creation and validation."""

from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt
from pwdlib import PasswordHash

from app.config import get_settings

# Use pwdlib's recommended password-hashing algorithm (Argon2).
password_hash = PasswordHash.recommended()
# Verify unknown-user logins against a real hash to reduce timing differences.
_DUMMY_PASSWORD_HASH = password_hash.hash("not-a-real-user-password")


def hash_password(password: str) -> str:
    """Return a secure hash; never store the original password."""
    return password_hash.hash(password)


def verify_password(password: str, stored_hash: str) -> bool:
    """Check a submitted password against the stored hash."""
    return password_hash.verify(password, stored_hash)


def verify_unknown_user_password(password: str) -> None:
    """Spend similar hashing time when a login email does not exist."""
    password_hash.verify(password, _DUMMY_PASSWORD_HASH)


def create_access_token(user_id: UUID) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),  # Subject: the authenticated user's ID.
        "iat": now,  # Issued-at time.
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),  # Token expiry.
        "iss": "shree-setu-erp",  # Issuer identifies this application.
        "aud": "shree-setu-erp-api",  # Audience restricts which service accepts it.
    }
    # Sign the claims so clients cannot alter the user ID or expiry.
    return jwt.encode(payload, settings.jwt_secret.get_secret_value(), algorithm="HS256")


def decode_access_token(token: str) -> UUID:
    settings = get_settings()
    # Verify signature, expiry, issuer, and audience before trusting the subject.
    payload = jwt.decode(
        token,
        settings.jwt_secret.get_secret_value(),
        algorithms=["HS256"],
        audience="shree-setu-erp-api",
        issuer="shree-setu-erp",
        options={"require": ["sub", "exp", "iat", "iss", "aud"]},
    )
    return UUID(payload["sub"])
