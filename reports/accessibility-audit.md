# CINEMAX accessibility audit

Generated: 2026-12-05T11:41:12.109Z

Target: `http://127.0.0.1:4180/cinemax-movies/` (base path `/cinemax-movies/`)

This is a mechanical audit of the built site. It covers landmarks, headings,
image alternatives, accessible names, form labels, duplicate ids, skip links and
dialog semantics. It is **not** a WCAG conformance test — colour contrast,
motion preferences, and real screen-reader behaviour still require human review.

Result: **no mechanical issues found**

| Route | Issues |
| --- | ---: |
| home | 0 |
| browse | 0 |
| movies | 0 |
| anime | 0 |
| people | 0 |
| about | 0 |
| title | 0 |
| person | 0 |
| watch | 0 |
| not-found | 0 |
| search-dialog | 0 |

## Console errors observed

None.

## Method

- Routes are loaded in a real Chromium via Playwright against `vite preview`.
- Only visible elements are checked, so off-screen menus are not false positives.
- An image counts as decorative when it has an explicit empty `alt=""`.
- Accessible names are resolved in order: `aria-label`, `aria-labelledby`, `title`,
  text content, then an inner image alt.
