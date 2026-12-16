# Card game plan

A card-collecting basketball game built from the players in the owner's workbook. Open packs,
collect different versions of each player, build a 10-card team and beat opponents taken from
the league's own history. It runs in the browser like the rest of the site: no server, no accounts.
Saved progress stays on the device (`localStorage`).

## Where the work happens

- Built in its own chat, on its own branch, started from `claude/determined-gauss-lxkuu3`.
- Previews only until the owner says "go live". Before release, merge in the latest
  `claude/determined-gauss-lxkuu3` so nothing released from the main chat is lost.
- Never push to `claude/determined-gauss-lxkuu3` until the release itself. Before releasing, tell the owner
  it is about to release so the main chat can push its own work first; then fetch, merge, release, and say when done.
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

Every rating mixes production and awards at a set ratio.

| Part | Production | Awards | Ratio |
|---|---|---|---|
| OVR | per-game impact (PPG + 0.8 RPG + APG) and career totals | the award parts of the Legacy score | 60 / 40; players ranked by the mix, #1 = 95 curved down to 66 |
| OFF | PPG, true shooting, 3P% and FT% | MVP, All-NBA, scoring titles, All-Star | 70 / 30 |
| DEF | steals + blocks per game | DPOY, All-Defensive, steals and blocks titles | 70 / 30 |
| REB | rebounds per game | rebounding titles; All-NBA for C and PF | 70 / 30 |
| PLY | assists per game, assist-to-turnover | assist titles; All-NBA for PG | 70 / 30 |

- Each part is a percentile among all players; ratings are 40–99.
- Stats not recorded in an early era (`TRACKED_FROM`) use the position average instead of a zero.
- Name, position, era from the player row and `seasonEra`; team colour and logo from `mainTeam(p)`,
  team cards use that team. Badges: top 3 from `playerBadges(p)` (only badges switched on in Settings).
- The rating formula is never shown on the page.

### Versions

| Version | Who gets one | Rating | Look |
|---|---|---|---|
| Base | every player | career | plain team colour |
| Rookie (RC) | every player | 9 below career (All-Rookie: 7–8 below); badges a level lower | teal stripes, RC tag |
| ROY | Rookie of the Year winners, in place of RC | career level; badges a level lower | rookie stripes in gold, ROY tag, trophy on front and back |
| Peak | players with an All-NBA team and no MVP | career +3, year of the best All-NBA season | purple rings, PEAK tag |
| MVP / Finals MVP / DPOY | one per team he won the award with (Jordan: one MVP card, Bulls; LeBron: two, Cavaliers and Heat); the card names the award and the team, e.g. "MVP · Bulls", not how many times | career +3 (MVP lifts OFF, DPOY lifts DEF) | gold rays, award tag, trophy on front and back |
| Champion | one per team he won titles with as a listed champion star (NBA History "Champion Stars", up to 3 per title); title seasons where he isn't listed don't count | career +3 | gold rays, CHAMP tag, Larry O'Brien Trophy on front and back |
| Team | multi-team careers only (a one-team career's Base card already is his team card); a team he had a great run with: his number retired there, or 3+ seasons there with All-NBA, MVP, Finals MVP, DPOY or a title as one of the champion's stars (Star1–3 or Finals MVP). A title in a role off the bench does not count | career, −4 to +3 by what he won there | pinstripes, big logo, team code tag |

Award and Champion cards use the trophy art as their front background and a trophy panel on the back. Trophies follow the NBA's own designs (Michael Jordan, Bill Russell, Hakeem Olajuwon, Wilt Chamberlain trophies and the Larry O'Brien Trophy), cut out from photos of the real trophies (sponsor text removed) and kept in `assets/trophies`. The card look follows the designer's mockups; his own image files are used directly for the 5 tier frames and for the Base (court, tinted to the team colour), Rookie (turned to the team colour), award, Champion and ROY (gold rays) backgrounds, kept in `assets/cards`.

Back of every card: career line, honours, the version's season or team, draft, Legacy rank, era,
Hall of Fame and the teams he played for.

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

- Built in `js/packs.js`; saved on the device in localStorage `nba2k17-cards` (coins, copies per card id, daily date, starter opened).
- Coins: 1,000 to start, a daily bonus of 300 (once per calendar day), selling duplicates; games add coins from v56.
- Packs: Starter (free, once, 8 cards, last card Gold+), Standard (500, 5 cards), Premium (1,500, 5 cards, last card Gold+),
  Legend (5,000, 3 cards, all Gold+, last card Diamond+). Each card rolls a tier by the pack's odds, then a random card of that tier.
  Odds live in `CG_PACKS` and are never shown on the page.
- Opening: the cards one at a time, best last, a New tag on first copies; Skip jumps to the summary.
- Quick-sell per copy: Bronze 25, Silver 60, Gold 150, Diamond 400, Legendary 1,000. Sell one from the large card, or all duplicates from Packs.
- Collection: Owned (default), Missing (dimmed) and All; copies shown as ×2, ×3.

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

- Rating system: the owner wants to amend and improve it (some all-time greats rate below their Legacy rank,
  e.g. Russell 87, Magic 86, Duncan 83, Jordan 92 on the Dec 2026 workbook).

- Daily challenge, era decks.
- Online play or one collection on several devices: needs a server.
