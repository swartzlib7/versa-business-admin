"""Checks of vba_client.py against a stand-in for Business Admin on this machine's loopback address.

    python3 -B scripts/agents/vba_client_test.py

No install, no database and no network are used. Every value is made up for the test.
The stand-in answers as docs/agents/sign-in.md and docs/agents/README.md say an install answers;
the regression (vba-test) runs the same helper against real installs.
"""

import hashlib
import hmac
import json
import os
import pickle
import secrets
import sys
import threading
import time
import unittest
import warnings
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vba_client  # noqa: E402

PASSWORD = "Example-Pass-2031!"
OTHER_PASSWORD = "Other-Pass-2031!"
INSTALL_PASSWORD = "install-only-2031"
MAILBOX_SECRET = "example-only"
TWIN_SECRET = "twin-only"


class StandIn:
    """What one made-up install holds, and what it was asked."""

    def __init__(self):
        self.key = secrets.token_bytes(16)
        self.difficulty = 1
        self.version = vba_client._own_version()
        self.accounts = {
            "jo@example.com": {"id": "u-jo", "name": "Jo", "role": "member", "type": "agent", "password": PASSWORD},
            "sam@example.com": {"id": "u-sam", "name": "Sam", "role": "member", "type": "agent", "password": OTHER_PASSWORD},
            "new@example.com": {"id": "u-new", "name": "New", "role": "admin", "type": "human", "password": INSTALL_PASSWORD, "must_change": True},
        }
        self.credentials = [
            {"id": "c-1", "name": "Example mailbox", "auth_type": "smtp", "users": ["u-jo"], "configuration": json.dumps({"password": MAILBOX_SECRET})},
            {"id": "c-2", "name": "Twin", "auth_type": "token", "users": ["u-jo"], "configuration": json.dumps({"token": TWIN_SECRET})},
            {"id": "c-3", "name": "Twin", "auth_type": "token", "users": ["u-jo"], "configuration": json.dumps({"token": TWIN_SECRET})},
            {"id": "c-4", "name": "Plain text", "auth_type": "other", "users": ["u-jo"], "configuration": "not json"},
        ]
        self.sessions = {}
        self.logins = 0
        self.refuse_challenges = 0  # this many sign-ins are answered CHALLENGE_FAILED
        self.requests = []  # (method, path, cookie header, body text)

    def challenge(self):
        nonce, issued = secrets.token_hex(8), int(time.time() * 1000)
        sig = hmac.new(self.key, f"{nonce}:{issued}:{self.difficulty}".encode(), hashlib.sha256).hexdigest()
        return {"nonce": nonce, "issued": issued, "difficulty": self.difficulty, "sig": sig}

    def challenge_holds(self, given):
        if not isinstance(given, dict):
            return False
        sig = hmac.new(self.key, f"{given.get('nonce')}:{given.get('issued')}:{given.get('difficulty')}".encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, str(given.get("sig"))) or given.get("difficulty") != self.difficulty:
            return False
        proof = hashlib.sha256(f"{given.get('nonce')}:{given.get('solution')}".encode()).hexdigest()
        return proof.startswith("0" * self.difficulty)


class Handler(BaseHTTPRequestHandler):
    install = None  # set per server

    def log_message(self, *_):
        pass

    def _answer(self, status, body, headers=None, kind="application/json"):
        raw = body if isinstance(body, bytes) else json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(raw)))
        for name, value in headers or []:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(raw)

    def _refuse(self, status, code, message):
        self._answer(status, {"error": {"code": code, "message": message}})

    def _user(self):
        for part in (self.headers.get("Cookie") or "").split(";"):
            name, _, value = part.strip().partition("=")
            if name == "vba_stand_in" and value in self.install.sessions:
                return self.install.sessions[value]
        return None

    def _handle(self, method):
        box = self.install
        length = int(self.headers.get("Content-Length") or 0)
        text = self.rfile.read(length).decode("utf-8") if length else ""
        box.requests.append((method, self.path, self.headers.get("Cookie") or "", text))
        path, _, query = self.path.partition("?")

        if path == "/api" and method == "GET":
            return self._answer(200, {"name": "Versa - Business Admin API", "version": box.version, "resources": []})
        if path == "/api/auth/challenge" and method == "GET":
            return self._answer(200, {"data": box.challenge()})
        if path == "/api/auth/login" and method == "POST":
            body = json.loads(text)
            if box.refuse_challenges > 0 or not box.challenge_holds(body.get("challenge")):
                box.refuse_challenges = max(0, box.refuse_challenges - 1)
                return self._refuse(400, "CHALLENGE_FAILED", "Login verification failed. Refresh the page and try again.")
            box.logins += 1
            account = box.accounts.get(body.get("email"))
            if not account or account["password"] != body.get("password"):
                return self._refuse(401, "UNAUTHORIZED", "Invalid email or password.")
            token = secrets.token_hex(16)
            box.sessions[token] = account
            data = {"id": account["id"], "name": account["name"], "email": body["email"], "role": account["role"], "type": account["type"], "must_change_password": bool(account.get("must_change"))}
            return self._answer(200, {"data": data}, [("Set-Cookie", f"vba_stand_in={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800")])
        if path == "/elsewhere":
            return self._answer(302, {}, [("Location", f"http://127.0.0.1:{box.elsewhere_port}/taken")])
        if path == "/slow":
            time.sleep(1.0)
            try:
                return self._answer(200, {"data": "late"})
            except OSError:  # the caller stopped waiting, as the check wants
                return None

        user = self._user()
        if not user or path == "/api/never":
            return self._refuse(401, "UNAUTHORIZED", "Authentication required.")
        if path == "/api/users" and method == "GET":
            rows = [{"id": a["id"], "name": a["name"], "type": a["type"]} for a in box.accounts.values() if a["type"] == "agent"]
            return self._answer(200, {"data": rows, "count": len(rows)})
        if path == "/api/records" and method == "GET" and query == "type=vendor_credential":
            rows = [{"id": c["id"], "name": c["name"], "status": "active", "data": {"auth_type": c["auth_type"], "configuration": "\u2022" * 6}} for c in box.credentials]
            return self._answer(200, {"data": rows, "count": len(rows), "meta": {"persistence": "stand-in"}})
        if path == "/api/records" and method == "POST":
            body = json.loads(text)
            if user["role"] != "admin" and body.get("name") != "allowed":
                return self._refuse(403, "FORBIDDEN", "Admin session required.")
            if body.get("data", {}).get("kind") == "nonsense":
                return self._refuse(400, "NOT_IN_PICK_LIST", 'Kind does not offer "nonsense". Choose one of: meeting, deadline.')
            return self._answer(201, {"data": {"id": "r-1", "name": body.get("name"), "data": body.get("data")}})
        if path.startswith("/api/credentials/") and path.endswith("/secret") and method == "GET":
            wanted = path.split("/")[3]
            found = [c for c in box.credentials if c["id"] == wanted]
            if not found:
                return self._refuse(404, "NOT_FOUND", "Credential not found.")
            if user["id"] not in found[0]["users"]:
                return self._refuse(403, "NOT_ON_USERS_LIST", f'{user["name"]} is not on the Users list of the Credential "{found[0]["name"]}". Ask the Primary User to add you.')
            try:
                values = json.loads(found[0]["configuration"])
            except ValueError:
                values = None
            return self._answer(200, {"data": {"id": wanted, "name": found[0]["name"], "auth_type": found[0]["auth_type"], "configuration": found[0]["configuration"], "values": values}})
        if path == "/api/printed" and method == "GET":
            return self._answer(200, b"%PDF-1.4 made up", kind="application/pdf")
        return self._refuse(404, "NOT_FOUND", "No such route.")

    def do_GET(self):
        self._handle("GET")

    def do_POST(self):
        self._handle("POST")


def serve(install):
    handler = type("OneInstall", (Handler,), {"install": install})
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True).start()
    return server


class HelperChecks(unittest.TestCase):
    def setUp(self):
        self.install = StandIn()
        self.elsewhere = StandIn()
        self.server = serve(self.install)
        self.other_server = serve(self.elsewhere)
        self.install.elsewhere_port = self.other_server.server_address[1]
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.said = []  # every message and printed form the checks saw

    def tearDown(self):
        for server in (self.server, self.other_server):
            server.shutdown()
            server.server_close()
        told = "\n".join(self.said)
        for hidden in (PASSWORD, OTHER_PASSWORD, INSTALL_PASSWORD, MAILBOX_SECRET, TWIN_SECRET, *self.install.sessions):
            self.assertNotIn(hidden, told, "a message or a printed object holds a password, a session or a secret")

    def env(self, email="jo@example.com", password=PASSWORD, url=None):
        return {"VBA_URL": self.url if url is None else url, "VBA_EMAIL": email, "VBA_PASSWORD": password}

    def connect(self, **settings):
        vba = vba_client.connect(timeout=settings.pop("timeout", 10), environ=self.env(**settings))
        self.said += [repr(vba), str(vba)]
        return vba

    def refused(self, code, do):
        with self.assertRaises(vba_client.VbaError) as caught:
            do()
        error = caught.exception
        self.said += [str(error), repr(error), error.message]
        self.assertEqual(error.code, code, str(error))
        return error

    def test_sign_in_at_the_real_size_and_how_long_it_takes(self):
        self.install.difficulty = 4  # what an install asks for
        started = time.monotonic()
        vba = self.connect()
        took = time.monotonic() - started
        self.assertEqual(vba.user, {"id": "u-jo", "name": "Jo", "email": "jo@example.com", "role": "member", "type": "agent"})
        self.assertEqual(vba.version, self.install.version)
        self.assertEqual(self.install.logins, 1)
        self.assertLess(took, 10, "the budget is one second on the weakest machine in use; ten here so a busy machine does not fail the check")
        print(f"\n  one sign-in with a proof of work of size 4: {took:.2f} s")

    def test_the_password_goes_only_into_the_sign_in_and_the_session_only_after_it(self):
        vba = self.connect()
        vba.call("GET", "/api/users?type=agent")
        for method, path, cookie, body in self.install.requests:
            if path == "/api/auth/login":
                self.assertEqual(cookie, "")
                self.assertIn(PASSWORD, body)
            else:
                self.assertNotIn(PASSWORD, body + path)
            if path == "/api/auth/challenge":
                self.assertEqual(cookie, "")

    def test_a_value_that_is_not_set_is_named_and_nothing_is_asked(self):
        error = self.refused("NOT_SET", lambda: vba_client.connect(environ={"VBA_URL": self.url, "VBA_EMAIL": "jo@example.com"}))
        self.assertIn("VBA_PASSWORD is not set", error.message)
        error = self.refused("NOT_SET", lambda: vba_client.connect(environ={}))
        self.assertIn("VBA_URL and VBA_EMAIL and VBA_PASSWORD are not set", error.message)
        self.assertEqual(self.install.requests, [])

    def test_an_address_that_is_not_an_install_address_is_refused_without_repeating_it(self):
        for url in ("file:///etc/hostname", "ftp://127.0.0.1", f"http://jo:{PASSWORD}@127.0.0.1:1", self.url + "/api", self.url + "/?x=1", "127.0.0.1:3201", "http://"):
            error = self.refused("BAD_URL", lambda: vba_client.connect(environ=self.env(url=url)))
            self.assertEqual(error.status, 0)
        self.assertEqual(self.install.requests, [])
        self.assertEqual(self.connect(url=self.url + "/").base, self.url)

    def test_a_wrong_password_is_one_named_error_and_is_tried_once(self):
        error = self.refused("UNAUTHORIZED", lambda: self.connect(password="Wrong-Pass-2031!"))
        self.assertEqual(error.status, 401)
        self.assertIn("wrong email or password", error.message)
        self.assertEqual(self.install.logins, 1)

    def test_an_account_with_its_install_password_is_told_to_change_it(self):
        error = self.refused("PASSWORD_CHANGE_REQUIRED", lambda: self.connect(email="new@example.com", password=INSTALL_PASSWORD))
        self.assertIn("Change it on the login page", error.message)

    def test_a_refused_challenge_is_asked_for_once_more(self):
        self.install.refuse_challenges = 1
        self.connect()
        self.assertEqual(self.install.logins, 1)
        self.install.refuse_challenges = 2
        self.refused("CHALLENGE_FAILED", self.connect)

    def test_something_that_is_not_business_admin(self):
        self.elsewhere.challenge = lambda: {"nonce": "only a nonce"}
        there = f"http://127.0.0.1:{self.other_server.server_address[1]}"
        self.refused("NOT_BUSINESS_ADMIN", lambda: self.connect(url=there))
        self.elsewhere.challenge = lambda: {"nonce": "n", "issued": 1, "difficulty": 400, "sig": "s"}
        self.refused("NOT_BUSINESS_ADMIN", lambda: self.connect(url=there))
        self.elsewhere.challenge = lambda: {"nonce": "n", "issued": 1, "difficulty": 60, "sig": "s"}
        error = self.refused("PROOF_TOO_LONG", lambda: self.connect(url=there, timeout=0.3))
        self.assertIn("in 0.3 seconds", error.message)
        self.assertEqual(self.elsewhere.logins, 0)

    def test_call_returns_data_and_a_refusal_carries_the_install_s_own_words(self):
        vba = self.connect()
        self.assertEqual([row["id"] for row in vba.call("GET", "/api/users?type=agent")], ["u-jo", "u-sam"])
        whole = vba.call("get", "/api/records?type=vendor_credential", full=True)
        self.assertEqual((whole["count"], whole["meta"]["persistence"]), (4, "stand-in"))
        made = vba.call("POST", "/api/records", {"name": "allowed", "data": {"note": "caf\u00e9 \u2022\u2022"}})
        self.assertEqual(made["data"]["note"], "caf\u00e9 \u2022\u2022")
        self.assertIn("\\u2022", self.install.requests[-1][3], "Python sends the dots escaped; an install accepts both forms")
        error = self.refused("NOT_IN_PICK_LIST", lambda: vba.call("POST", "/api/records", {"name": "allowed", "data": {"kind": "nonsense"}}))
        self.assertEqual((error.status, error.message), (400, 'Kind does not offer "nonsense". Choose one of: meeting, deadline.'))
        self.assertEqual(self.refused("FORBIDDEN", lambda: vba.call("POST", "/api/records", {"name": "x"})).status, 403)
        self.assertEqual(self.refused("NOT_FOUND", lambda: vba.call("GET", "/api/nothing")).status, 404)
        self.refused("BAD_PATH", lambda: vba.call("GET", "api/users"))
        self.assertEqual(vba.call("GET", "/api/printed"), b"%PDF-1.4 made up")

    def test_a_session_that_ended_is_signed_in_once_more_and_the_call_repeated_once(self):
        vba = self.connect()
        self.install.sessions.clear()
        self.assertEqual(len(vba.call("GET", "/api/users?type=agent")), 2)
        self.assertEqual(self.install.logins, 2)
        error = self.refused("UNAUTHORIZED", lambda: vba.call("GET", "/api/never"))
        self.assertEqual((error.status, self.install.logins), (401, 3))

    def test_a_secret_by_id_and_by_name_only_for_someone_on_the_users_list(self):
        vba = self.connect()
        for asked in ("c-1", "Example mailbox", "  Example mailbox "):
            secret = vba.secret(asked)
            self.assertEqual((secret.id, secret.name, secret.auth_type), ("c-1", "Example mailbox", "smtp"))
            self.assertEqual(secret.values, {"password": MAILBOX_SECRET})
            self.assertEqual(json.loads(secret.configuration), {"password": MAILBOX_SECRET})
            self.said += [repr(secret), str(secret), f"{secret}"]
        self.assertIn("value hidden", repr(secret))
        self.assertRaises(TypeError, pickle.dumps, secret)
        self.assertRaises(TypeError, json.dumps, secret)
        self.assertRaises(TypeError, pickle.dumps, vba)
        plain = vba.secret("Plain text")
        self.assertEqual((plain.configuration, plain.values), ("not json", None))

        error = self.refused("CREDENTIAL_NAME_NOT_UNIQUE", lambda: vba.secret("Twin"))
        self.assertIn("c-2, c-3", error.message)
        self.assertEqual(vba.secret("c-3").values, {"token": TWIN_SECRET})
        self.refused("CREDENTIAL_NOT_FOUND", lambda: vba.secret("example mailbox"))

        sam = self.connect(email="sam@example.com", password=OTHER_PASSWORD)
        error = self.refused("NOT_ON_USERS_LIST", lambda: sam.secret("Example mailbox"))
        self.assertEqual(error.status, 403)
        self.assertIn("Ask the Primary User to add you", error.message)

    def test_a_redirect_is_an_error_and_nothing_follows_it(self):
        vba = self.connect()
        error = self.refused("REDIRECT", lambda: vba.call("GET", "/elsewhere"))
        self.assertIn(f"http://127.0.0.1:{self.install.elsewhere_port}", error.message)
        self.assertEqual(self.elsewhere.requests, [])

    def test_an_install_that_does_not_answer(self):
        vba = self.connect(timeout=0.4)
        error = self.refused("NO_ANSWER", lambda: vba.call("GET", "/slow"))
        self.assertIn("did not answer in 0.4 seconds", error.message)
        self.server.shutdown()
        self.server.server_close()
        error = self.refused("NO_ANSWER", self.connect)
        self.assertIn(self.url, error.message)
        self.server = serve(self.install)  # tearDown closes one

    def test_a_helper_from_another_version_says_so(self):
        self.assertRegex(vba_client._own_version(), r"^\d+\.\d+\.\d+$")
        with warnings.catch_warnings(record=True) as seen:
            warnings.simplefilter("always")
            self.connect()
            self.assertEqual(seen, [])
            self.install.version = "0.0.1"
            self.connect()
        self.assertEqual(len(seen), 1)
        self.assertIn(f"This helper is from Business Admin {vba_client._own_version()} and the install is 0.0.1", str(seen[0].message))


if __name__ == "__main__":
    unittest.main(verbosity=2)
