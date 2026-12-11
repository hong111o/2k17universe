# Saved versions

Each file here is a complete earlier version of the dashboard that still opens on its own.
They share the saved workbook with the main app (same site), so there's nothing to reload.

Kept: two milestones (v20, v22) and the last 10 versions. Older ones (v23–v40) were removed from this folder;
they are still in the git history if ever needed.

| File | Version | Saved before |
|---|---|---|
| `v20.html` | v20: phone app, custom icon, locked table headers | player pages, compare v2, draft, legacy ranking, search, data check |
| `v22.html` | v22: player pages, compare v2, draft, simple legacy formula, search, data check | points-system legacy formula |
| `v112.html` | v112: Record Book tabs with 10-row pages | Ring of Honor tabs, one team at a time |
| `v113.html` | v113: Ring of Honor tabs, one team at a time | League History and Season Hub merged, slim season index, League/East/West standings |
| `v114.html` | v114: League History and Season Hub merged | Badges tabs and leaders, Finals score fix |
| `v115.html` | v115: Badges tabs and leaders, Finals score fix | Finals tabs, one-line Finals on phones, team record and star power |
| `v116.html` | v116: Finals tabs, one-line Finals on phones | Decade Teams one decade at a time, All Decades list on desktop |
| `v117.html` | v117: Decade Teams one decade at a time | Decade Teams fits one phone screen |
| `v118.html` | v118: Decade Teams fits one phone screen | All-NBA search by full name, match highlighted |
| `v53.2.html` | v53.2 (was v119): All-NBA search by full name | Record Book without the subtitle line |
| `v53.3.html` | v53.3: Record Book without the subtitle line | Data Check skips stats not recorded in early eras, ABA/NBL years |
| `v53.4.html` | v53.4: Data Check skips stats not recorded in early eras, ABA/NBL years | Cards: the card game's collection |

Numbering: from v53.3 on, a big release (new page, new feature, page rebuilt) gets the next whole number and a small one adds a decimal.
v119 was renamed v53.2: v20 plus the 33 big releases since, and two small ones. Older backups keep their old names.

Online: https://hong111o.github.io/2k17universe/versions/v20.html and .../versions/v22.html


From v40 on the site is split into `index.html`, `css/` and `js/`. Backups stay single files: they are built with `python3 tools/bundle.py versions/vNN.html`.
