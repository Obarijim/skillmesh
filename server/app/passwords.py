"""
Password hashing for the email/password login path. Deliberately uses only
the Python standard library (hashlib's PBKDF2-HMAC-SHA256) rather than
adding passlib/bcrypt as a new dependency - one less thing that can fail to
install on Render this close to the deadline, and PBKDF2-HMAC-SHA256 with a
high iteration count is itself a legitimate, still-recommended algorithm
(it's Django's own default), not a corner cut for speed.
"""
import hashlib
import hmac
import os

ALGORITHM = "pbkdf2_sha256"
ITERATIONS = 390_000
SALT_BYTES = 16


def hash_password(password: str) -> str:
    salt = os.urandom(SALT_BYTES)
    derived = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, ITERATIONS
    )
    return f"{ALGORITHM}${ITERATIONS}${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Never raises on a malformed stored_hash - just returns False, so a
    corrupt/unexpected value can't become a 500 error on login."""
    if not stored_hash:
        return False
    try:
        algorithm, iterations_str, salt_hex, hash_hex = stored_hash.split("$")
        if algorithm != ALGORITHM:
            return False
        iterations = int(iterations_str)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
    except (ValueError, AttributeError):
        return False

    actual = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, iterations
    )
    return hmac.compare_digest(actual, expected)