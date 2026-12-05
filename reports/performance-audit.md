# CINEMAX performance audit

Generated: 2026-12-05T16:38:31.113Z

Target: `http://127.0.0.1:4182/cinemax-movies/`

Read-only browser audit of a built site. `encodedBodySize` excludes response headers and may be 0 for cached or opaque responses. LCP/CLS are field-style measurements from one local run, not Lighthouse scores.

| View | Route | LCP | CLS | Requests | Transfer | JS | Images | Long tasks |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| desktop | home | 2048 ms | 0 | 21 | 647 KB | 34 KB | 0 KB | 8 (6143 ms) |
| desktop | browse | 2852 ms | 0 | 16 | 110 KB | 33 KB | 0 KB | 7 (1304 ms) |
| desktop | title | 4484 ms | 0.089 | 19 | 175 KB | 8 KB | 0 KB | 6 (707 ms) |
| desktop | watch | 1976 ms | 0 | 17 | 177 KB | 9 KB | 0 KB | 5 (411 ms) |
| mobile | home | 672 ms | 0 | 21 | 647 KB | 34 KB | 0 KB | 6 (6546 ms) |
| mobile | browse | 908 ms | 0 | 16 | 110 KB | 33 KB | 0 KB | 3 (248 ms) |
| mobile | title | 1304 ms | 0 | 19 | 175 KB | 8 KB | 0 KB | 4 (280 ms) |

## Images

### desktop/home

- Visible: 622
- Lazy: 621
- With srcset: 405
- With width+height: 0
- Broken: 0
- Largest: none

### desktop/browse

- Visible: 0
- Lazy: 0
- With srcset: 0
- With width+height: 0
- Broken: 0
- Largest: none

### desktop/title

- Visible: 19
- Lazy: 18
- With srcset: 7
- With width+height: 0
- Broken: 0
- Largest: none

### desktop/watch

- Visible: 0
- Lazy: 0
- With srcset: 0
- With width+height: 0
- Broken: 0
- Largest: none

### mobile/home

- Visible: 622
- Lazy: 621
- With srcset: 405
- With width+height: 0
- Broken: 0
- Largest: none

### mobile/browse

- Visible: 0
- Lazy: 0
- With srcset: 0
- With width+height: 0
- Broken: 0
- Largest: none

### mobile/title

- Visible: 19
- Lazy: 18
- With srcset: 7
- With width+height: 0
- Broken: 0
- Largest: none

## Largest scripts

- desktop/home: index-DfNDhMK7.js (26 KB), Home-Do1I7bsY.js (5 KB), MovieGrid-D6E0_WNT.js (1 KB), SmartImage-BUcnfOXh.js (1 KB), usePageMeta-DmxlvV0s.js (1 KB)
- desktop/browse: index-DfNDhMK7.js (26 KB), Browse-B2wcOseq.js (4 KB), MovieGrid-D6E0_WNT.js (1 KB), SmartImage-BUcnfOXh.js (1 KB), usePageMeta-DmxlvV0s.js (1 KB)
- desktop/title: TitleDetails-Cqszo0s9.js (8 KB), index-DfNDhMK7.js (0 KB), usePageMeta-DmxlvV0s.js (0 KB), SmartImage-BUcnfOXh.js (0 KB), MovieGrid-D6E0_WNT.js (0 KB)
- desktop/watch: Watch-BAE9RjaM.js (9 KB), index-DfNDhMK7.js (0 KB), usePageMeta-DmxlvV0s.js (0 KB)
- mobile/home: index-DfNDhMK7.js (26 KB), Home-Do1I7bsY.js (5 KB), MovieGrid-D6E0_WNT.js (1 KB), SmartImage-BUcnfOXh.js (1 KB), usePageMeta-DmxlvV0s.js (1 KB)
- mobile/browse: index-DfNDhMK7.js (26 KB), Browse-B2wcOseq.js (4 KB), MovieGrid-D6E0_WNT.js (1 KB), SmartImage-BUcnfOXh.js (1 KB), usePageMeta-DmxlvV0s.js (1 KB)
- mobile/title: TitleDetails-Cqszo0s9.js (8 KB), index-DfNDhMK7.js (0 KB), usePageMeta-DmxlvV0s.js (0 KB), SmartImage-BUcnfOXh.js (0 KB), MovieGrid-D6E0_WNT.js (0 KB)

## Notes

- `width`/`height` counts 0 because SmartImage reserves space with an aspect-ratio wrapper instead of intrinsic attributes.
- Lazy coverage is measured on visible images only; below-fold eager images are reported in the JSON.
- The browse index payload is a data problem, not an image problem; see the report for sizes.
