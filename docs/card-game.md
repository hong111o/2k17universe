# Card game plan

A card-collecting basketball game built from the players in the owner's workbook. Open packs,
collect different versions of each player, build a 10-card team and beat opponents taken from
the league's own history. It runs in the browser like the rest of the site: no server, no accounts.
Saved progress stays on the device (`localStorage`).

## Where the work happens

- Built in its own chat, on its own branch, started from `claude/determined-gauss-lxkuu3`.
- Previews only until the owner says "go live". Before release, merge in the latest
  `claude/determined-gauss-lxkuu3` so nothing released from the main chat is lost.
- Follow `CLAUDE.md` (phone standard, release steps, numbering). The first release is **v54**.
- New code goes in `js/cards.js` (and `css/app.css`), reusing what the site already has.

## Owner's decisions (Dec 2026)

| Question | Decision |
|---|---|
| Where it lives | A **Cards** button in the bottom bar opens a game mode with its own bottom bar |
| Game bar | Collection · Packs · Lineup · Play · Exit |
| Card style | Video-game card: big OVR and position, initials over team colour, tier frame |
| Rating names | **OFF** (offense) · **DEF** · **REB** · **PLY** |
| Getting cards | Coins and packs: a starter pack, coins from wins and challenges, sell duplicates |
| Card versions | Base (career), Rookie, Peak / award seasons, Team cards |
| Roster | 5 starters + 5 bench |
| Games | 4 quarters, you pick who plays each one |
| Chemistry | Real teammates, same franchise, position fit |
| Opponents | A ladder for progress, plus a board of special challenges |
| First preview | Collection only |

## Cards

The workbook has career totals per player and awards per season, not a stat line per season.
So every version starts from the player's career ratings and moves with what he did in that
part of his career (awards, All-NBA teams, titles, honours with a team).

### Ratings

| Part | Source |
|---|---|
| Name, position, era | player row, `seasonEra` |
| Team colour and logo | `mainTeam(p)` (respects Settings → Main Teams); team cards use that team |
| OVR | place in `legacyRanking()`: #1 = 99, curved down to 70 for the last player |
| OFF | points per game, true shooting, 3P% and FT% |
| DEF | steals + blocks per game, DPOY, All-Defensive teams |
| REB | rebounds per game |
| PLY | assists per game, assist-to-turnover |
| Badges | top 3 from `playerBadges(p)` (only badges switched on in Settings) |

- Each rating is 40–99, from the player's percentile among all players, lifted a little for great careers.
- Stats not recorded in an early era (`TRACKED_FROM`) use honours and the position average instead of a zero.
- The rating formula is never shown on the page.

### Versions

| Version | Who gets one | Rating |
|---|---|---|
| Base | every player | career |
| Rookie | every player | lower than career; ROTY and All-Rookie lift it |
| Peak | players with an All-NBA team and no MVP | career + a lift, year of the best All-NBA season |
| MVP / Finals MVP / DPOY | one per award season | career + a lift for that award (DPOY lifts DEF) |
| Team | multi-team careers only (a one-team career's Base card already is his team card); a team he had a great run with: his number retired there, or 3+ seasons with an All-Star, All-NBA or title there (read from the workbook as titles as a listed star, MVP, Finals MVP, DPOY or stat titles with that team) | career, moved by what he won there |

### Tiers (from the card's OVR)

Bronze up to 76 · Silver 77–82 · Gold 83–88 · Diamond 89–94 · Legendary 95+

- Active players get an "Active" mark and change as the workbook updates.
- No player photos (the workbook has none): team colour, logo and big initials.

## Phase 1: Game mode + Collection (v54)

- The Cards button opens the game: its own top bar (coins) and bottom bar.
- Collection: every card in a grid; filters by version, position, tier and team; search by name; sort by OVR.
- Tap a card to open it large. Front: OVR, ratings, badges. Back: career line, honours, the version's season or team.
- Link to the full player page from the large card.
- Phone: 2 cards per row; the large card fits one screen.
- Packs, Lineup and Play show in the bar, dimmed, until they are built.

## Phase 2: Packs and coins (v55)

- Starter pack on the first visit; coins from games; packs bought with coins.
- Pack odds by tier; better packs have better odds; opening shows the cards one at a time.
- Duplicates can be sold for coins. Collection shows owned cards and a "missing" view.

## Phase 3: Lineup and games (v56)

1. **Lineup.** 5 starters (PG, SG, SF, PF, C) and 5 bench. A card out of position plays lower.
2. **Chemistry.** Bonus for real teammates (same team, overlapping seasons), several cards
   from one franchise, and every starter in his position.
3. **4 quarters.** Each quarter has a focus (OFF, DEF, REB or PLY). You choose who plays it;
   ratings, badges and chemistry set the score, with a dice roll for luck.
4. **Result.** Score by quarter, player of the game, coins earned. Overtime if tied.

## Phase 4: Opponents (v57)

- **Ladder:** one path of opponents that get harder; beating one opens the next.
- **Challenge board:** Decade teams, All-NBA teams by year, a franchise's all-time starting 5,
  top players of a draft class. Each has a difficulty and a coin or pack reward.

## Later (not planned yet)

- Daily challenge, era decks.
- Online play or one collection on several devices: needs a server.
