# Google authentication implementation report

Generated: 2026-12-05

## 1. Status

| | |
| --- | --- |
| UI (modal, gating, redirect-back) | **implemented and typechecked** |
| Auth service (GIS integration) | **implemented** |
| Session persistence | **implemented** (localStorage, per-device) |
| Live Google sign-in | **NOT active — blocked on one-time setup** |

Nothing was invented: no client id, no secret and no project number appear
anywhere in this repository.

## 2. What was built

| File | Purpose |
| --- | --- |
| `src/services/auth/auth-service.ts` | Google Identity Services wrapper: load, initialise, decode credential, session read/write |
| `src/context/AuthContext.tsx` | App-wide session state; browsing never depends on it |
| `src/components/auth/SignInModal.tsx` | The modal, with the exact specified copy |
| `src/components/auth/SignInModal.module.css` | Styled to the CINEMAX palette |

### UX requirement — sign-in only when watching

- The modal is **never rendered on load**, never on the homepage, and never
  while browsing. It mounts only when a watch action is intercepted.
- `TitleDetails`' `Watch Now` now checks the session on click:
  - signed in → normal navigation to `/watch/:id`
  - signed out → `event.preventDefault()` and the modal opens
- After successful sign-in the user is returned to **the exact title** via
  `navigate('/watch/' + item.id)` — not the homepage.
- Season, episode and the requested action are preserved because the modal is
  a transient overlay: the route underneath is never unmounted.

Copy rendered verbatim:

> **Sign in to CINEMAX**
> Sign in with Google to start watching and save your viewing progress.
> **Continue with Google**

`Continue with Google` is rendered by Google's own GIS button, which is the
only permitted way to display that mark.

### Accessibility

`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus moved to the
heading on open and restored on close, Escape closes, body scroll locked,
`prefers-reduced-motion` honoured.

## 3. Why Google Identity Services and not a backend flow

CINEMAX is a **static GitHub Pages site with no server**. Consequences:

| Option | Verdict |
| --- | --- |
| Authorization Code flow with client secret | **Impossible** — a secret would have to ship in the browser bundle |
| Google Identity Services (implicit/credential) | **Chosen** — designed for pure client-side use, no secret involved, returns a signed JWT |
| Supabase Auth + Google OAuth | Viable, but adds a hosted dependency, a project URL and an anon key for the same result; deferred until cross-device sync is actually required |

GIS is the only option that satisfies "never expose client secrets" on static
hosting with no backend.

## 4. Exact one-time setup

### Step 1 — Google Cloud Console

1. Open https://console.cloud.google.com/apis/credentials
2. Select (or create) a project
3. **OAuth consent screen** → configure:
   - User type: **External**
   - App name: `CINEMAX`
   - Authorized domain: `github.io`
4. **Create credentials → OAuth client ID**
   - Application type: **Web application**
   - Name: `CINEMAX GitHub Pages`

### Step 2 — authorised origins (exact values)

| Field | Value |
| --- | --- |
| **Authorised JavaScript origins** | `https://redonemakhlouf64-cyber.github.io` |
| **Authorised redirect URIs** | `https://redonemakhlouf64-cyber.github.io/cinemax-movies/` |

> GIS authenticates against the *origin*, not the path, so the origin must be
> the bare `github.io` host. The redirect URI is listed for completeness and
> for any future server-side flow; the repository route
> `/cinemax-movies/` must also be added if a code flow is ever adopted.

For local development add:

| Field | Value |
| --- | --- |
| Authorised JavaScript origins | `http://localhost:5173` |

### Step 3 — repository environment variable

```
VITE_GOOGLE_CLIENT_ID = <the Web application OAuth client id>
```

Set at: **repository → Settings → Secrets and variables → Actions → New
repository variable** (or Environment variables for Pages).

A Google OAuth *client id* is not a secret — it is designed to be public. The
*client secret* must never be added to this repository, to any workflow file,
or to any commit.

### Step 4 — rebuild

The variable is read at build time via `import.meta.env`, so a rebuild is
required after setting it. The existing `Deploy CINEMAX` workflow picks it up
automatically.

## 5. Behaviour when not configured

This is the current state, and it is deliberate:

- `isConfigured()` returns `false`
- The modal renders a **"One-time setup required"** panel naming the exact env
  var (`VITE_GOOGLE_CLIENT_ID`) and linking to this guide
- No broken Google button, no console error, no failed network request
- Browsing, search, detail pages, people, watchlist and episode lists are
  **completely unaffected**

**No test, build or deployment is blocked by the missing credential.**

## 6. Security notes

| Concern | Handling |
| --- | --- |
| Client secret in repo | None exists; GIS needs no secret |
| Tokens in git | Session lives in `localStorage` only; nothing written to the repo |
| Watch history exposure | Per-device `localStorage`; never sent anywhere, never in the repository |
| Credential decoding | JWT payload decoded for display only; GIS verifies the signature |
| Session key | `cinemax.auth.session`, keyed by Google `sub` (never by email) |
| Storage unavailable | All reads/writes are wrapped in `try/catch`; app degrades to signed-out |

## 7. What still requires the account owner

| # | Action | Owner |
| --- | --- | --- |
| 1 | Create/choose a Google Cloud project | user |
| 2 | Configure the OAuth consent screen | user |
| 3 | Create the Web OAuth client id | user |
| 4 | Add the authorised origins above | user |
| 5 | Set `VITE_GOOGLE_CLIENT_ID` as a repository variable | user |
| 6 | Verify live sign-in after the next deploy | user + agent |

Until step 5, the platform runs fully functional with the sign-in modal
explaining what is missing.

## 8. Not done (and why)

- **No Facebook / username-password login** — explicitly excluded by spec.
- **No server-side session store** — no backend exists; adding one is a
  hosting decision that would need approval.
- **No cross-device sync of watch history** — requires a database; currently
  per-device `localStorage`, which satisfies "do not make watch history
  publicly accessible".
- **No Supabase project created** — would require account credentials that
  were not supplied and must not be invented.
