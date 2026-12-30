# Saved versions

Each file here is a complete earlier version of the dashboard that still opens on its own.
They share the saved workbook with the main app (same site), so there's nothing to reload.

Kept: two milestones (v20, v22) and the last 10 versions. Older ones (v23–v40) were removed from this folder;
they are still in the git history if ever needed.

| File | Version | Saved before |
|---|---|---|
| `v20.html` | v20: phone app, custom icon, locked table headers | player pages, compare v2, draft, legacy ranking, search, data check |
| `v22.html` | v22: player pages, compare v2, draft, simple legacy formula, search, data check | points-system legacy formula |
| `v58.html` | v58: Play types: 15 types with one-line names, era-adjusted, top-3 skill stars | All-Around Star type, stars separate from the type |
| `v58.1.html` | v58.1: All-Around Star type, stars separate from the type | Triple-Double Threat above All-Around Star, judged against every position, Finals checks in Data Check |
| `v58.2.html` | v58.2: Triple-Double Threat above All-Around Star, judged against every position, Finals checks in Data Check | Type minimums: Scoring Machine 20+ PPG, Pure Point 7+ APG, Glass Cleaner 9+ RPG, Sharpshooter 35%+ and Stretch Big 33%+ 3P% |
| `v58.3.html` | v58.3: Type minimums: Scoring Machine 20+ PPG, Pure Point 7+ APG, Glass Cleaner 9+ RPG, Sharpshooter 35%+ and Stretch Big 33%+ 3P% | Titles: ten all-time titles, one holder each, tap for the meaning; skills on one line |
| `v59.html` | v59: Titles next to the play type, tap for the meaning, skills on one line | Pantheon page: 13 all-time titles, top 5 with scores, formulas in the Glossary |
| `v60.html` | v60: Pantheon page, 13 all-time titles with top 5 and scores | Career Stats: TOV, OREB, Turnovers, Off. Rebounds and Seasons added, shooting totals split into equal boxes |
| `v60.1.html` | v60.1: Career Stats boxes, 12 per game and 18 totals | Team page: Started Here shows the next team only, no positions in Franchise Legends, All-Decade Players only in decades they could have played here |
| `v60.2.html` | v60.2: Team page player lists, next team only, no positions in Legends, All-Decade by decade | Compare rebuilt: player chips, Per game, Totals and Per 36 tabs, era-adjusted toggle, Pantheon title and play type in headers, Finals head-to-head |
| `v61.html` | v61: Compare rebuilt, chips, mode tabs, era-adjusted toggle, head-to-head | Compare: Legacy Score total and six grouped parts, not counted in categories led |
| `v61.1.html` | v61.1: Compare Legacy Score in grouped parts | Eras page under Seasons, decade trends by Guards, Wings and Bigs, era chips and compare, Compare header lines kept on one row |

Numbering: from v53.3 on, a big release (new page, new feature, page rebuilt) gets the next whole number and a small one adds a decimal.
v119 was renamed v53.2: v20 plus the 33 big releases since, and two small ones. Older backups keep their old names.

Online: https://hong111o.github.io/2k17universe/versions/v20.html and .../versions/v22.html


From v40 on the site is split into `index.html`, `css/` and `js/`. Backups stay single files: they are built with `python3 tools/bundle.py versions/vNN.html`.
