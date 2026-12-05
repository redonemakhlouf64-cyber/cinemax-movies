# Next.js / Cloudflare Capability Report

Generated: 2026-12-04
Question answered: *which Cloudflare Next.js feature or integration is actually available in this environment, and can it help with repository access, indexing, scheduled sync, metadata aggregation or API proxying?*

---

## 1. Finding: no Cloudflare Next.js API exists here

The authenticated Cloudflare MCP exposes **3,079 tools**. A namespace-scoped search for `next.js`, `nextjs`, `opennext` and `cloudflare` returned **zero Next.js-specific tools**. Every result was an unrelated fuzzy match (`browserRun`, `registrar`, `cache`, `stream`, `workers_legacy_scripts_update`, etc.).

**There is no Cloudflare Next.js service, endpoint, or integration available to call.**

## 2. What *is* available: an agent skill

The only "Next.js on Cloudflare" capability present is the **`nextjs-on-cloudflare` agent skill** — a local Markdown document at `~/.config/opencode/skills/nextjs-on-cloudflare/`.

Its content was loaded and read in full. It is a build/deploy workflow that:

- Recommends **vinext** (a Next.js API-surface reimplementation on Vite) over OpenNext for new projects.
- Points at upstream skills in `github.com/cloudflare/vinext` (`npx skills add cloudflare/vinext`).
- Covers *creating* a new Next.js project, *migrating* an existing one, and *deploying* to Cloudflare Workers.

That is the entire capability. It contains:

| Needed capability | Present? |
| --- | --- |
| GitHub API access | **No** |
| Private repository access | **No** |
| Server-side data fetching | **No** |
| API routes / routing | **No** (only if you build and deploy a new app) |
| Repository indexing | **No** |
| Scheduled synchronisation | **No** |
| Metadata aggregation | **No** |
| Secure API proxying | **No** |
| Instructions for deploying Next.js to Workers | **Yes** |

## 3. Direct answers to the evaluation questions

- **Can it access private GitHub repositories?** No. Nothing in the skill or the Cloudflare MCP carries GitHub credentials. It explicitly does *not* grant private-repository access.
- **Can it index repositories or aggregate metadata?** Not by itself. It only produces a deployable Next.js app; any such logic would have to be written from scratch and deployed as new Cloudflare infrastructure.
- **Is it usable for this mission?** No — using it would mean creating and deploying Cloudflare Workers/Next.js infrastructure, which this mission explicitly forbids ("Do NOT migrate CINEMAX to Cloudflare", "Keep CINEMAX hosted on GitHub Pages").

## 4. Cloudflare account state (read-only inventory)

| Resource | Count | CINEMAX-owned |
| --- | --- | --- |
| Zones (domains) | 0 | — |
| Pages projects | 0 | — |
| KV namespaces | 0 | — |
| R2 buckets | 2 | 0 (`dfhu6755`, `social-auto-publisher-core-media`) |
| D1 databases | 2 | 0 (`social-auto-publisher-core`, `aliexpress-affiliate-db`) |
| Workers | 4 | 0 (`aliexpress-admin-dashboard`, `aliexpress-affiliate-platform`, `gameash-proxy`, `social-auto-publisher-core`) |
| Queues | 1 | 0 (`social-publish-queue`) |

Account `c960c401e7dd7dbb64fcc1f4262036b5`, standard plan. **Every existing Cloudflare resource belongs to a different project** and was left untouched.

## 5. Conclusion

**The Cloudflare Next.js capability contributes nothing to repository discovery or data extraction in this environment.** It is deployment documentation for a framework we are forbidden to introduce.

Repository discovery and extraction were therefore performed with the tool that does have the access: the authenticated GitHub CLI. No Cloudflare resource was created, modified, or deleted during this mission. CINEMAX remains on GitHub Pages.

## 6. Note on a tooling limitation

`wrangler` cannot execute on this device (`Error: Unsupported platform: android arm64 LE` from `workerd`), and `npx wrangler` fails to spawn (`libicui18n.so.78 not found`). Any future Cloudflare deployment work from this environment must go through the authenticated Cloudflare MCP rather than the CLI. This did not affect this mission, since no Cloudflare deployment was performed.
