// 2K17 NBA Stats Database · Card game: player cards in several versions, the game mode and its Collection.
// Loaded in order by index.html; all files share one global scope. Plan: docs/card-game.md

// =====================================================================
// RATINGS
// Every rating mixes production (career stats) and awards at a set ratio.
// OVR: production 60% (per-game impact and career totals), awards 40% (the award parts of the
// Legacy score); players are ranked by the mix, #1 = 95 curved down to 66, and special
// versions reach 99. OFF, DEF, REB and PLY: the stat's percentile 70%, that area's honours 30%,
// on a 40-99 scale. Stats an early era did not record use the position's average.
// =====================================================================
const CARD_MIX = { ovr: 0.6, rating: 0.7 };
const CARD_RATINGS = [['off', 'OFF'], ['def', 'DEF'], ['reb', 'REB'], ['ply', 'PLY']];
const CARD_TIERS = [['bronze', 'Bronze', 0], ['silver', 'Silver', 77], ['gold', 'Gold', 83], ['diamond', 'Diamond', 89], ['legend', 'Legendary', 95]];
const cardTier = ovr => [...CARD_TIERS].reverse().find(t => ovr >= t[2]);
const clampR = v => Math.max(40, Math.min(99, Math.round(v)));
const cardNum = (p, k) => { const v = getNum(p[k]); return v === -Infinity ? null : v; };

// Percentile (0-100) of a value in a list of values; ties count half
function pctIn(vals, v) {
  if (v === null || v === undefined || isNaN(v) || vals.length < 2) return null;
  let below = 0, same = 0;
  vals.forEach(x => { if (x < v) below++; else if (x === v) same++; });
  return 100 * (below + (same - 1) / 2) / (vals.length - 1);
}
const startYr = p => (careerSpan(p.Season) || [2000])[0];
const cn = (p, k) => Math.max(0, cardNum(p, k) || 0);
const statTitles = p => legacyContext().titles[p.Player] || {};
const allNbaCount = p => cn(p, '1st Team') + cn(p, '2nd Team') + cn(p, '3rd Team');
// Each measure, null when that era didn't record it
const CARD_MEASURES = {
  // production
  ppg: p => perGame(p, 'PTS'),
  ts: p => advStats(p).ts,
  fg3: p => startYr(p) < 1980 ? null : cardNum(p, '3PA') >= 100 ? cardNum(p, '3P%') : null,
  ft: p => cardNum(p, 'FTA') >= 100 ? cardNum(p, 'FT%') : null,
  rpg: p => startYr(p) < 1951 ? null : perGame(p, 'REB'),
  apg: p => perGame(p, 'AST'),
  astTo: p => startYr(p) < 1978 ? null : advStats(p).astTo,
  stocks: p => startYr(p) < 1974 ? null : advStats(p).stocks,
  impact: p => { const v = [perGame(p, 'PTS'), perGame(p, 'REB') ?? 0, perGame(p, 'AST') ?? 0]; return v[0] === null ? null : v[0] + 0.8 * v[1] + v[2]; },
  totals: p => { const w = legacyWeights(); return (cn(p, 'PTS') * w.pts1000 + (cn(p, 'REB') + cn(p, 'AST') + cn(p, 'STL') + cn(p, 'BLK')) * w.other1000) / 1000; },
  // awards
  awards: p => { const pt = legacy(p).parts; return Object.keys(pt).filter(k => k !== 'production').reduce((a, k) => a + pt[k], 0); },
  offAw: p => cn(p, 'MVP') * 3 + cn(p, '1st Team') * 1.5 + cn(p, '2nd Team') + cn(p, '3rd Team') * 0.6 + (statTitles(p).ptsTitle || 0) * 2 + cn(p, 'All Stars') * 0.3,
  defAw: p => cn(p, 'DPOY') * 3 + cn(p, '1st D Team') * 1.2 + cn(p, '2nd D Team') * 0.7 + ((statTitles(p).stlTitle || 0) + (statTitles(p).blkTitle || 0)) * 1.5,
  rebAw: p => (statTitles(p).rebTitle || 0) * 2.5 + (/^(C|PF)$/.test(p.Position) ? allNbaCount(p) * 0.4 : 0),
  plyAw: p => (statTitles(p).astTitle || 0) * 2.5 + (p.Position === 'PG' ? allNbaCount(p) * 0.4 : 0),
};
function cardPercentiles() {
  return cached('cardPct', () => {
    const pool = everyPlayer(), out = new Map(), avg = {};
    const vals = Object.fromEntries(Object.entries(CARD_MEASURES).map(([k, f]) => [k, pool.map(p => f(p)).filter(v => v !== null && v !== undefined && isFinite(v))]));
    pool.forEach(p => out.set(p, Object.fromEntries(Object.entries(CARD_MEASURES).map(([k, f]) => { const v = f(p); return [k, v === null || v === undefined || !isFinite(v) ? null : pctIn(vals[k], v)]; }))));
    // Position averages stand in for stats an era didn't record
    POSITIONS.forEach(pos => {
      avg[pos] = {};
      Object.keys(CARD_MEASURES).forEach(k => { const l = pool.filter(p => p.Position === pos).map(p => out.get(p)[k]).filter(v => v !== null); avg[pos][k] = l.length ? l.reduce((a, b) => a + b, 0) / l.length : 50; });
    });
    // OVR: everyone ranked by production and awards mixed at the set ratio
    const g = p => k => { const v = out.get(p)[k]; return v !== null && v !== undefined ? v : (avg[p.Position]?.[k] ?? 50); };
    const score = p => { const x = g(p); return CARD_MIX.ovr * (0.6 * x('impact') + 0.4 * x('totals')) + (1 - CARD_MIX.ovr) * x('awards'); };
    const ranked = pool.map(p => ({ p, s: score(p) })).sort((a, b) => b.s - a.s), n = Math.max(2, ranked.length), ovr = new Map();
    ranked.forEach((r, i) => { const rank = i && r.s === ranked[i - 1].s ? ovr.get(ranked[i - 1].p).rank : i + 1; ovr.set(r.p, { rank, ovr: Math.round(66 + 29 * Math.pow(1 - (rank - 1) / (n - 1), 1.8)) }); });
    return { of: p => out.get(p), avg, ovr: p => ovr.get(p)?.ovr ?? 70 };
  });
}
function baseRatings(p) {
  return cached('cardBase|' + p.Player, () => {
    const P = cardPercentiles(), pc = P.of(p) || {}, av = P.avg[p.Position] || {};
    const g = k => pc[k] !== null && pc[k] !== undefined ? pc[k] : (av[k] ?? 50);
    const has = k => pc[k] !== null && pc[k] !== undefined;
    const shoot = [pc.fg3, pc.ft].filter(v => v !== null && v !== undefined);
    const stat = {
      off: 0.62 * g('ppg') + 0.23 * g('ts') + 0.15 * (shoot.length ? shoot.reduce((a, b) => a + b, 0) / shoot.length : g('ts')),
      def: g('stocks'), reb: g('rpg'),
      ply: has('astTo') ? 0.82 * g('apg') + 0.18 * g('astTo') : g('apg'),
    };
    const aw = { off: g('offAw'), def: g('defAw'), reb: g('rebAw'), ply: g('plyAw') }, m = CARD_MIX.rating, o = { ovr: P.ovr(p) };
    CARD_RATINGS.forEach(([k]) => { o[k] = clampR(40 + 0.59 * (m * stat[k] + (1 - m) * aw[k])); });
    return o;
  });
}

// =====================================================================
// CAREER PIECES the versions need: stints with years, All-NBA seasons, titles by season
// =====================================================================
// "1985-93,94-98,01-03" next to Team, Team2, Team3: one stretch of years per team.
// Returns [{ team, from, to }] or null when the two don't line up
function cardStints(p) {
  return cached('cardStints|' + p.Player, () => {
    const teams = playerTeams(p), segs = String(p.Season || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!teams.length || segs.length !== teams.length) return null;
    let ref = null; const out = [];
    const grow = (txt, base) => { if (txt.length >= 4) return Number(txt); let y = Math.floor(base / 100) * 100 + Number(txt); while (y < base) y += 100; return y; };
    for (let i = 0; i < segs.length; i++) {
      const m = segs[i].match(/^(\d{2,4})\s*[-–]\s*(\d{0,4})$/) || segs[i].match(/^(\d{2,4})$/);
      if (!m) return null;
      const from = ref === null ? (m[1].length === 4 ? Number(m[1]) : null) : grow(m[1], ref);
      if (from === null) return null;
      const to = m[2] ? grow(m[2], from) : (m[2] === '' && segs[i].includes('-') ? (DB.latestSeason || from) : from);
      out.push({ team: teams[i], from, to }); ref = to;
    }
    return out;
  });
}
const teamAt = (p, yr) => (cardStints(p) || []).find(s => yr >= s.from && yr <= s.to)?.team || null;
function allNbaOf(p) {
  const map = cached('cardAllNba', () => {
    const m = new Map();
    (DB.allNbaSeasons || []).forEach(s => s.teams.forEach(t => t.slots.forEach(sl => { const q = resolvePlayer(sl.player, s.season); if (q) { if (!m.has(q)) m.set(q, []); m.get(q).push({ yr: Number(s.season), team: t.team }); } })));
    return m;
  });
  return map.get(p) || [];
}
const awardSeasons = (p, key) => cached(`cardAward|${key}|${p.Player}`, () => DB.history.filter(h => h[key] && h[key] !== '-' && coNames(h[key]).some(nm => resolvePlayer(nm, h.Season) === p)).map(h => Number(h.Season)).filter(y => !isNaN(y)));
const champStarSeasons = p => cached('cardChamp|' + p.Player, () => DB.history.filter(h => [h.Star1, h.Star2, h.Star3].some(x => x && x !== '-' && resolvePlayer(String(x).replace(/\s*\(\d+\)\s*$/, '').trim(), h.Season) === p)).map(h => Number(h.Season)).filter(y => !isNaN(y)));
// Seasons grouped by the team he played for, in order of the first season
function byTeam(yrs, teamOf) {
  const m = new Map();
  [...yrs].sort((a, b) => a - b).forEach(y => { const t = teamOf(y) || null; if (!m.has(t)) m.set(t, []); m.get(t).push(y); });
  return [...m].map(([team, list]) => ({ team, yrs: list }));
}
const wonTitle = (p, yr) => { const c = finalsTeams(yr).champ; return !!c && ((legacyContext().roles[p.Player] || []).some(r => r.yr === yr) || teamAt(p, yr) === c); };
// =====================================================================
// VERSIONS: Base, Rookie, Peak, MVP / Finals MVP / DPOY seasons, Team
// =====================================================================
const CARD_BOOST = 3;   // a special version plays this much above the career
const CARD_KINDS = [['base', 'Base'], ['rookie', 'Rookie'], ['peak', 'Peak'], ['award', 'Awards'], ['champ', 'Champion'], ['team', 'Team']];
const yrShort = y => String(y).slice(-2);
const spanText = (a, b) => b === null || b === undefined || b === Infinity ? `${a}–` : a === b ? String(a) : `${a}–${yrShort(b)}`;
function shiftRatings(b, d, extra = {}) {
  const o = {};
  CARD_RATINGS.forEach(([k]) => { o[k] = clampR(b[k] + d + (extra[k] || 0)); });
  return o;
}
function makeCard(p, kind, id, label, ovr, ratings, extra = {}) {
  const team = extra.team || mainTeam(p).team;
  ovr = Math.max(60, Math.min(99, Math.round(ovr)));
  return { id: playerSlug(p.Player) + '|' + id, p, kind, label, ovr, tier: cardTier(ovr)[0], team, ...ratings, ...extra };
}
function playerCards(p) {
  return cached('cards|' + p.Player, () => {
    const b = baseRatings(p), span = careerSpan(p.Season) || [null, null], n = k => Math.max(0, cardNum(p, k) || 0);
    const active = isActive(p), cards = [];
    cards.push(makeCard(p, 'base', 'base', spanText(span[0], active ? null : span[1]), b.ovr, shiftRatings(b, 0), { yr: span[0] }));
    // Rookie: weaker than the career; a Rookie of the Year card plays at the career level
    const rt = String(p.RookieTeam ?? p['Rookie Team'] ?? '').trim(), roty = isRoty(p);
    const rDrop = roty ? 0 : -9 + (rt === '1st' ? 2 : rt === '2nd' ? 1 : 0);
    if (span[0]) cards.push(makeCard(p, 'rookie', 'rookie', `${roty ? 'ROY' : 'Rookie'} · ${seasonLabel(span[0])}`, b.ovr + rDrop, shiftRatings(b, rDrop), { yr: span[0], roty, award: roty ? 'ROY' : null }));
    // Award cards: one per team he won MVP, Finals MVP or DPOY with (Jordan: one MVP card, Bulls;
    // LeBron: two, Cavaliers and Heat), +3 over the career; the card names the team, not how many times
    const label = (name, g) => `${name} · ${g.team ? shortTeam(g.team) : spanText(g.yrs[0], g.yrs[g.yrs.length - 1])}`;
    const awards = [['mvp', 'MVP', 'MVP', { off: 2 }], ['fmvp', 'FMVP', 'Finals MVP', {}], ['dpoy', 'DPOY', 'DPOY', { def: 3, off: -3 }]];
    awards.forEach(([key, col, name, extra]) => byTeam(awardSeasons(p, col), yr => teamAt(p, yr)).forEach(g => {
      cards.push(makeCard(p, 'award', `${key}-${g.team ? teamCode(g.team) : g.yrs[0]}`, label(name, g), b.ovr + CARD_BOOST, shiftRatings(b, CARD_BOOST, extra), { yr: g.yrs[0], yrs: g.yrs, award: name, team: g.team || undefined }));
    }));
    // Champion: one per team he won titles with as a listed champion star (NBA History, up to 3 a title), +3 over the career
    const fmvpYrs = awardSeasons(p, 'FMVP');
    byTeam(champStarSeasons(p), yr => finalsTeams(yr).champ || teamAt(p, yr)).forEach(g => {
      cards.push(makeCard(p, 'champ', `champ-${g.team ? teamCode(g.team) : g.yrs[0]}`, label('Champion', g), b.ovr + CARD_BOOST, shiftRatings(b, CARD_BOOST), { yr: g.yrs[0], yrs: g.yrs, award: 'Champion', fmvps: g.yrs.filter(y => fmvpYrs.includes(y)).length, team: g.team || undefined }));
    });
    // Peak: the best All-NBA season of a player who never won MVP, +3 over the career
    const nba = allNbaOf(p);
    if (nba.length && !n('MVP') && !awardSeasons(p, 'MVP').length) {
      const best = [...nba].sort((x, y) => x.team - y.team || (wonTitle(p, y.yr) - wonTitle(p, x.yr)) || x.yr - y.yr)[0];
      cards.push(makeCard(p, 'peak', `peak-${best.yr}`, `Peak · ${seasonLabel(best.yr)}`, b.ovr + CARD_BOOST, shiftRatings(b, CARD_BOOST), { yr: best.yr, allNba: best.team, champ: wonTitle(p, best.yr), team: teamAt(p, best.yr) || undefined }));
    }
    // Team cards: a franchise he had a great run with (multi-team careers only; the Base card covers one-team careers)
    teamRuns(p).forEach(r => cards.push(makeCard(p, 'team', 'team-' + teamCode(r.team), `${shortTeam(r.team)} · ${r.years}`, b.ovr + r.delta, shiftRatings(b, r.delta), { team: r.team, run: r })));
    return cards;
  });
}
// A team counts when his number is retired there, or he spent 3+ seasons there and won a title,
// made All-NBA or won MVP, Finals MVP or DPOY there
function teamRuns(p) {
  const teams = [...new Set(playerTeams(p))];
  if (teams.length < 2) return [];
  const stints = cardStints(p), ret = new Set(retiredFor(p).map(r => r.team)), nba = allNbaOf(p);
  return teams.map(team => {
    const mine = stints ? stints.filter(s => s.team === team) : null;
    const seasons = mine ? mine.reduce((a, s) => a + s.to - s.from + 1, 0) : null;
    const inRun = yr => mine && mine.some(s => yr >= s.from && yr <= s.to);
    const titles = titlesWithTeam(p, team), h = honorsHere(p, team), nbaHere = mine ? nba.filter(x => inRun(x.yr)).length : 0;
    const big = titles > 0 || nbaHere > 0 || h.MVP + h.FMVP + h.DPOY > 0;
    if (!ret.has(team) && !(big && (seasons === null || seasons >= 3))) return null;
    const here = titles + h.MVP * 2 + h.FMVP * 1.5 + h.DPOY + nbaHere * 0.5 + (ret.has(team) ? 2 : 0);
    const years = mine && mine.length ? spanText(Math.min(...mine.map(s => s.from)), isActive(p) && mine.some(s => s.to >= (DB.latestSeason || 0)) ? null : Math.max(...mine.map(s => s.to))) : '';
    return { team, seasons, titles, honors: h, nbaHere, retired: ret.has(team), delta: Math.max(-4, Math.min(3, Math.round(here - 2))), years: years || 'Legend' };
  }).filter(Boolean);
}
function allCards() {
  return cached('allCards', () => everyPlayer().flatMap(playerCards));
}
// Top 3 badges (only badges switched on in Settings); a Rookie card has two, a level lower
function cardBadges(c) {
  const list = typeof playerBadges === 'function' ? playerBadges(c.p) : [];
  if (c.kind === 'rookie') return list.filter(x => x.lv < 5).slice(0, 2).map(x => ({ b: x.b, lv: Math.max(1, x.lv - 1) }));
  return list.slice(0, 3);
}

// =====================================================================
// CARD FACE
// =====================================================================
const cardInitials = name => { const w = String(name).replace(/\b(Jr|Sr|II|III|IV)\.?$/i, '').trim().split(/\s+/); return ((w[0] || '')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); };
const cardColor = team => (team && TEAM_COLORS[team]) || '#34415a';
const cardKindName = k => (CARD_KINDS.find(x => x[0] === k) || [k, k])[1];
// Corner tag that names the version at a glance
const AWARD_TAG = { MVP: 'MVP', 'Finals MVP': 'FMVP', DPOY: 'DPOY', ROY: 'ROY' };
function cardTag(c) {
  if (c.kind === 'rookie') return c.roty ? 'ROY' : 'RC';
  if (c.kind === 'award') return AWARD_TAG[c.award] || '';
  if (c.kind === 'peak') return 'PEAK';
  if (c.kind === 'champ') return 'CHAMP';
  if (c.kind === 'team') return teamCode(c.team);
  return '';
}
function cardFace(c, big) {
  const words = String(c.p.Player).split(' '), first = words.length > 1 ? words.slice(0, -1).join(' ') : '', last = words[words.length - 1];
  const look = c.kind === 'rookie' && c.roty ? 'roy' : c.kind, trophy = c.award ? `;--trophy-img:${trophyUrl(c.award)}` : '';
  const bg = CARD_BG_IMG[look] ? `;--art-img:url('${cardArtSrc(CARD_BG_IMG[look])}')` : '';
  return `<div class="gc gc-${c.tier} gk-${look}${bg ? ' gc-img' : ''}${CARD_FRAME_IMG[c.tier] ? ' gf-img' : ''}${big ? ' gc-big' : ''}" style="--tc:${cardColor(c.team)}${trophy}${bg}">
    <div class="gc-art">${c.team ? teamLogo(c.team, 'gc-logo', true) : ''}<span class="gc-ini">${cardInitials(c.p.Player)}</span></div>
    <div class="gc-top"><b class="gc-ovr">${c.ovr}</b><span class="gc-pos">${c.p.Position || ''}</span>${isActive(c.p) ? '<span class="gc-active">Active</span>' : ''}</div>
    ${cardTag(c) ? `<span class="gc-tag">${cardTag(c)}</span>` : ''}
    ${cardFrame(c.tier)}
    <div class="gc-foot">
      <div class="gc-ver">${c.label}</div>
      <div class="gc-name"><small>${first}</small><b>${last}</b></div>
      <div class="gc-rt">${CARD_RATINGS.map(([k, l]) => `<span><b>${c[k]}</b><i>${l}</i></span>`).join('')}</div>
    </div>
  </div>`;
}

// The frame: a notched metal ring with corner brackets, two inner lines and hatched corner facets.
// Drawn on a 500 x 700 box (the card's own shape); the colours live once in cardFrameDefs()
const CARD_FRAME_COLORS = {
  bronze: { ring: ['#4a2814', '#b8743f', '#f0c09a', '#8f4d24', '#5c341d', '#d9a074', '#4a2814'], edge: '#f3bd8c', line: '#e8a56f' },
  silver: { ring: ['#5f6672', '#c9d1db', '#ffffff', '#9aa3b0', '#646c78', '#e8edf3', '#555c66'], edge: '#ffffff', line: '#e6ebf2' },
  gold: { ring: ['#6b4808', '#d9a52e', '#fff2b0', '#c8961e', '#7a5410', '#ffe07a', '#694508'], edge: '#fff0a8', line: '#f3cf6a' },
  diamond: { ring: ['#7cc8ea', '#ffffff', '#c7b8ff', '#8fe8ff', '#ffffff', '#ffc8ec', '#6fbde3'], edge: '#ffffff', line: '#bfeeff' },
  legend: { ring: ['#24262d', '#0f1014', '#1d1f25', '#0b0c10', '#22242b', '#0f1014', '#1a1c22'], edge: '#f3cf6a', line: '#f3cf6a', holo: true },
};
function cardFrameDefs() {
  if (document.getElementById('gcDefs')) return;
  const stops = c => c.map((x, i) => `<stop offset="${(i / (c.length - 1)).toFixed(2)}" stop-color="${x}"/>`).join('');
  const defs = Object.entries(CARD_FRAME_COLORS).map(([t, c]) => `<linearGradient id="gfR-${t}" x1="0" y1="0" x2="1" y2="1">${stops(c.ring)}</linearGradient>`).join('')
    + `<linearGradient id="gfHolo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5eead4"/><stop offset=".3" stop-color="#f3cf6a"/><stop offset=".6" stop-color="#f9a8d4"/><stop offset="1" stop-color="#a5b4fc"/></linearGradient>`
    + `<pattern id="gfHatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="rgba(0,0,0,.35)"/><line x1="0" y1="0" x2="0" y2="9" stroke="rgba(255,255,255,.18)" stroke-width="1.4"/></pattern>`
    + `<pattern id="gfFacet" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M0 0L60 30L20 60ZM60 0L30 40L60 60Z" fill="rgba(255,255,255,.35)"/><path d="M0 60L30 20L0 0Z" fill="rgba(140,120,255,.18)"/></pattern>`;
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.id = 'gcDefs'; el.setAttribute('width', '0'); el.setAttribute('height', '0'); el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  el.innerHTML = `<defs>${defs}</defs>`; document.body.appendChild(el);
}
const GF_OUTER = 'M36 0H464L500 36V664L464 700H36L0 664V36Z';
const gfRound = (i, r) => `M${i + r} ${i}H${500 - i - r}A${r} ${r} 0 0 1 ${500 - i} ${i + r}V${700 - i - r}A${r} ${r} 0 0 1 ${500 - i - r} ${700 - i}H${i + r}A${r} ${r} 0 0 1 ${i} ${700 - i - r}V${i + r}A${r} ${r} 0 0 1 ${i + r} ${i}Z`;
// The designer's own artwork (assets/cards): frames for the tiers he has drawn, backgrounds for some versions.
// Single-file copies carry them in CARD_ART_DATA (preview) or load them from ../assets (backups)
const CARD_FRAME_IMG = { legend: 'frame-legend', diamond: 'frame-diamond' };
const CARD_BG_IMG = { award: 'bg-award', champ: 'bg-award', roy: 'bg-award', base: 'bg-base' };
const cardArtSrc = f => new URL((window.CARD_ART_DATA && window.CARD_ART_DATA[f]) || (window.LOGO_BASE ? window.LOGO_BASE.replace(/logos\/$/, 'cards/') : 'assets/cards/') + f + '.webp', document.baseURI).href;
function cardFrame(tier) {
  return cached('cardFrame|' + tier, () => {
    if (CARD_FRAME_IMG[tier]) return `<img class="gc-frame" src="${cardArtSrc(CARD_FRAME_IMG[tier])}" alt="" draggable="false">`;
    const c = CARD_FRAME_COLORS[tier] || CARD_FRAME_COLORS.bronze;
    const brackets = 'M8 130V62L62 8H150M350 8H438L492 62V130M492 570V638L438 692H350M150 692H62L8 638V570';
    return `<svg class="gc-facets" viewBox="0 0 500 700" preserveAspectRatio="none" aria-hidden="true">
      <path d="M320 24H476V196Z" fill="url(#gfHatch)"/><path d="M296 24L476 214" stroke="${c.line}" stroke-opacity=".55" stroke-width="1.6" fill="none"/>
      <path d="M24 498V676H182Z" fill="url(#gfHatch)"/><path d="M24 478L206 676" stroke="${c.line}" stroke-opacity=".55" stroke-width="1.6" fill="none"/></svg>
    <svg class="gc-frame" viewBox="0 0 500 700" preserveAspectRatio="none" aria-hidden="true">
      <path d="${GF_OUTER}${gfRound(24, 20)}" fill="url(#gfR-${tier})" fill-rule="evenodd"/>
      ${tier === 'diamond' ? `<path d="${GF_OUTER}${gfRound(24, 20)}" fill="url(#gfFacet)" fill-rule="evenodd"/>` : ''}
      <path d="${GF_OUTER}" fill="none" stroke="${c.edge}" stroke-width="4"/>
      <path d="M44 9H456L491 44V656L456 691H44L9 656V44Z" fill="none" stroke="${c.edge}" stroke-opacity=".45" stroke-width="1.4"/>
      <path d="${brackets}" fill="none" stroke="${c.edge}" stroke-width="3.5"/>
      <path d="${gfRound(24, 20)}" fill="none" stroke="${c.holo ? 'url(#gfHolo)' : c.line}" stroke-width="${c.holo ? 4 : 2.5}"/>
      <path d="${gfRound(33, 14)}" fill="none" stroke="${c.line}" stroke-opacity=".6" stroke-width="1.3"/></svg>`;
  });
}

// =====================================================================
// GAME MODE: its own screen with a top bar and a bottom bar
// =====================================================================
const GAME_TABS = [['collection', 'Collection', 'cards'], ['packs', 'Packs', 'pack'], ['lineup', 'Lineup', 'people'], ['play', 'Play', 'ball']];
const cgState = { tab: 'collection', q: '', kind: '', pos: '', tier: '', team: '', sort: 'ovr', shown: 40, open: null, flip: false };
function openCardGame(fromHash) {
  if (!dataLoaded) return;
  const el = document.getElementById('cardGame');
  el.hidden = false; document.body.classList.add('cg-open'); cardFrameDefs();
  if (!fromHash && location.hash !== '#cards') history.pushState(null, '', '#cards');
  renderCardGame();
}
function closeCardGame() {
  const el = document.getElementById('cardGame');
  if (el.hidden) return;
  el.hidden = true; document.body.classList.remove('cg-open'); closeCardView();
  if (location.hash === '#cards') { let id = null; try { id = localStorage.getItem('nba2k17-tab'); } catch (e) {} history.replaceState(null, '', '#' + (id || 'overview')); }
}
// The address opens and closes the game (refresh, back and forward)
function cardGameFromHash() {
  if (location.hash === '#cards') { openCardGame(true); return true; }
  closeCardGame(); return false;
}
function setGameTab(t) { if (t === 'collection') { cgState.tab = t; renderCardGame(); } }
function renderCardGame() {
  document.querySelectorAll('#cgBar button[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === cgState.tab));
  renderCollection();
}

// =====================================================================
// COLLECTION: every card, with filters; tap a card to open it large
// =====================================================================
const KIND_ORDER = { award: 0, champ: 1, peak: 2, team: 3, base: 4, rookie: 5 };
function collectionList() {
  const q = normName(cgState.q || '');
  const list = allCards().filter(c => (!cgState.kind || c.kind === cgState.kind) && (!cgState.pos || c.p.Position === cgState.pos)
    && (!cgState.tier || c.tier === cgState.tier) && (!cgState.team || c.team === cgState.team) && (!q || normName(c.p.Player).includes(q)));
  const by = { ovr: (a, b) => b.ovr - a.ovr || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || String(a.p.Player).localeCompare(b.p.Player),
    name: (a, b) => String(a.p.Player).localeCompare(b.p.Player) || b.ovr - a.ovr, new: (a, b) => (b.yr || 0) - (a.yr || 0) || b.ovr - a.ovr }[cgState.sort];
  return list.sort(by);
}
function setCg(k, v) { cgState[k] = v; cgState.shown = 40; renderCollection(); }
function renderCollection() {
  const el = document.getElementById('cgMain'), list = collectionList();
  const teams = [...new Set(allCards().map(c => c.team).filter(Boolean))].sort();
  const opt = (v, l, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`;
  const keepSearch = document.activeElement && document.activeElement.id === 'cgSearch';
  el.innerHTML = `<div class="cg-tools">
      <div class="search-wrap"><span class="icon">${icon('search')}</span><input type="text" id="cgSearch" placeholder="Search players..." value="${cgState.q.replace(/"/g, '&quot;')}" oninput="cgState.q=this.value;cgState.shown=40;renderCollection()"></div>
      <div class="seg cg-kinds"><button class="${cgState.kind ? '' : 'active'}" onclick="setCg('kind','')">All</button>${CARD_KINDS.map(([k, l]) => `<button class="${cgState.kind === k ? 'active' : ''}" onclick="setCg('kind','${k}')">${l}</button>`).join('')}</div>
      <div class="cg-selects">
        <select onchange="setCg('pos',this.value)" aria-label="Position">${opt('', 'Position', cgState.pos)}${POSITIONS.map(p => opt(p, p, cgState.pos)).join('')}</select>
        <select onchange="setCg('tier',this.value)" aria-label="Tier">${opt('', 'Tier', cgState.tier)}${[...CARD_TIERS].reverse().map(([k, l]) => opt(k, l, cgState.tier)).join('')}</select>
        <select onchange="setCg('team',this.value)" aria-label="Team">${opt('', 'Team', cgState.team)}${teams.map(t => opt(t, shortTeam(t), cgState.team)).join('')}</select>
        <select onchange="setCg('sort',this.value)" aria-label="Sort">${opt('ovr', 'Best', cgState.sort)}${opt('new', 'Newest', cgState.sort)}${opt('name', 'Name', cgState.sort)}</select>
      </div>
    </div>
    <div class="cg-count">${list.length.toLocaleString()} ${list.length === 1 ? 'card' : 'cards'}</div>
    <div class="cg-grid">${list.slice(0, cgState.shown).map(c => `<button class="cg-cell" onclick="openCardView('${jsArg(c.id)}')" aria-label="${c.p.Player}, ${c.label}, ${c.ovr}">${cardFace(c)}</button>`).join('') || '<p class="muted">No cards match.</p>'}</div>
    ${list.length > cgState.shown ? `<button class="icon-btn cg-more" onclick="cgState.shown+=40;renderCollection()">Show more</button>` : ''}`;
  if (keepSearch) { const s = document.getElementById('cgSearch'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
  fitCardNames(el);
}
// Long surnames shrink to stay on one line
function fitCardNames(root) {
  requestAnimationFrame(() => root.querySelectorAll('.gc-name b, .gc-ver, .gcb-head b, .gc-back-award-title').forEach(b => {
    b.style.fontSize = '';
    let size = parseFloat(getComputedStyle(b).fontSize), min = size * 0.55;
    while (b.scrollWidth > b.clientWidth + 1 && size > min) { size -= 0.5; b.style.fontSize = size + 'px'; }
  }));
}

// =====================================================================
// LARGE CARD: front (ratings, badges) and back (career line, honours, this version)
// =====================================================================
function openCardView(id) {
  const c = allCards().find(x => x.id === id); if (!c) return;
  cgState.open = id; cgState.flip = false;
  const v = document.getElementById('cgView'); v.hidden = false;
  renderCardView();
}
function closeCardView() { cgState.open = null; const v = document.getElementById('cgView'); if (v) { v.hidden = true; v.innerHTML = ''; } }
function flipCard() { cgState.flip = !cgState.flip; document.querySelector('#cgView .gc-flip')?.classList.toggle('flipped', cgState.flip); }
// Award trophies: cut-outs of the league's own trophies (assets/trophies). Single-file copies set
// TROPHY_DATA (preview) or LOGO_BASE (backups, which sit one folder down)
const TROPHY_FILE = { MVP: 'mvp', 'Finals MVP': 'fmvp', DPOY: 'dpoy', ROY: 'roy', Champion: 'champ' };
const AWARD_FULL = { MVP: 'Most Valuable Player', 'Finals MVP': 'Finals MVP', DPOY: 'Defensive Player of the Year', ROY: 'Rookie of the Year', Champion: 'NBA Champion' };
const trophySrc = award => { const f = TROPHY_FILE[award]; return (window.TROPHY_DATA && window.TROPHY_DATA[f]) || (window.LOGO_BASE ? window.LOGO_BASE.replace(/logos\/$/, 'trophies/') : 'assets/trophies/') + f + '.webp'; };
// a full address: inside a CSS variable a relative path would be read from the css folder
const trophyUrl = award => `url('${new URL(trophySrc(award), document.baseURI).href}')`;
const trophyImg = (award, cls = 'gc-back-trophy') => `<img class="${cls}" src="${trophySrc(award)}" alt="">`;
function cardBack(c) {
  const p = c.p, n = k => Math.max(0, cardNum(p, k) || 0), pg = k => { const v = perGame(p, k); return v === null ? '–' : v.toFixed(1); };
  const pct = k => { const v = cardNum(p, k); return v === null ? '–' : v.toFixed(1); };
  const line = [['GP', n('GP') ? n('GP').toLocaleString() : '–'], ['PPG', pg('PTS')], ['RPG', pg('REB')], ['APG', pg('AST')], ['SPG', cardNum(p, 'STL') === null ? '–' : pg('STL')], ['BPG', cardNum(p, 'BLK') === null ? '–' : pg('BLK')], ['FG%', pct('FG%')], ['3P%', pct('3P%')]];
  const hon = [[n('Champions'), 'Titles'], [n('MVP'), 'MVP'], [n('FMVP'), 'Finals MVP'], [n('DPOY'), 'DPOY'], [n('All Stars'), 'All-Star'], [allNbaCount(p), 'All-NBA']].filter(([v]) => v).slice(0, 6);
  let title = '', sub = [];
  if (c.kind === 'team') {
    const r = c.run, h = r.honors;
    title = c.team;
    sub = [r.seasons ? `${r.seasons} seasons` : '', ...[[r.titles, r.titles === 1 ? 'title' : 'titles'], [h.MVP, 'MVP'], [h.FMVP, 'Finals MVP'], [h.DPOY, 'DPOY'], [r.nbaHere, 'All-NBA']].filter(([v]) => v).map(([v, t]) => `${v} ${t}`), r.retired ? 'Number retired' : ''];
  } else if (c.kind === 'award' || c.kind === 'champ') {
    const n = c.yrs.length;
    title = AWARD_FULL[c.award];
    sub = [c.team ? shortTeam(c.team) : '', n > 2 ? `${seasonLabel(c.yrs[0])} to ${seasonLabel(c.yrs[n - 1])}` : c.yrs.map(y => seasonLabel(y)).join(', '), c.fmvps ? 'Finals MVP' : ''];
  } else if (c.kind === 'rookie' && c.roty) {
    title = AWARD_FULL[c.award];
    sub = [`${seasonLabel(c.yr)} season`, c.team ? shortTeam(c.team) : ''];
  } else if (c.kind === 'peak') {
    title = `All-NBA ${['1st', '2nd', '3rd'][c.allNba - 1]} Team`;
    sub = [`${seasonLabel(c.yr)} season`, c.team ? shortTeam(c.team) : '', c.champ ? 'Champion' : ''];
  } else if (c.kind === 'rookie') {
    const rt = String(p.RookieTeam ?? p['Rookie Team'] ?? '').trim();
    title = `${seasonLabel(c.yr)} rookie season`;
    sub = [rt ? `All-Rookie ${rt} Team` : ''];
  } else {
    title = 'Career';
    sub = [c.team ? shortTeam(c.team) : '', spanText(...((careerSpan(p.Season) || ['', '']).map((y, i) => i && (y === Infinity || isActive(p)) ? null : y)))];
  }
  const era = seasonEra(c.yr || startYr(p)), rank = legacyRankOf(p), hof = hofStatus(p), d = draftInfo(p);
  const facts = [['Draft', d ? (d.kind === 'pick' ? `${d.year} · ${d.round ? 'R' + d.round : ''}${d.pick ? ' #' + d.pick : ''}` : `${d.year} · ${d.kind === 'territorial' ? 'Territorial' : 'Undrafted'}`) : '–'],
    ['Legacy', rank ? `#${rank} all-time` : '–'], ['Era', era ? era.name : '–'], ['Hall of Fame', hof.in ? 'Inducted' : hof.active ? 'Active' : '–']];
  const teams = [...new Set(playerTeams(p))];
  return `<div class="gc gc-back gc-${c.tier} gk-${c.kind === 'rookie' && c.roty ? 'roy' : c.kind}${CARD_FRAME_IMG[c.tier] ? ' gf-img' : ''} gc-big" style="--tc:${cardColor(c.team)}">
    <div class="gc-art"></div>
    <div class="gcb-body">
    <div class="gcb-head"><b>${p.Player}</b><span>${p.Position || ''} · ${c.label}</span></div>
    <div class="gc-back-panel">${c.award ? trophyImg(c.award) : ''}<div class="gc-back-award-meta"><b class="gc-back-award-title">${title}</b><span class="gc-back-award-sub">${sub.filter(Boolean).join(' · ')}</span></div></div>
    <div class="gcb-line">${line.map(([k, v]) => `<span><b>${v}</b><i>${k}</i></span>`).join('')}</div>
    <div class="gcb-hon">${hon.map(([v, t]) => `<span><b>${v}</b>${t}</span>`).join('') || '<span>No major honours</span>'}</div>
    <div class="gcb-facts">${facts.map(([k, v]) => `<span><i>${k}</i><b>${v}</b></span>`).join('')}</div>
    <div class="gcb-teams">${teams.map(t => teamLogo(t, 'gcb-logo')).join('')}</div>
    </div>
    ${cardFrame(c.tier)}
  </div>`;
}
function renderCardView() {
  const c = allCards().find(x => x.id === cgState.open), v = document.getElementById('cgView'); if (!c || !v) return;
  const others = playerCards(c.p);
  const badges = cardBadges(c);
  v.innerHTML = `<div class="cgv-panel" role="dialog" aria-label="${c.p.Player} card">
    <div class="cgv-head"><span class="cgv-tier">✦ ${cardTier(c.ovr)[1]} · ${cardKindName(c.kind)} ✦</span><button class="cgv-close" onclick="closeCardView()" aria-label="Close">✕</button></div>
    <button class="gc-flip gt-${c.tier}${cgState.flip ? ' flipped' : ''}" onclick="flipCard()" aria-label="Flip card"><div class="gc-face gc-front">${cardFace(c, true)}</div><div class="gc-face gc-rear">${cardBack(c)}</div></button>
    <div class="cgv-badges">${badges.map(x => badgeChip(x.b, x.lv)).join('')}</div>
    ${others.length > 1 ? `<div class="cgv-vers">${others.map(o => `<button class="cgv-ver gt-${o.tier}${o.id === c.id ? ' on' : ''}" onclick="openCardView('${jsArg(o.id)}')"><b>${o.ovr}</b><span>${o.kind === 'base' ? 'Base' : o.label.split(' · ')[0]}</span></button>`).join('')}</div>` : ''}
    <div class="cgv-actions"><button class="cgv-btn" onclick="flipCard()">Flip</button><button class="cgv-btn" onclick="cardToPlayer('${jsArg(c.p.Player)}')">Player page</button></div>
  </div>`;
  fitCardNames(v);
}
function cardToPlayer(name) { const p = resolvePlayer(name) || everyPlayer().find(x => x.Player === name); closeCardGame(); if (p) openPlayer(p); }
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || document.getElementById('cardGame')?.hidden) return;
  if (cgState.open) closeCardView(); else closeCardGame();
});
