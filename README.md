# Postiz Mini

A validation-stage scheduling planner for five low-friction social platforms. It turns a batch of drafts into a reviewable plan with local/UTC times, preflight checks, and a JSON/ICS handoff for a human editor or AI agent.

## What it does

- One draft per line, pick platforms, date range, posting slots and time zone.
- Platform-aware preflight: weighted/grapheme/code-point counting, hashtag caps, link policy, weekend and density warnings, duplicate-copy detection.
- DST-aware time-zone conversion via `Intl.DateTimeFormat`; emits both formatted local time and ISO 8601 UTC.
- Exports JSON queue and ICS calendar; exposes the same engine through REST and an agent tool manifest.

## What it explicitly does not do

No OAuth account connection, no publishing, no platform-side scheduling, no media upload, no login, no database, no billing, no team workspaces. See the PRD in the parent directory.

## Local development

```bash
# Static preview (APIs unavailable; the UI falls back to the local engine)
npx serve .
# or
python -m http.server 8080
```

## Tests

```bash
node tests/run-tests.mjs
```

42 checks cover engine rules, DST conversion, risk flags, input validation, ICS output, file contract and syntax.

## Deployment

Cloudflare Pages **Connect to Git**: `254731104/08_03_Postiz_Mini` → `main` → `https://postiz-mini.pages.dev`.
Build command is empty, output directory `/`, no framework preset, no environment variables. See `DEPLOY_GITHUB.md`.
