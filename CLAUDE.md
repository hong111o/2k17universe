# 2K17 Stats Database: working rules

- Phone standard: the owner uses an **iPhone 17 Pro** with the site added to the home screen (app version).
  Phone previews and layout checks use Playwright `devices['iPhone 17 Pro']` with `viewport: { width: 402, height: 820 }`
  (874 minus the status bar and home bar the app shows, so the space between the header and bottom bar matches the phone).
- Previews are never pushed. Release only when the owner says "go live".
- Before going live: back up the current version (`python3 tools/bundle.py versions/vNNN.html`) and send screenshots of the new version.
- New badges default to off.
- Public pages never show "chosen by you" or how a result was decided.
- Keep labels on one line, box sizes consistent, and avoid small explanatory text.
