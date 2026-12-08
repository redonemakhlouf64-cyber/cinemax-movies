# Google authentication implementation report — SUPERSEDED

**Status: permanently removed on 2026-12-08.**

Google sign-in is no longer part of CINEMAX. This file is retained only so the
old report path does not become a broken reference.

Removed from the application:

- the Google Identity Services loader and credential decoding service;
- the `AuthContext` provider and session subscription;
- the `SignInModal` component, styles, and Google button mount point;
- the watch-only sign-in gate on title detail pages;
- the `VITE_GOOGLE_CLIENT_ID` configuration requirement.

There is no Google OAuth client id, client secret, redirect URI, callback route,
Supabase Google provider, or provider-side Google configuration in this
repository or deployment. Do not reintroduce Google login without explicit
product approval.

See `reports/GOOGLE_LOGIN_REMOVAL.md` for the removal record and verification.
