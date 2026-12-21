# Saved versions

Each file here is a complete earlier version of the dashboard that still opens on its own.
They share the saved workbook with the main app (same site), so there's nothing to reload.

Kept: two milestones (v20, v22) and the last 10 versions. Older ones (v23–v40) were removed from this folder;
they are still in the git history if ever needed.

| File | Version | Saved before |
|---|---|---|
| `v20.html` | v20: phone app, custom icon, locked table headers | player pages, compare v2, draft, legacy ranking, search, data check |
| `v22.html` | v22: player pages, compare v2, draft, simple legacy formula, search, data check | points-system legacy formula |
| `v54.4.html` | v54.4: Usage per 36, Assist Ratio, Turnover %, Points Mix | Play-style labels, active players' averages and leaderboards |
| `v55.html` | v55: play-style labels, active players' averages and leaderboards | Active players' production estimated in Legacy |
| `v55.1.html` | v55.1: active players' production estimated in Legacy | Style filter, active list cards with averages, percentile fix, 400-game minimum for per-game badges |
| `v55.2.html` | v55.2: style filter, active list cards with averages, 400-game minimum for per-game badges | Play Styles page, style groups chosen in Settings, two-row player cards |
| `v56.html` | v56: Play Styles page, style groups chosen in Settings, two-row player cards | Position buttons in Settings → Play Styles |
| `v56.1.html` | v56.1: position buttons in Settings > Play Styles | Stat milestones, active totals from makes, \| separators |
| `v56.2.html` | v56.2: stat milestones, active totals from makes, \| separators | Active players' double-doubles and triple-doubles |
| `v56.3.html` | v56.3: active players' double-doubles and triple-doubles | Active players in the double-double and triple-double leaders |
| `v56.4.html` | v56.4: active players in the double-double and triple-double leaders | Glossary page, player results always from the player's own record |
| `v57.html` | v57: Glossary page, player results always from the player's own record | Role players' Finals on the timeline, games per season |

Numbering: from v53.3 on, a big release (new page, new feature, page rebuilt) gets the next whole number and a small one adds a decimal.
v119 was renamed v53.2: v20 plus the 33 big releases since, and two small ones. Older backups keep their old names.

Online: https://hong111o.github.io/2k17universe/versions/v20.html and .../versions/v22.html


From v40 on the site is split into `index.html`, `css/` and `js/`. Backups stay single files: they are built with `python3 tools/bundle.py versions/vNN.html`.
