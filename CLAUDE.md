# 2K17 Stats Database: working rules

- Phone standard: the owner uses an **iPhone 17 Pro** with the site added to the home screen (app version).
  Phone previews and layout checks use Playwright `devices['iPhone 17 Pro']` with `viewport: { width: 402, height: 820 }`
  (874 minus the status bar and home bar the app shows, so the space between the header and bottom bar matches the phone).
- Previews are never pushed. Release only when the owner says "go live".
- Before going live: back up the current version (`python3 tools/bundle.py versions/vNNN.html`) and send screenshots of the new version.
- Version numbers: a big release (new page, new feature, page rebuilt) takes the next whole number (v54),
  a small one adds a decimal (v53.4 → v53.5). The old v1–v119 names stay on old backups and commits.
- Release steps:
  1. Back up the live version: `python3 tools/bundle.py versions/<live>.html`.
  2. Keep v20, v22 and the last 10 backups: `git rm` the oldest other one.
  3. Set `VERSION` in `sw.js` to the new version.
  4. In `versions/README.md`, remove the deleted backup's row and add a row for the new backup.
  5. Run `tests/run-all.sh <workbook>`: all tests must pass.
  6. Commit as `vNN: what changed`, push.
  7. Update the Claude artifact mirror: `python3 tools/bundle.py --inline-logos <out>`,
     then `python3 tools/make_publish.py <out> <publish>`, and publish it to https://claude.ai/artifact/Nit7qGfZs1sBA1FK9uJZQf with the version as label.
- Two chats: the main chat does site work on `claude/determined-gauss-lxkuu3`. The card game is built in
  its own chat on its own branch (plan: `docs/card-game.md`) and merges in the main branch before going live.
  Only one chat releases at a time.
- Images (logos, icons, card art, trophies) and fonts are kept on the phone across releases. Changing an existing image
  means raising `ART_VERSION` in `sw.js`; a new image needs a new file name and an entry in `ART`.
  Changing the Google Fonts link in `index.html` means updating `FONT_CSS` in `sw.js` too.
- New badges default to off.
- Public pages never show "chosen by you" or how a result was decided.
- Keep labels on one line, box sizes consistent, and avoid small explanatory text.
- Use | (not ·) to separate items in text.
