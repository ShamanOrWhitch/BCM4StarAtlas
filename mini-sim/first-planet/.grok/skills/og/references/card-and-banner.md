# Card, banner and metadata hand-over

Use complete, verified files staged outside public/ on the same filesystem
as the workspace. A temporary file in public/ can leak into a build.
Encode the card at 1200×630 and the X feed banner at 1200×264 as JPEG
(e.g. quality 4 with ffmpeg); keep each below 600 KiB.
Use the game's own visual identity. Validate the metadata as JSON and keep
existing title, description and other site fields; set card to custom and
type to x:game for games.

When each staged file is complete, hand it over with an atomic rename:

`node scripts/write-atomic.mjs /workspace/.grok/og.jpg.tmp public/og.jpg`

`node scripts/write-atomic.mjs /workspace/.grok/x-banner.jpg.tmp public/x-banner.jpg`

`node scripts/write-atomic.mjs /workspace/.grok/site.json.tmp src/lib/og/site.json`

If the hand-over fails, keep the old target intact and report the error.
