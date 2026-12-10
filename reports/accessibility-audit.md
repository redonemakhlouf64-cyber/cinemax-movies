# CINEMAX accessibility & interaction audit

Generated: 2026-12-05T16:57:34.530Z

Target: `http://127.0.0.1:4180/` (base path `/`)

Mechanical audit of the built site. It covers landmarks, headings, image
alternatives and loading, accessible names, form labels, duplicate ids, skip
links, keyboard tab order, focus visibility, dialog semantics, player controls,
keyboard seek, and mobile horizontal overflow at 390×844. It is **not** a WCAG
conformance test — colour contrast, motion preferences, and real screen-reader
behaviour still require human review.

Result: **no mechanical issues found**

| Check | Kind | Issues |
| --- | --- | ---: |
| home | structure | 0 |
| browse | structure | 0 |
| movies | structure | 0 |
| anime | structure | 0 |
| people | structure | 0 |
| about | structure | 0 |
| title | structure | 0 |
| person | structure | 0 |
| watch | structure | 0 |
| not-found | structure | 0 |
| keyboard | keyboard | 0 |
| search-dialog | dialog | 0 |
| player | player | 0 |
| mobile/home | mobile | 0 |
| mobile/browse | mobile | 0 |
| mobile/title | mobile | 0 |
| mobile/watch | mobile | 0 |

## Console errors observed

None.

## Method

- Routes load in real Chromium via Playwright against `vite preview`.
- Only visible elements are checked, so off-screen menus are not false positives.
- `alt=""` counts as an intentional decorative image.
- Accessible names resolve in order: `aria-label`, `aria-labelledby`, native
  `<label>` association, `title`, text content, then inner image alt.
- Focus visibility accepts a real outline, a box-shadow, or `:focus-visible`.
- Mobile pass uses a 390×844 touch viewport and flags >1px horizontal overflow.
