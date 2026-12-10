# Card game plan

A card game built from the players in the owner's workbook. It runs in the browser like the rest
of the site: no server, no accounts. Saved progress stays on the device (`localStorage`).

## Where the work happens

- Built in its own chat, on its own branch, started from `claude/determined-gauss-lxkuu3`.
- Previews only until the owner says "go live". Before release, merge in the latest
  `claude/determined-gauss-lxkuu3` so nothing released from the main chat is lost.
- Follow `CLAUDE.md` (phone standard, release steps, numbering). The first release is **v54**.
- New code goes in `js/cards.js` (and `css/app.css`), reusing what the site already has.

## Cards

One card per player in All Players and Current Player (about 200; PG 45, SG 36, SF 32, PF 30, C 28 retired).

| Part | Source |
|---|---|
| Name, position, era | player row, `seasonEra` / `eraPlayer` |
| Team colour and logo | `mainTeam(p)` (respects Settings → Main Teams) |
| OVR | place in `legacyRanking()`: #1 = 99, scaled down to about 70 for the last player |
| SCO (scoring) | points per game, shooting percentages |
| PLY (playmaking) | assists per game |
| REB (rebounding) | rebounds per game |
| DEF (defense) | steals + blocks per game, DPOY, All-Defensive teams |
| Badges | top 3 from `playerBadges(p)` (only badges switched on in Settings) |
| Rarity | Legacy rank: Legendary top 10, Gold 11–40, Silver 41–100, Bronze the rest |

- Each stat rating is 40–99, from the player's percentile among all players.
- Stats not recorded in an early era (see `TRACKED_FROM` in `js/settings.js`) use honours and the
  position average instead of a zero.
- Active players get an "Active" mark and change as the workbook updates.
- No player photos (the workbook has none): team colour, logo and big initials.
- The rating formula is never shown on the page.

## Phase 1: Cards page (v54)

- All cards in a grid; filters: position, team, era, rarity; search by name.
- Tap a card to open it large (front: ratings and badges; back: career line and honours).
- Phone: 2 cards per row, the large card fits one screen.
- Link to the full player page from the large card.

## Phase 2: Showdown vs computer (v55)

1. **Draft.** 5 rounds, one per position (PG, SG, SF, PF, C). Each round, pick 1 of 3 random
   cards. The computer drafts the same way.
2. **Play 4 quarters.** Each quarter shows a category (SCO, PLY, REB or DEF). Both sides send one
   player; each player plays once, one rests.
   Quarter points = 18 + rating ÷ 5 + badge bonus + a dice roll (1–8), so scores look like a game.
3. **Badge bonus.** A badge in the quarter's group adds Bronze +1, Silver +2, Gold +3, Legendary +4
   (groups as in `BADGE_TABS`: Offense → SCO/PLY, Defense → REB/DEF).
4. **Result.** Final score by quarter, player of the game. Overtime if tied: OVR + dice.
5. **Record.** Wins and losses saved on the device.

- Computer levels: Rookie (random picks), Pro (best card for the category), Legend (Pro, and it
  drafts from the top half).
- Phone: one screen per step; your 5 cards in a row at the bottom.

## Later (not planned yet)

- Daily challenge (same draft for everyone that day).
- Era decks (only players from one decade).
- Online play or one collection on several devices: needs a server.

## Questions for the owner before building

1. Where it lives: a tab under Players, or its own button in the bottom bar?
2. Rating names: SCO / PLY / REB / DEF, or full words?
3. Are the rarity cut-offs right (10 / 40 / 100)?
