# Sign in from a script

VBA's login asks for a small proof-of-work so bots can't hammer it. A script solves it in well under a second.

## What the script needs

- The install's address, your VBA email and your VBA password. The example reads them from the environment: `VBA_URL`, `VBA_EMAIL`, `VBA_PASSWORD`.
- You sign in with **your own** VBA account. Never write the email or the password into a script, and never print them.
- On a Versa AGi machine Versa AGi hands the three values to the script it runs for you; they are not set anywhere else. Where they are stored, who stores them, and which runs get them is Versa AGi's matter (its skill `business_admin_operate`).

## In Python: the helper (1.0.56)

VBA ships the sign-in as one file, `scripts/agents/vba_client.py`. A Python script uses it and does not write the steps again. It needs Python 3.8 or newer and nothing else.

```python
import sys
sys.path.insert(0, "<the install's folder>/scripts/agents")
import vba_client

vba = vba_client.connect()                           # VBA_URL, VBA_EMAIL, VBA_PASSWORD from the environment
agents = vba.call("GET", "/api/users?type=agent")    # the answer's data
vba.call("POST", "/api/records/<id>/lines", {"data": {"trip_date": "2031-01-06", "trip_miles": 42}})
```

| Call | Gives |
|---|---|
| `vba_client.connect(timeout=30)` | A session, signed in as you. `vba.user` is your account (`id`, `name`, `email`, `role`, `type`). `vba.version` is the install's version. `timeout` is the seconds one call may take |
| `vba.call(method, path, body=None)` | The answer's `data`. `body` is sent as JSON. `full=True` gives the whole answer (`data`, `count`, `meta`). An answer that is not JSON (a printed PDF) comes back as bytes |
| `vba.secret(credential)` | A Credential's secret, by its exact name or its id: [integrations.md](integrations.md), "Use a Credential in your script" |

- **A failure is one `vba_client.VbaError`** with `.status`, `.code` and `.message`. A refusal carries VBA's own code and sentence (`400 NOT_IN_PICK_LIST`, `403 NOT_ON_USERS_LIST`). The table under "What the answers mean" holds for it too.
- **The helper's own codes** have status `0`:

  | Code | Meaning |
  |---|---|
  | `NOT_SET` | One of the three values is not in the environment. The message names it |
  | `BAD_URL` | `VBA_URL` is not an address that starts with `http://` or `https://`, or it holds a user name, a password or a path |
  | `NO_ANSWER` | The install did not answer, or not within `timeout` |
  | `NOT_BUSINESS_ADMIN` | Something answered at `VBA_URL`, and it is not VBA's sign-in |
  | `REDIRECT` | The address sends the call on to another one. The helper does not follow: set `VBA_URL` to the address the install answers at |
  | `PROOF_TOO_LONG` | The proof of work was not found within `timeout`. An install asks for a small one; a large one is not an install |
  | `BAD_PATH` | The path given to `call()` does not start with `/` |
  | `CREDENTIAL_NOT_FOUND`, `CREDENTIAL_NAME_NOT_UNIQUE` | `secret()` found no Credential with that id or name, or more than one with the name (the message lists their ids) |

- **A session that has ended** is signed in once more and the call is repeated once. A wrong password is never tried twice.
- **An account that still has its install password** raises `PASSWORD_CHANGE_REQUIRED` at `connect()`.
- **Nothing is kept.** The session is in memory. The helper writes no file and looks for no settings file.
- **Use the copy in the folder of the install you call.** It follows that version's API. A copy from another version says so in a warning.
- **Not in it:** uploads ([attachments.md](attachments.md) has the call) and changing a password.
- **Its own checks** run without an install: `python3 -B scripts/agents/vba_client_test.py`.

On a Versa AGi machine, Versa AGi's skill `business_admin_operate` says where the install's folder is.

## The steps

For a script in another language. The helper above does exactly this.

1. `GET /api/auth/challenge` → `{ data: { nonce, issued, difficulty, sig } }`. A challenge is good for five minutes.
2. Find a number `solution` where `sha256("<nonce>:<solution>")` (hex) starts with `difficulty` zeros.
3. `POST /api/auth/login` with `{ "email", "password", "challenge": { nonce, issued, difficulty, sig, solution } }`.
4. Keep the `Set-Cookie` session cookie and send it on every call.

```js
// Node 22+
import { createHash } from "node:crypto";
const base = process.env.VBA_URL; // for example http://localhost:3200
const { data: ch } = await (await fetch(`${base}/api/auth/challenge`)).json();
let solution = 0;
while (!createHash("sha256").update(`${ch.nonce}:${solution}`).digest("hex").startsWith("0".repeat(ch.difficulty))) solution++;
const res = await fetch(`${base}/api/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: process.env.VBA_EMAIL, password: process.env.VBA_PASSWORD, challenge: { ...ch, solution } }),
});
const cookie = res.headers.get("set-cookie")?.split(";")[0]; // send as the Cookie header
```

## What the answers mean

| Answer | Meaning | Do |
|---|---|---|
| `200` with `data: { id, name, email, role, type, must_change_password }` | Signed in | Keep the cookie |
| `400 CHALLENGE_FAILED` | The challenge is older than five minutes, or the solution is wrong | Ask for a new challenge and solve it again |
| `401 UNAUTHORIZED` on login | Wrong email or password | Stop. Do not try other passwords |
| `must_change_password: true`, then `403 PASSWORD_CHANGE_REQUIRED` on every other call | The account still has its install password | Sign in on the login page once and change it there. Then run the script again |
| `401` on a later call | The session has ended. A session lasts seven days | Sign in again |

- A session is signed by the install (1.0.17). Never build or change the cookie yourself.
- An error answers `{ error: { code, message } }` ([README.md](README.md), "Rules for every call").

## Scripts that only post statistic values

They use an **access token** instead (1.0.20; HTTP Basic was removed): `Authorization: Bearer vba_…` on `/api/statistics/<id>/lines`. See [integrations.md](integrations.md).
