---
name: og
description: Prepare and validate share assets for the First Planet app template.
---

# Share assets

This repository-local guide reconstructs the missing template contract from
the shipped AGENTS.md and scripts. It does not change BCM4SA's agent workflow.

## Brand-asset pass:

Follow the existing template brand-pass ownership rules in AGENTS.md.
Never `wait_tasks` or `get_task_output` for that pass.
While producing assets, keep `/workspace/.grok/og-pending` fresh; it expires
after 10 minutes. Remove the marker on completion, including failure.
Never commit the marker or temporary files.

Use the application's own artwork; games need custom 1200×630 JPEG share art
and 1200×264 JPEG X feed art. Both must be below 600 KiB. Set
`card` to `custom` and `type` to `x:game` in src/lib/og/site.json without
discarding existing identity fields. See references/card-and-banner.md.
Plain utilities may keep the platform placeholder; games may not.

## Validate

Run the self-check from the workspace root; it checks the assets on disk
even while the pending marker is active.

- Games: `node scripts/brand-check.mjs --game`
- Other custom cards: `node scripts/brand-check.mjs`
- Plain utilities intentionally retaining the placeholder: `node scripts/brand-check.mjs --placeholder-ok`

Report a failing check rather than claiming completion. Do not replace the
owner's original assets with unrelated third-party art.
