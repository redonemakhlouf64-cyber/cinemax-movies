# NexStream / CodeSpecter — provider support request

**Prepared:** 2026-12-07 · **Status: DRAFT — not sent**
**Channel:** Discord `discord.gg/GCuwkZpdSR` (the only support channel published at `api.codespecters.com`)
**Credentials:** none included. The API key is never written into this document.

---

## Summary

CINEMAX integrates NexStream exactly as documented. The resolver answers correctly and
the key is active, but the media host it points at (`embedmaster.link`) refuses our
requests, so no video frame is ever decoded. We are asking whether this is a
configuration issue on our side or a provider-side restriction.

## What works

| Check | Result |
| --- | --- |
| Documented movie route `/embed/movie/{tmdbId}?apikey=` | HTTP 200, `text/html` |
| Documented TV route `/embed/tv/{tmdbId}/{season}/{episode}?apikey=` | HTTP 200, `text/html` |
| Resolver `/api/movie/{id}` with the supplied key | `{"success":true,...}` |
| Resolver with an invalid key | HTTP 401 `{"error":"Invalid API Key."}` |
| TMDB ID handling | correct — `597 → Titanic`, `1399 → Game of Thrones` |
| Deployed domain reachable | `redonemakhlouf64-cyber.github.io` → HTTP 200 |

The supplied key is therefore **active and valid**, and our TMDB IDs are correct.

## What fails

The shell resolves `sources[0] = { name: "CodeSpecter", url: "https://embedmaster.link/..." }`
and sets it on its inner `#stream-frame`. That request is refused:

```
HTTP/2 403
cf-mitigated: challenge
x-frame-options: SAMEORIGIN
cross-origin-resource-policy: same-origin
cross-origin-opener-policy: same-origin
cross-origin-embedder-policy: require-corp
server: cloudflare
```

Observed on **every** referer tested (ours, yours, and none), and on the `embedmaster.link`
root as well — so it is not a per-title or per-referrer condition.

A real browser receives a Cloudflare **Managed Challenge**
(`...?__cf_chl_rt_tk=...` on the final URL) which our automated client does not complete.
The inner frame then fails and the page ends on `chrome-error://chromewebdata/`.

**No video element, no decoded frames, no playback progress — on any of 12 audited targets.**

Audit evidence: `public/data/providers/nexstream-audit.json`
(12 targets · `videoObserved=0` · `correctContent=0`).

---

## Questions

1. **Is the supplied API key active?** — We believe so (resolver returns `success:true`,
   invalid key returns 401). Please confirm its status and remaining validity.
   Your key page states keys are **valid for 30 days from issuance** — please confirm
   the issuance date of ours and how we should rotate it.
2. **Is our deployed GitHub Pages domain correctly authorized?**
   `https://redonemakhlouf64-cyber.github.io/`
   Note: the resolver returns `success:true` for *any* referer, including a deliberately
   unrelated origin — so if the key is meant to be domain-locked, that constraint does not
   appear to be enforced server-side. Is domain locking expected on this endpoint?
3. **Is the generated embed supposed to work inside a third-party iframe?**
   Your docs describe "one TMDB ID. One iframe. Done." — please confirm the intended
   embedding model for `api.codespecters.com/embed/...` framing `embedmaster.link`.
4. **Why does the embed destination return 403 / `SAMEORIGIN`?**
   Is the Cloudflare challenge on `embedmaster.link` expected for all non-interactive
   clients, and does it clear for a normal end-user browser?
5. **Is there a supported alternative embed host?**
   If `embedmaster.link` is not intended for third-party framing, what is?
6. **Is there an official direct-play API, documented HLS/DASH endpoint, or server-side
   token exchange?** We will only integrate a documented, provider-authorized source.
   We do not scrape, extract hidden URLs, or bypass restrictions.
7. **Are there account restrictions, usage limits, or supported player requirements**
   (ad-blocker expectations, specific player shell, referrer policy) that apply to our key?

## What we will not do

- We will not bypass the Cloudflare challenge, `X-Frame-Options`, CSP, or any other control.
- We will not reverse-engineer private endpoints or extract hidden stream URLs.
- We will not claim playback from an HTTP 200 or an iframe load event.

Until playback is confirmed, CINEMAX reports these titles honestly as **not verified**
and does not claim internal playback.
