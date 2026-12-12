"""
Stateless bearer tokens for cross-origin auth.

Why this exists: the frontend (vercel.app) and backend (onrender.com) are
different origins, which made the session cookie SessionMiddleware used to
set for our own auth a third-party cookie from the frontend's point of
view. Browsers increasingly block third-party cookies (Chrome does this by
default in Incognito, and is rolling it out more broadly) - when that
happens, login/signup succeed server-side but the browser silently refuses
to store or resend the cookie, so the user bounces straight back to the
login page even though their account and password were entirely correct.
Confirmed directly: signup/login/logout all worked perfectly in a normal
browser window, and only failed in Incognito.

Bearer tokens sidestep this entirely: the token is returned in the JSON
response body (or, for the Google OAuth redirect, as a URL query param -
see /auth/google/callback in main.py), never as a cookie. The frontend
stores it itself (localStorage) and attaches it as an
`Authorization: Bearer <token>` header on every request. No browser cookie
policy applies to that at all.

Note: SessionMiddleware is NOT being removed from the app - Authlib's
Google OAuth flow uses request.session internally to store CSRF state
between the initial redirect to Google and the callback, and that round
trip happens entirely via full-page navigations on the backend's OWN
domain, so it's a first-party cookie in that context and was never the
problem. Only OUR OWN auth state (user_id, remember, etc.) has moved to
tokens - Authlib keeps using the session exactly as before.

Uses itsdangerous (already a project dependency) rather than a new database
table - the token is just the user's id (plus whether this was a
"remembered" login), signed and timestamped. Verifying a token needs no
database lookup at all, just a signature + age check. The tradeoff: there's
no way to force-expire one specific already-issued token early (a true
server-side "log out everywhere" isn't possible this way) - logging out
just means the frontend deletes its own stored copy. That's an accepted
limitation given the project's timeline; the old cookie-based session had
the same property in practice anyway, since SessionMiddleware's signed
cookie couldn't be revoked server-side either.
"""
from itsdangerous import BadSignature, URLSafeTimedSerializer

TOKEN_SALT = "skillmesh-auth-token"


def make_serializer(secret_key: str) -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(secret_key, salt=TOKEN_SALT)


def issue_token(serializer: URLSafeTimedSerializer, user_id: int, remember: bool) -> str:
    return serializer.dumps({"user_id": user_id, "remember": remember})


def decode_token(serializer: URLSafeTimedSerializer, token: str):
    """
    Returns (user_id, remember, issued_at) if the token's signature is
    valid, or None if it's missing, malformed, or tampered with. Does NOT
    enforce any age limit itself - main.py's get_current_user() applies the
    two different age limits (the 24h short-session one and the 30-day
    absolute one) depending on the embedded "remember" flag, mirroring
    exactly what the old session-cookie version did.
    """
    try:
        payload, issued_at = serializer.loads(token, return_timestamp=True)
    except BadSignature:
        return None
    if not isinstance(payload, dict) or "user_id" not in payload:
        return None
    # itsdangerous returns a timezone-AWARE UTC datetime here, but the rest
    # of this codebase uses naive datetime.utcnow() everywhere (matching
    # the database columns, which are naive). Strip the tzinfo so age
    # comparisons against datetime.utcnow() don't raise
    # "can't subtract offset-naive and offset-aware datetimes" - confirmed
    # this exact error happens without this line, via a direct test.
    issued_at = issued_at.replace(tzinfo=None)
    return payload["user_id"], bool(payload.get("remember")), issued_at