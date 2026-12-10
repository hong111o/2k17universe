// 2K17 NBA Stats Database · Card game: player cards in several versions, the game mode and its Collection.
// Loaded in order by index.html; all files share one global scope. Plan: docs/card-game.md

// =====================================================================
// RATINGS
// OVR comes from the Legacy ranking (#1 = 95, curved down to 66; special versions reach 99). OFF, DEF, REB and PLY are
// percentiles among all players (40-99), lifted a little for great careers. Stats an early
// era did not record use the position's average, and DEF also counts defensive honours.
// =====================================================================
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
// Each raw measure, null when that era didn't record it
const CARD_MEASURES = {
  ppg: p => perGame(p, 'PTS'),
  ts: p => advStats(p).ts,
  fg3: p => { const s = careerSpan(p.Season); return s && s[0] < 1980 ? null : cardNum(p, '3PA') >= 100 ? cardNum(p, '3P%') : null; },
  ft: p => cardNum(p, 'FTA') >= 100 ? cardNum(p, 'FT%') : null,
  rpg: p => { const s = careerSpan(p.Season); return s && s[0] < 1951 ? null : perGame(p, 'REB'); },
  apg: p => perGame(p, 'AST'),
  astTo: p => { const s = careerSpan(p.Season); return s && s[0] < 1978 ? null : advStats(p).astTo; },
  stocks: p => { const s = careerSpan(p.Season); return s && s[0] < 1974 ? null : advStats(p).stocks; },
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
    return { of: p => out.get(p), avg };
  });
}
function baseOvr(p) {
  const list = legacyRanking(), i = list.findIndex(r => r.p === p), n = Math.max(2, list.length);
  if (i < 0) return 70;
  const rank = list[i].rank || i + 1;
  return Math.round(66 + 29 * Math.pow(1 - (rank - 1) / (n - 1), 1.8));
}
function baseRatings(p) {
  return cached('cardBase|' + p.Player, () => {
    const P = cardPercentiles(), pc = P.of(p) || {}, av = P.avg[p.Position] || {};
    const g = k => pc[k] !== null && pc[k] !== undefined ? pc[k] : (av[k] ?? 50);
    const has = k => pc[k] !== null && pc[k] !== undefined;
    const n = k => Math.max(0, cardNum(p, k) || 0);
    const shoot = [pc.fg3, pc.ft].filter(v => v !== null && v !== undefined);
    const off = 0.62 * g('ppg') + 0.23 * g('ts') + 0.15 * (shoot.length ? shoot.reduce((a, b) => a + b, 0) / shoot.length : g('ts'));
    const ply = has('astTo') ? 0.82 * g('apg') + 0.18 * g('astTo') : g('apg');
    const reb = g('rpg');
    const honors = Math.min(100, n('DPOY') * 30 + n('1st D Team') * 12 + n('2nd D Team') * 7);
    const def = Math.max(g('stocks'), 0.72 * g('stocks') + 0.28 * honors + (has('stocks') ? 0 : honors * 0.15));
    const ovr = baseOvr(p), lift = Math.max(0, ovr - 70) * 0.3;
    const r = v => clampR(40 + 0.56 * v + lift);
    return { ovr, off: r(off), def: r(def), reb: r(reb), ply: r(ply) };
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
// A season early or late in a career plays a little lower than one in his prime (years 4-10)
function seasonForm(p, yr) {
  const s = careerSpan(p.Season), k = s ? yr - s[0] : 5;
  return -Math.min(3, k < 3 ? (3 - k) * 0.8 : k > 10 ? (k - 10) * 0.5 : 0);
}
const nbaIn = (p, yr) => allNbaOf(p).find(x => x.yr === yr)?.team || 0;
const wonTitle = (p, yr) => { const c = finalsTeams(yr).champ; return !!c && ((legacyContext().roles[p.Player] || []).some(r => r.yr === yr) || teamAt(p, yr) === c); };
// The champion-star rating NBA History gives for that season ("Name (97)"), if he was listed
function starRating(p, yr) {
  const h = DB.history.find(x => Number(x.Season) === yr); if (!h) return null;
  for (const x of [h.Star1, h.Star2, h.Star3]) {
    const m = String(x || '').match(/^(.*?)\s*\((\d+)\)\s*$/);
    if (m && resolvePlayer(m[1], yr) === p) return Number(m[2]);
  }
  return null;
}

// =====================================================================
// VERSIONS: Base, Rookie, Peak, MVP / Finals MVP / DPOY seasons, Team
// =====================================================================
const CARD_KINDS = [['base', 'Base'], ['rookie', 'Rookie'], ['peak', 'Peak'], ['award', 'Awards'], ['team', 'Team']];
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
    // Rookie: lower than the career, lifted by Rookie of the Year and All-Rookie teams
    const rt = String(p.RookieTeam ?? p['Rookie Team'] ?? '').trim(), roty = isRoty(p);
    const rLift = (roty ? 5 : 0) + (rt === '1st' ? 2 : rt === '2nd' ? 1 : 0);
    if (span[0]) cards.push(makeCard(p, 'rookie', 'rookie', `Rookie · ${seasonLabel(span[0])}`, Math.min(b.ovr - 1, b.ovr - 10 + rLift), shiftRatings(b, -9 + rLift), { yr: span[0], roty }));
    // Award seasons: one card per MVP, Finals MVP and DPOY season
    const awards = [['mvp', 'MVP', 'MVP', 3, { off: 4, ply: 1 }], ['fmvp', 'FMVP', 'Finals MVP', 2, { off: 1, def: 1 }], ['dpoy', 'DPOY', 'DPOY', 1, { def: 8, reb: 2 }]];
    awards.forEach(([key, col, name, lift, extra]) => awardSeasons(p, col).forEach(yr => {
      const champ = wonTitle(p, yr), star = starRating(p, yr), t = nbaIn(p, yr);
      const o = Math.round(b.ovr + lift + (champ ? 1 : 0) + (t === 1 ? 1 : 0) + (star ? 0.5 : 0) + seasonForm(p, yr));
      cards.push(makeCard(p, 'award', `${key}-${yr}`, `${name} · ${seasonLabel(yr)}`, o, shiftRatings(b, o - b.ovr, extra), { yr, award: name, champ, team: teamAt(p, yr) || undefined }));
    }));
    // Peak: the best All-NBA season of a player who never won MVP
    const nba = allNbaOf(p);
    if (nba.length && !n('MVP') && !awardSeasons(p, 'MVP').length) {
      const best = [...nba].sort((x, y) => x.team - y.team || (wonTitle(p, y.yr) - wonTitle(p, x.yr)) || x.yr - y.yr)[0];
      const o = Math.round(b.ovr + 2 + (best.team === 1 ? 2 : best.team === 2 ? 1 : 0) + (wonTitle(p, best.yr) ? 1 : 0) + seasonForm(p, best.yr));
      cards.push(makeCard(p, 'peak', `peak-${best.yr}`, `Peak · ${seasonLabel(best.yr)}`, o, shiftRatings(b, o - b.ovr), { yr: best.yr, allNba: best.team, champ: wonTitle(p, best.yr), team: teamAt(p, best.yr) || undefined }));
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
function cardFace(c, big) {
  const words = String(c.p.Player).split(' '), first = words.length > 1 ? words.slice(0, -1).join(' ') : '', last = words[words.length - 1];
  return `<div class="gc gc-${c.tier} gk-${c.kind}${big ? ' gc-big' : ''}" style="--tc:${cardColor(c.team)}">
    <div class="gc-art">${c.team ? teamLogo(c.team, 'gc-logo', true) : ''}<span class="gc-ini">${cardInitials(c.p.Player)}</span></div>
    <div class="gc-top"><b class="gc-ovr">${c.ovr}</b><span class="gc-pos">${c.p.Position || ''}</span></div>
    ${isActive(c.p) ? '<span class="gc-active">Active</span>' : ''}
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
const KIND_ORDER = { award: 0, peak: 1, team: 2, base: 3, rookie: 4 };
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
  requestAnimationFrame(() => root.querySelectorAll('.gc-name b, .gc-ver, .gcb-head b').forEach(b => {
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
function cardBack(c) {
  const p = c.p, n = k => Math.max(0, cardNum(p, k) || 0), pg = k => { const v = perGame(p, k); return v === null ? '–' : v.toFixed(1); };
  const pct = k => { const v = cardNum(p, k); return v === null ? '–' : v.toFixed(1); };
  const line = [['GP', n('GP') ? n('GP').toLocaleString() : '–'], ['PPG', pg('PTS')], ['RPG', pg('REB')], ['APG', pg('AST')], ['SPG', cardNum(p, 'STL') === null ? '–' : pg('STL')], ['BPG', cardNum(p, 'BLK') === null ? '–' : pg('BLK')], ['FG%', pct('FG%')], ['3P%', pct('3P%')]];
  const hon = [[n('Champions'), 'Titles'], [n('MVP'), 'MVP'], [n('FMVP'), 'Finals MVP'], [n('DPOY'), 'DPOY'], [n('All Stars'), 'All-Star'], [n('1st Team') + n('2nd Team') + n('3rd Team'), 'All-NBA']].filter(([v]) => v);
  let ver = '';
  if (c.kind === 'team') {
    const r = c.run, h = r.honors, bits = [[r.titles, r.titles === 1 ? 'title' : 'titles'], [h.MVP, 'MVP'], [h.FMVP, 'Finals MVP'], [h.DPOY, 'DPOY'], [r.nbaHere, 'All-NBA']].filter(([v]) => v).map(([v, t]) => `${v} ${t}`);
    if (r.retired) bits.push('Number retired');
    if (r.seasons) bits.unshift(`${r.seasons} seasons`);
    ver = `<b>${c.team}</b>${bits.join(' · ')}`;
  } else if (c.kind === 'award' || c.kind === 'peak') {
    const bits = [c.award ? `${c.award}` : `All-NBA ${['1st', '2nd', '3rd'][c.allNba - 1]} Team`, c.team ? shortTeam(c.team) : '', c.champ ? 'Champion' : ''].filter(Boolean);
    ver = `<b>${seasonLabel(c.yr)} season</b>${bits.join(' · ')}`;
  } else if (c.kind === 'rookie') {
    const rt = String(p.RookieTeam ?? p['Rookie Team'] ?? '').trim();
    ver = `<b>${seasonLabel(c.yr)} rookie season</b>${[c.roty ? 'Rookie of the Year' : '', rt ? `All-Rookie ${rt} Team` : '', draftLabel(draftInfo(p))].filter(Boolean).join(' · ')}`;
  } else {
    const era = seasonEra(c.yr);
    ver = `<b>Career</b>${[c.team ? shortTeam(c.team) : '', era ? era.label : ''].filter(Boolean).join(' · ')}`;
  }
  return `<div class="gc gc-back gc-${c.tier} gc-big" style="--tc:${cardColor(c.team)}">
    <div class="gcb-head"><b>${p.Player}</b><span>${p.Position || ''} · ${c.label}</span></div>
    <div class="gcb-ver">${ver}</div>
    <div class="gcb-line">${line.map(([k, v]) => `<span><b>${v}</b><i>${k}</i></span>`).join('')}</div>
    <div class="gcb-hon">${hon.map(([v, t]) => `<span><b>${v}</b>${t}</span>`).join('') || '<span class="muted">No major honours</span>'}</div>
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
