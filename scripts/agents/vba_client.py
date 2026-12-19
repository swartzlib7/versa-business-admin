"""Versa - Business Admin from a Python script: sign in, call the API, read a Credential's secret.

    import sys
    sys.path.insert(0, "<the install's folder>/scripts/agents")
    import vba_client

    vba = vba_client.connect()                    # VBA_URL, VBA_EMAIL, VBA_PASSWORD from the environment
    agents = vba.call("GET", "/api/users?type=agent")
    mailbox = vba.secret("Example mailbox")       # by exact name or by id; you must be on its Users list
    password = mailbox.values["password"]         # use it in memory; never print it, never store it

Standard library only, Python 3.8 or newer. Nothing is written to disk and no file is searched for.
The contract is docs/agents/sign-in.md (sign-in) and docs/agents/README.md (every call).
A failure is one VbaError with .status, .code and .message.
"""

import hashlib
import http.client
import json
import os
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
import warnings

__all__ = ["connect", "VbaError", "Secret"]

NAMES = ("VBA_URL", "VBA_EMAIL", "VBA_PASSWORD")
CREDENTIAL_TYPE = "vendor_credential"


class VbaError(Exception):
    """What went wrong, in one sentence. status is the HTTP status, or 0 when no answer made the error."""

    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message

    def __str__(self):
        return f"{self.message} ({self.status} {self.code})" if self.status else f"{self.message} ({self.code})"


class Secret:
    """A Credential's secret, for use in memory. Its printed form hides the value.

    configuration is the stored text. values is that text read as JSON, or None when it is not JSON.
    """

    __slots__ = ("id", "name", "auth_type", "configuration", "values")

    def __init__(self, data):
        self.id = str(data.get("id") or "")
        self.name = str(data.get("name") or "")
        self.auth_type = str(data.get("auth_type") or "")
        self.configuration = data.get("configuration") or ""
        self.values = data.get("values")

    def __repr__(self):
        return f'<Secret of the Credential "{self.name}": value hidden>'

    def __reduce__(self):
        raise TypeError("A Credential's secret is not stored or copied. Read it again when the script runs.")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """A redirect is an error: the session and the password go to the address in VBA_URL only."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _error_of(parsed):
    error = parsed.get("error") if isinstance(parsed, dict) else None
    if not isinstance(error, dict):
        return "", ""
    return str(error.get("code") or ""), str(error.get("message") or "")


def _json_of(headers, raw):
    if "json" not in (headers.get("Content-Type") or "").lower():
        return None
    try:
        parsed = json.loads(raw.decode("utf-8"))
    except ValueError:
        return None
    return parsed if isinstance(parsed, dict) else None


def _own_version():
    """The version of the Business Admin copy this file is in, or "" when it was copied out of one."""
    here = os.path.dirname(os.path.abspath(__file__))
    try:
        with open(os.path.join(here, os.pardir, os.pardir, "package.json"), encoding="utf-8") as package:
            return str(json.load(package).get("version") or "")
    except (OSError, ValueError, AttributeError):
        return ""


class Client:
    """A signed-in session. Made by connect(); holds the session in memory only."""

    def __init__(self, base, email, password, timeout):
        self.base = base
        self.email = email
        self.timeout = timeout
        self.user = {}
        self.version = ""
        self._password = password
        self._cookie = ""
        self._opener = urllib.request.build_opener(_NoRedirect)

    def __repr__(self):
        return f"<Business Admin at {self.base}, signed in as {self.email}>"

    def __reduce__(self):
        raise TypeError("A Business Admin session is not stored or copied. Call connect() when the script runs.")

    # One request. Returns (status, headers, body) for every HTTP answer, refusals included.
    def _send(self, method, path, body=None):
        if not isinstance(path, str) or not path.startswith("/"):
            raise VbaError(0, "BAD_PATH", 'A path starts with "/", for example /api/records?type=task.')
        data = None if body is None else json.dumps(body).encode("utf-8")
        request = urllib.request.Request(self.base + path, data=data, method=str(method).upper())
        request.add_header("Accept", "application/json")
        if data is not None:
            request.add_header("Content-Type", "application/json")
        if self._cookie:
            request.add_header("Cookie", self._cookie)
        try:
            try:
                with self._opener.open(request, timeout=self.timeout) as answer:
                    status, headers, raw = answer.status, answer.headers, answer.read()
            except urllib.error.HTTPError as refused:
                with refused:
                    status, headers, raw = refused.code, refused.headers, refused.read()
        except (urllib.error.URLError, http.client.HTTPException, OSError) as failed:
            reason = getattr(failed, "reason", failed)
            if isinstance(reason, (socket.timeout, TimeoutError)):
                said = f"did not answer in {self.timeout} seconds"
            else:
                said = f"did not answer ({reason})"
            raise VbaError(0, "NO_ANSWER", f"Business Admin at {self.base} {said}. Check that it is running and that VBA_URL is its address.") from None
        if 300 <= status < 400:
            to = urllib.parse.urlsplit(headers.get("Location") or "")
            where = f"{to.scheme}://{to.netloc}" if to.scheme and to.netloc else "another address"
            raise VbaError(status, "REDIRECT", f"{self.base} sends this call on to {where}. Set VBA_URL to the address the install answers at.")
        return status, headers, raw

    def _solve(self, challenge):
        nonce, difficulty = str(challenge["nonce"]), challenge["difficulty"]
        if isinstance(difficulty, bool) or not isinstance(difficulty, int) or not 0 <= difficulty <= 64:
            raise VbaError(0, "NOT_BUSINESS_ADMIN", f"{self.base} did not answer as Business Admin's sign-in. Check VBA_URL.")
        target, solution, started = "0" * difficulty, 0, time.monotonic()
        while not hashlib.sha256(f"{nonce}:{solution}".encode("utf-8")).hexdigest().startswith(target):
            solution += 1
            if solution % 50000 == 0 and time.monotonic() - started > self.timeout:
                raise VbaError(0, "PROOF_TOO_LONG", f"The sign-in's proof of work (size {difficulty}) was not found in {self.timeout} seconds.")
        return solution

    def _sign_in(self):
        self._cookie = ""
        status, headers, parsed = 0, None, None
        for attempt in (1, 2):  # a challenge that was refused is asked for once more, with the same password
            status, headers, raw = self._send("GET", "/api/auth/challenge")
            challenge = (_json_of(headers, raw) or {}).get("data")
            if status != 200 or not isinstance(challenge, dict) or any(key not in challenge for key in ("nonce", "issued", "difficulty", "sig")):
                raise VbaError(status, "NOT_BUSINESS_ADMIN", f"{self.base} did not answer as Business Admin's sign-in. Check VBA_URL: the install's address, without a path.")
            answer = {key: challenge[key] for key in ("nonce", "issued", "difficulty", "sig")}
            answer["solution"] = self._solve(challenge)
            status, headers, raw = self._send("POST", "/api/auth/login", {"email": self.email, "password": self._password, "challenge": answer})
            parsed = _json_of(headers, raw)
            if not (status == 400 and _error_of(parsed)[0] == "CHALLENGE_FAILED" and attempt == 1):
                break
        code, message = _error_of(parsed)
        if status == 401:
            raise VbaError(401, code or "UNAUTHORIZED", "Business Admin refused the sign-in: wrong email or password. Do not try other passwords.")
        user = (parsed or {}).get("data")
        if status != 200 or not isinstance(user, dict):
            raise VbaError(status, code or "SIGN_IN_FAILED", message or f"Business Admin answered the sign-in with HTTP {status}.")
        if user.get("must_change_password"):
            raise VbaError(403, "PASSWORD_CHANGE_REQUIRED", "This account still has its install password. Change it on the login page, then run the script again.")
        cookies = [cookie.split(";", 1)[0].strip() for cookie in headers.get_all("Set-Cookie") or []]
        if not cookies:
            raise VbaError(status, "NO_SESSION", "Business Admin answered the sign-in without a session.")
        self._cookie = "; ".join(cookies)
        self.user = {key: user.get(key) for key in ("id", "name", "email", "role", "type")}

    def call(self, method, path, body=None, full=False):
        """Send one call and return the answer's data. full=True returns the whole answer (data, count, meta).

        body is sent as JSON. An answer that is not JSON (a printed PDF) is returned as bytes.
        A refusal raises VbaError with Business Admin's own code and message.
        """
        status, headers, raw = self._send(method, path, body)
        if status == 401:  # the session has ended: sign in once more, then the call once more
            self._sign_in()
            status, headers, raw = self._send(method, path, body)
        parsed = _json_of(headers, raw)
        if status >= 400:
            code, message = _error_of(parsed)
            raise VbaError(status, code or "HTTP_ERROR", message or f"Business Admin answered {str(method).upper()} {path.split('?', 1)[0]} with HTTP {status}.")
        if parsed is None:
            return raw
        return parsed if full else parsed.get("data")

    def secret(self, credential):
        """The secret of one Credential, by its id or its exact name. You must be on its Users list.

        Returns a Secret: .configuration (the stored text), .values (that text as JSON), .auth_type, .id, .name.
        Not on the list: VbaError 403 NOT_ON_USERS_LIST. Ask the Primary User to add you; do not look for another way in.
        """
        wanted = str(credential).strip()
        listed = self.call("GET", f"/api/records?type={CREDENTIAL_TYPE}") or []
        found = [row for row in listed if row.get("id") == wanted] or [row for row in listed if row.get("name") == wanted]
        if not found:
            raise VbaError(0, "CREDENTIAL_NOT_FOUND", f'Business Admin has no Credential with the id or the exact name "{wanted}".')
        if len(found) > 1:
            ids = ", ".join(str(row.get("id")) for row in found)
            raise VbaError(0, "CREDENTIAL_NAME_NOT_UNIQUE", f'{len(found)} Credentials are named "{wanted}": {ids}. Ask for the one you mean by its id.')
        data = self.call("GET", f"/api/credentials/{urllib.parse.quote(str(found[0].get('id')), safe='')}/secret")
        return Secret(data if isinstance(data, dict) else {})


def connect(timeout=30, environ=None):
    """Sign in as yourself and return the session.

    Reads VBA_URL (the install's address), VBA_EMAIL and VBA_PASSWORD (your own Business Admin account)
    from the environment. timeout is the seconds one call, and the sign-in's proof of work, may take.
    """
    environ = os.environ if environ is None else environ
    url = (environ.get("VBA_URL") or "").strip()
    email = (environ.get("VBA_EMAIL") or "").strip()
    password = environ.get("VBA_PASSWORD") or ""
    missing = [name for name, value in zip(NAMES, (url, email, password)) if not value]
    if missing:
        raise VbaError(0, "NOT_SET", f"{' and '.join(missing)} {'is' if len(missing) == 1 else 'are'} not set. A script takes the install's address and your own Business Admin email and password from the environment (docs/agents/sign-in.md).")
    try:
        parts = urllib.parse.urlsplit(url)
        good = parts.scheme in ("http", "https") and bool(parts.hostname) and "@" not in parts.netloc
        good = good and not parts.path.strip("/") and not parts.query and not parts.fragment and parts.port != 0
    except ValueError:
        good = False
    if not good:  # the value is not repeated: a mistyped one may hold a password
        raise VbaError(0, "BAD_URL", "VBA_URL is the install's address, for example https://admin.example.com. It starts with http:// or https:// and has no user name, password or path.")
    client = Client(f"{parts.scheme}://{parts.netloc}", email, password, timeout)
    client._sign_in()
    try:
        client.version = str(client.call("GET", "/api", full=True).get("version") or "")
    except (VbaError, AttributeError):
        client.version = ""
    own = _own_version()
    if own and client.version and own != client.version:
        warnings.warn(f"This helper is from Business Admin {own} and the install is {client.version}. Use the helper in the install's own folder.", stacklevel=2)
    return client
