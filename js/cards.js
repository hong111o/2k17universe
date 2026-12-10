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
    // Award seasons: one card per MVP, Finals MVP and DPOY season, +3 over the career
    const awards = [['mvp', 'MVP', 'MVP', { off: 2 }], ['fmvp', 'FMVP', 'Finals MVP', {}], ['dpoy', 'DPOY', 'DPOY', { def: 3, off: -3 }]];
    awards.forEach(([key, col, name, extra]) => awardSeasons(p, col).forEach(yr => {
      cards.push(makeCard(p, 'award', `${key}-${yr}`, `${name} · ${seasonLabel(yr)}`, b.ovr + CARD_BOOST, shiftRatings(b, CARD_BOOST, extra), { yr, award: name, champ: wonTitle(p, yr), team: teamAt(p, yr) || undefined }));
    }));
    // Champion: one per title season in which he is a listed champion star (NBA History, up to 3 a title), +3 over the career
    champStarSeasons(p).forEach(yr => {
      cards.push(makeCard(p, 'champ', `champ-${yr}`, `Champion · ${seasonLabel(yr)}`, b.ovr + CARD_BOOST, shiftRatings(b, CARD_BOOST), { yr, award: 'Champion', fmvp: awardSeasons(p, 'FMVP').includes(yr), team: finalsTeams(yr).champ || teamAt(p, yr) || undefined }));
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
  return `<div class="gc gc-${c.tier} gk-${look}${big ? ' gc-big' : ''}" style="--tc:${cardColor(c.team)}${trophy}">
    <div class="gc-art">${c.team ? teamLogo(c.team, 'gc-logo', true) : ''}<span class="gc-ini">${cardInitials(c.p.Player)}</span></div>
    <div class="gc-top"><b class="gc-ovr">${c.ovr}</b><span class="gc-pos">${c.p.Position || ''}</span>${isActive(c.p) ? '<span class="gc-active">Active</span>' : ''}</div>
    ${cardTag(c) ? `<span class="gc-tag">${cardTag(c)}</span>` : ''}
    <div class="gc-foot">
      <div class="gc-ver">${c.label}</div>
      <div class="gc-name"><small>${first}</small><b>${last}</b></div>
      <div class="gc-rt">${CARD_RATINGS.map(([k, l]) => `<span><b>${c[k]}</b><i>${l}</i></span>`).join('')}</div>
    </div>
  </div>`;
}

// =====================================================================
// GAME MODE: its own screen with a top bar and a bottom bar
// =====================================================================
const GAME_TABS = [['collection', 'Collection', 'cards'], ['packs', 'Packs', 'pack'], ['lineup', 'Lineup', 'people'], ['play', 'Play', 'ball']];
const cgState = { tab: 'collection', q: '', kind: '', pos: '', tier: '', team: '', sort: 'ovr', shown: 40, open: null, flip: false };
function openCardGame(fromHash) {
  if (!dataLoaded) return;
  const el = document.getElementById('cardGame');
  el.hidden = false; document.body.classList.add('cg-open');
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
// Award trophies drawn on the back of MVP, Finals MVP, DPOY and Rookie of the Year cards,
// simplified from the league's trophies: MVP a bronze figure breaking out of rock to reach a
// crystal ball on a five-sided base; Finals MVP gold with a silver net and ball shifted forward;
// DPOY a gold defender (one hand up, one down, knees bent) in a crystal basket; ROY a gold player
// palming two balls in a crystal basket
const LIMB = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';
const crystalBasket = '<path d="M5 7h30l-5 37H10z" fill="url(#gtIce)" stroke="#e8f7ff" stroke-opacity=".8" stroke-width=".8"/><path d="M8 7l6 37M14 7l4 37M20 7v37M26 7l-4 37M32 7l-6 37M6.5 18h27M8 30h24" stroke="#e8f7ff" stroke-opacity=".28" stroke-width=".6" fill="none"/>';
const trophyBase = '<path d="M9 44h22l2 4H7z" fill="#2b2014"/><rect x="6" y="48" width="28" height="6" rx="1" fill="#1a130b" stroke="url(#gtGold)" stroke-width=".8"/>';
const TROPHY_ART = {
  MVP: `<path d="M7 53l3-6h20l3 6z" fill="#3a2610"/><path d="M10 47h20l-2-3H12z" fill="#55381a"/><path d="M20 47l-1-3" stroke="#2a1a08" stroke-width=".6"/>
    <path d="M9 44c1-5 4-9 7-9l3 2 3-3c4 0 7 4 9 10z" fill="url(#gtRock)"/>
    <g stroke="url(#gtBronze)" ${LIMB}><path d="M20 39V27" stroke-width="4"/><path d="M21 28l2.5-8.5L22.5 13" stroke-width="2.4"/><path d="M19.5 29l-4.5 5" stroke-width="2.2"/></g>
    <circle cx="20.5" cy="24" r="2.6" fill="url(#gtBronze)"/>
    <circle cx="22.5" cy="8" r="5.6" fill="url(#gtIce)" stroke="#eefaff" stroke-width=".7"/><path d="M17 8h11M22.5 2.4v11.2M18.5 4.2l8 7.6M26.5 4.2l-8 7.6" stroke="#eefaff" stroke-opacity=".6" stroke-width=".5"/>`,
  'Finals MVP': `<rect x="12" y="49" width="16" height="5" rx="1" fill="#1a130b" stroke="url(#gtGold)" stroke-width=".8"/><path d="M14 49h12l-3-21h-6z" fill="url(#gtGold)"/>
    <path d="M17 28l2 6M20 28v7M23 28l-2 6" stroke="#d9dee6" stroke-width=".7" fill="none"/>
    <ellipse cx="20" cy="27" rx="7.5" ry="1.8" fill="none" stroke="#e7ebf1" stroke-width="1.3"/>
    <path d="M13 27l3 7M27 27l-3 7M16 34h8" stroke="#e7ebf1" stroke-width=".9" fill="none"/>
    <circle cx="23" cy="17" r="7.5" fill="url(#gtGold)"/><path d="M15.6 17.5h14.8M23 9.5v15M18 11.5c3 3 3 8 0 11M28 11.5c-3 3-3 8 0 11" stroke="#eef1f5" stroke-width=".8" fill="none"/>`,
  DPOY: `${crystalBasket}${trophyBase}
    <g stroke="url(#gtGold)" ${LIMB}><path d="M20 21v8" stroke-width="3.6"/><path d="M19.5 22.5L14 18l-1-6" stroke-width="2.2"/><path d="M20.5 22.5L26 26l2 5" stroke-width="2.2"/><path d="M20 29l-5 4-1.5 6M20 29l5 4 1.5 6" stroke-width="2.4"/></g>
    <circle cx="20" cy="18" r="2.5" fill="url(#gtGold)"/>`,
  ROY: `${crystalBasket}${trophyBase}
    <g stroke="url(#gtGold)" ${LIMB}><path d="M20 19v10" stroke-width="3.6"/><path d="M19.5 20.5L13.5 20 11 16.5M20.5 20.5l6 -.5 2.5-3.5" stroke-width="2.2"/><path d="M20 29l-3 10M20 29l3 10" stroke-width="2.4"/></g>
    <circle cx="20" cy="15.5" r="2.5" fill="url(#gtGold)"/>
    <circle cx="9.5" cy="12.5" r="3.4" fill="url(#gtGold)"/><circle cx="30.5" cy="12.5" r="3.4" fill="url(#gtGold)"/>
    <path d="M6.1 12.5h6.8M9.5 9.1v6.8M27.1 12.5h6.8M30.5 9.1v6.8" stroke="#5a4008" stroke-width=".5"/>`,
};
TROPHY_ART.Champion = `<rect x="11" y="48" width="18" height="6" rx="1" fill="#1a130b" stroke="url(#gtGold)" stroke-width=".8"/>
    <path d="M13 48h14l-1.5-3h-11z" fill="url(#gtGold)"/><path d="M16.5 45h7l-2-18h-3z" fill="url(#gtGold)"/>
    <path d="M12 27.5c2 1.2 14 1.2 16 0l-3 7.5h-10z" fill="url(#gtGold)"/><path d="M15 29.5l2 5.5M20 29.8v5.2M25 29.5l-2 5.5M13.5 31h13" stroke="#8a6212" stroke-width=".55" fill="none"/>
    <ellipse cx="20" cy="27.3" rx="8.3" ry="1.7" fill="none" stroke="#fff0a0" stroke-width="1.1"/>
    <circle cx="23.5" cy="17.8" r="7.6" fill="url(#gtGold)"/><path d="M16 18.3h15M23.5 10.2v15.2M18.5 12.3c3 3 3 8 0 11M28.5 12.3c-3 3-3 8 0 11" stroke="#8a6212" stroke-width=".7" fill="none"/>`;
const AWARD_FULL = { MVP: 'Most Valuable Player', 'Finals MVP': 'Finals MVP', DPOY: 'Defensive Player of the Year', ROY: 'Rookie of the Year', Champion: 'NBA Champion' };
// Trophy art: the designer's PNG when it's in img/trophies, else the drawn one
const TROPHY_PNG = {};
const trophyUrl = award => cached('trophyUrl|' + award, () => TROPHY_PNG[award] ? `url('${TROPHY_PNG[award]}')` : `url('data:image/svg+xml,${encodeURIComponent(trophySvg(award).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}')`);
function trophySvg(award, cls = 'gc-back-trophy') {
  if (TROPHY_PNG[award]) return `<img class="${cls}" src="${TROPHY_PNG[award]}" alt="">`;
  return `<svg class="${cls}" viewBox="0 0 40 56" aria-hidden="true"><defs>
    <linearGradient id="gtGold" gradientUnits="userSpaceOnUse" x1="4" y1="4" x2="36" y2="52"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#e2b33c"/><stop offset="1" stop-color="#8a6212"/></linearGradient>
    <linearGradient id="gtBronze" gradientUnits="userSpaceOnUse" x1="0" y1="44" x2="0" y2="10"><stop offset="0" stop-color="#6b4420"/><stop offset=".6" stop-color="#c08a3e"/><stop offset="1" stop-color="#ffe08a"/></linearGradient>
    <linearGradient id="gtRock" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#3b2612"/><stop offset="1" stop-color="#7a5328"/></linearGradient>
    <linearGradient id="gtIce" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4fbff" stop-opacity=".75"/><stop offset=".5" stop-color="#9fd8f5" stop-opacity=".35"/><stop offset="1" stop-color="#dff4ff" stop-opacity=".6"/></linearGradient>
  </defs>${TROPHY_ART[award]}</svg>`;
}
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
  } else if (c.kind === 'award' || (c.kind === 'rookie' && c.roty)) {
    title = AWARD_FULL[c.award];
    sub = [`${seasonLabel(c.yr)} season`, c.team ? shortTeam(c.team) : '', c.champ ? 'Champion' : ''];
  } else if (c.kind === 'champ') {
    title = 'NBA Champion';
    sub = [`${seasonLabel(c.yr)} season`, c.team ? shortTeam(c.team) : '', c.fmvp ? 'Finals MVP' : ''];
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
  return `<div class="gc gc-back gc-${c.tier} gk-${c.kind === 'rookie' && c.roty ? 'roy' : c.kind} gc-big" style="--tc:${cardColor(c.team)}">
    <div class="gcb-head"><b>${p.Player}</b><span>${p.Position || ''} · ${c.label}</span></div>
    <div class="gc-back-panel">${c.award ? trophySvg(c.award, 'gc-back-trophy') : ''}<div class="gc-back-award-meta"><b class="gc-back-award-title">${title}</b><span class="gc-back-award-sub">${sub.filter(Boolean).join(' · ')}</span></div></div>
    <div class="gcb-line">${line.map(([k, v]) => `<span><b>${v}</b><i>${k}</i></span>`).join('')}</div>
    <div class="gcb-hon">${hon.map(([v, t]) => `<span><b>${v}</b>${t}</span>`).join('') || '<span>No major honours</span>'}</div>
    <div class="gcb-facts">${facts.map(([k, v]) => `<span><i>${k}</i><b>${v}</b></span>`).join('')}</div>
    <div class="gcb-teams">${teams.map(t => teamLogo(t, 'gcb-logo')).join('')}</div>
  </div>`;
}
function renderCardView() {
  const c = allCards().find(x => x.id === cgState.open), v = document.getElementById('cgView'); if (!c || !v) return;
  const others = playerCards(c.p);
  const badges = cardBadges(c);
  v.innerHTML = `<div class="cgv-panel" role="dialog" aria-label="${c.p.Player} card">
    <div class="cgv-head"><span class="cgv-tier gt-${c.tier}">${cardTier(c.ovr)[1]} · ${cardKindName(c.kind)}</span><button class="cgv-close" onclick="closeCardView()" aria-label="Close">✕</button></div>
    <button class="gc-flip${cgState.flip ? ' flipped' : ''}" onclick="flipCard()" aria-label="Flip card"><div class="gc-face gc-front">${cardFace(c, true)}</div><div class="gc-face gc-rear">${cardBack(c)}</div></button>
    <div class="cgv-badges">${badges.map(x => badgeChip(x.b, x.lv)).join('')}</div>
    ${others.length > 1 ? `<div class="cgv-vers">${others.map(o => `<button class="cgv-ver gt-${o.tier}${o.id === c.id ? ' on' : ''}" onclick="openCardView('${jsArg(o.id)}')"><b>${o.ovr}</b><span>${o.kind === 'base' ? 'Base' : o.label.split(' · ')[0]}</span></button>`).join('')}</div>` : ''}
    <div class="cgv-actions"><button class="icon-btn" onclick="flipCard()">Flip</button><button class="icon-btn" onclick="cardToPlayer('${jsArg(c.p.Player)}')">Player page</button></div>
  </div>`;
  fitCardNames(v);
}
function cardToPlayer(name) { const p = resolvePlayer(name) || everyPlayer().find(x => x.Player === name); closeCardGame(); if (p) openPlayer(p); }
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || document.getElementById('cardGame')?.hidden) return;
  if (cgState.open) closeCardView(); else closeCardGame();
});
