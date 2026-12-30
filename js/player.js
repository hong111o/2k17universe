// 2K17 NBA Stats Database · Career timeline, player page, Compare (players and teams), Awards and global search.
// Loaded in order by index.html; all files share one global scope.

// =====================================================================
// PLAYER MODAL
// =====================================================================
// Season-by-season honors for one player, gathered from NBA History, All NBA Team and
// Season Stat Leader. Titles show where the player is a listed champion star or Finals MVP.
function careerEvents(name) {
  const ev = {};
  const add = (yr, label, cls, tip) => {
    const list = (ev[yr] = ev[yr] || []);
    if (!list.some(e => e.label === label)) list.push({ label, cls: cls || '', tip });
  };
  const isMe = (raw, yr) => raw && raw !== '-' && resolvePlayer(String(raw).replace(/\s*\(\d+\)\s*$/, '').trim(), yr)?.Player === name;
  DB.history.forEach(h => {
    const yr = Number(h.Season);
    if ([h.Star1, h.Star2, h.Star3].some(x => isMe(x, yr)) || isMe(champFmvp(h), yr)) {
      const role = (legacyContext().roles[name] || []).find(r => r.yr === yr);
      add(yr, 'Champion', 'ev-champ', role ? `Title as ${role.label}` : '');
    }
    if ([h.RU1, h.RU2, h.RU3].some(x => isMe(x, yr))) {
      const role = (legacyContext().ruRoles[name] || []).find(r => r.yr === yr);
      const winner = finalsTeams(yr).champ;
      add(yr, 'Conference Title', 'ev-ru', `Lost the Finals${winner ? ' to the ' + winner : ''}${role ? ' as ' + role.label : ''}`);
    }
    if (isMe(h.FMVP, yr)) add(yr, 'Finals MVP', 'ev-fmvp');
    if (isMe(h.MVP, yr)) add(yr, 'MVP', 'ev-mvp');
    if (isMe(h.DPOY, yr)) add(yr, 'DPOY', 'ev-dpoy');
  });
  // Titles and Finals losses as a role player (not named in NBA History)
  const me0 = everyPlayer().find(x => x.Player === name);
  if (me0) { const fy = finalsYears(me0);
    fy.won.forEach(yr => { if (!(ev[yr] || []).some(e => e.cls === 'ev-champ')) add(yr, 'Champion', 'ev-champ', 'Title as a role player'); });
    fy.lost.forEach(yr => { if (!(ev[yr] || []).some(e => e.cls === 'ev-ru')) { const w = finalsTeams(yr).champ; add(yr, 'Conference Title', 'ev-ru', `Lost the Finals${w ? ' to the ' + w : ''} as a role player`); } }); }
  DB.allNbaSeasons.forEach(s => s.teams.forEach(t => {
    if (t.slots.some(sl => isMe(sl.player, s.season))) add(Number(s.season), `All-NBA ${['1st','2nd','3rd'][t.team-1] || t.team + 'th'} Team`, 'ev-nba' + Math.min(t.team, 3));
  }));
  const cats = [['PtsLeader','PPG','Scoring'],['RebLeader','RPG','Rebounding'],['AstLeader','APG','Assists'],['StlLeader','SPG','Steals'],['BlkLeader','BPG','Blocks']];
  DB.statLeaders.forEach(r => cats.forEach(([k, unit, label]) => { if (isMe(r[k], r.Season)) add(Number(r.Season), `${label} leader | ${r[unit]} ${unit}`, 'ev-stat'); }));
  // Rookie honors carry no year in the workbook; a rookie award belongs to the first season
  const me = everyPlayer().find(x => x.Player === name), first = me && careerSpan(me.Season)?.[0];
  if (first) {
    const tip = 'The workbook doesn\'t record the year; shown in the first season';
    const ry = rotySeasons(me);
    if (ry.length) ry.forEach(y => add(y, 'Rookie of the Year', 'ev-roy'));
    else if (isRoty(me)) add(first, 'Rookie of the Year', 'ev-roy', tip);
    const rt = String(me.RookieTeam ?? me['Rookie Team'] ?? '').trim();
    if (rt === '1st' || rt === '2nd') add(first, `All-Rookie ${rt} Team`, 'ev-rookie', tip);
  }
  return Object.entries(ev).map(([yr, items]) => ({ yr: Number(yr), items })).sort((a, b) => a.yr - b.yr);
}
// All-time top-20 ranks among players in the workbook; ties share a rank.
// Turnovers are left out on purpose: leading them isn't an honor.
const ALL_TIME_CHECKS = [['PTS','Points','c'],['REB','Rebounds','c'],['AST','Assists','c'],['STL','Steals','c'],['BLK','Blocks','c'],
  ['MIN','Minutes','c'],['GP','Games','c'],['DD2','Double-doubles','c'],['TD3','Triple-doubles','c'],['FGM','Field goals','c'],['3PM','3-pointers','c'],['FTM','Free throws','c'],
  ['Champions','Titles','e'],['MVP','MVPs','e'],['FMVP','Finals MVPs','e'],['DPOY','DPOY awards','e'],['All Stars','All-Star selections','e'],['1st Team','All-NBA 1st Teams','e']];
function allTimeRanks(p) {
  // Active players count too now that their career totals are in the workbook or estimated
  const pool = [...DB.allPlayers, ...DB.currentPlayers];
  if (!pool.includes(p)) return [];
  return ALL_TIME_CHECKS.map(([key, label]) => {
    const v = getNum(p[key]);
    if (v === -Infinity || v <= 0) return null;
    return { key, label, rank: 1 + pool.filter(x => getNum(x[key]) > v).length };
  }).filter(r => r && r.rank <= 20).sort((a, b) => a.rank - b.rank);
}

// =====================================================================
// PLAYER PAGE (replaces the old player popup; every player link lands here)
// =====================================================================
let playerState = { p: null, pool: 'all', tab: 'home' };

// ---------------------------------------------------------------------
// MAIN TEAM: the team a player is most tied to, which colours his page.
// 1 retired number (if several teams retired it, the score below decides among them)
// 2 score with each team: a title as franchise player (or the only star) 4, co-star 2,
//   second star or core 1; a Finals lost as a listed star 1; MVP 3, Finals MVP 2, DPOY 1,
//   ROTY 1, each stat title 0.5; when 2+ teams retired his number, 0.25 per season there
//   (years from the Retired # tab)
// 3 tied: rotation titles, except one won with his last team once his career is over
// 4 still tied: the first of the tied teams in his career order
// A team chosen in Settings → Main Teams always wins.
// ---------------------------------------------------------------------
const MAIN_TEAM_KEY = 'nba2k17-main-team';
const mainTeamOverrides = () => readJSON(MAIN_TEAM_KEY) || {};
const MAIN_ROLE_PTS = { 'single core': 4, 'franchise player': 4, 'co-star': 2, 'second star': 1, 'core': 1 };
const MAIN_AWARD_PTS = { MVP: 3, FMVP: 2, DPOY: 1, ROTY: 1 }, MAIN_STAT_TITLE_PTS = 0.5, MAIN_SEASON_PTS = 0.25;
// Seasons with a team from the Retired # tab's years, e.g. "2003–2010, 2014–2018" = 11
function retiredSeasons(p, team) {
  const r = retiredForTeam(team).find(x => x.player === p.Player);
  return String((r && r.years) || '').split(',').reduce((s, part) => { const m = part.match(/(\d{4})\D+(\d{4})/); return s + (m ? Math.max(0, m[2] - m[1]) : 0); }, 0);
}
// Award and stat-title points each player earned with each team: { player: { team: points } }
function awardTeamPoints() {
  return cached('awardTeamPts', () => {
    const out = {}, add = (p, t, w) => { if (!p || !t) return; const m = (out[p.Player] = out[p.Player] || {}); m[t] = (m[t] || 0) + w; };
    DB.history.forEach(h => { const yr = Number(h.Season); Object.keys(MAIN_AWARD_PTS).forEach(k => {
      if (h[k] && h[k] !== '-' && h[k + 'Team']) coNames(h[k]).forEach(nm => add(resolvePlayer(nm, yr), fullTeamName(h[k + 'Team']), MAIN_AWARD_PTS[k])); }); });
    ['Pts', 'Reb', 'Ast', 'Stl', 'Blk'].forEach(k => DB.statLeaders.forEach(r => { if (r[k + 'Leader']) add(resolvePlayer(r[k + 'Leader'], r.Season), teamByCode(r[k + 'Team'])?.Team, MAIN_STAT_TITLE_PTS); }));
    return out;
  });
}
function mainTeamScore(p, t) {
  const ctx = legacyContext();
  return (ctx.roles[p.Player] || []).filter(r => finalsTeams(r.yr).champ === t).reduce((s, r) => s + (MAIN_ROLE_PTS[r.label] || 1), 0)
    + (ctx.ruRoles[p.Player] || []).filter(r => finalsTeams(r.yr).ru === t).length
    + ((awardTeamPoints()[p.Player] || {})[t] || 0);
}
function autoMainTeam(p) {
  const teams = [...new Set(playerTeams(p))].filter(Boolean);
  if (!teams.length) return { team: null, why: 'No team listed' };
  if (teams.length === 1) return { team: teams[0], why: 'His only team' };
  const ret = [...new Set(retiredFor(p).map(r => r.team))].filter(t => teams.includes(t));
  if (ret.length === 1) return { team: ret[0], why: 'Retired his number' };
  const ctx = legacyContext(), pre = ret.length > 1 ? 'Retired his number | ' : '';
  let pool = ret.length > 1 ? ret : teams;
  const sc = Object.fromEntries(pool.map(t => [t, mainTeamScore(p, t) + (ret.length > 1 ? MAIN_SEASON_PTS * retiredSeasons(p, t) : 0)]));
  const fmt = v => String(Math.round(v * 10) / 10);
  const ranked = [...pool].sort((a, b) => sc[b] - sc[a]), best = sc[ranked[0]], next = ranked[1];
  if (best > 0) pool = pool.filter(t => sc[t] === best);
  if (pool.length === 1) return { team: pool[0], why: pre + (best - sc[next] <= 2 ? 'Close call | ' : 'Score ') + `${fmt(best)} vs ${fmt(sc[next])} (${shortTeam(next)})` };
  // Tied: rotation titles there (not a ring with his last team once his career is over)
  const star = t => (ctx.roles[p.Player] || []).filter(r => finalsTeams(r.yr).champ === t).length;
  const lastT = playerTeams(p)[playerTeams(p).length - 1], done = !isActive(p);
  const rotation = t => (done && t === lastT) ? 0 : Math.max(0, titlesWithTeam(p, t) - star(t));
  const b2 = Math.max(...pool.map(rotation));
  if (b2 > 0) { pool = pool.filter(t => rotation(t) === b2); if (pool.length === 1) return { team: pool[0], why: pre + `Tied at ${fmt(best)} | Titles there` }; }
  return { team: teams.find(t => pool.includes(t)), why: pre + `Tied at ${fmt(best)} | first of the tied teams` };
}
function mainTeam(p) {
  const o = mainTeamOverrides()[p.Player];
  if (o && playerTeams(p).includes(o)) return { team: o, why: 'Chosen in Settings' };
  return autoMainTeam(p);
}
// Kept under its old name because every player link in the app calls it
function openPlayerModal(rawName) {
  const p = resolvePlayer(rawName);
  if (p) openPlayer(p);
}
function openPlayer(p, fromHistory) {
  if (p && p.Player) noteRecent('player', p.Player);
  queueBalance();
  closeModal();
  closeSearch();
  playerState.p = p; playerState.tab = 'home';
  const hash = '#player-' + playerSlug(p.Player);
  if (!fromHistory && location.hash !== hash) history.pushState(null, '', hash);
  renderPlayerPage();
  showSection('player');
  window.scrollTo(0, 0);
}
function openPlayerFromHash() {
  const m = location.hash.match(/^#player-(.+)$/);
  if (!m) return false;
  const p = everyPlayer().find(x => playerSlug(x.Player) === m[1]);
  if (!p) return false;
  openPlayer(p, true);
  return true;
}
function playerBack() {
  if (history.length > 1 && document.referrer !== undefined) history.back();
  else showSection('players');
}
function setPctPool(pool) { playerState.pool = pool; renderPlayerPage(); }

function renderPlayerPage() {
  const p = playerState.p;
  if (!p) return;
  const active = isActive(p);
  const hasStats = careerPlayers().includes(p), avgOnly = !hasStats && hasAvg(p);
  const n = k => { const v = getNum(p[k]); return v === -Infinity ? 0 : v; };
  const one = v => v === null ? '—' : v.toFixed(1);
  const span = careerSpan(p.Season);
  const lr = legacyRankOf(p);
  const top20 = DB.top20.find(x => x.Player === p.Player);
  const posRank = (DB.positions[p.Position] || []).find(x => x.Player === p.Player);
  const draft = draftInfo(p);
  const parts = [], C = {};

  // Header and tabs are built at the end (playerHeroHtml)

  const ranks = allTimeRanks(p);
  if (ranks.length) C.ranks = (`<div class="rank-badges">${ranks.map(r => `<span class="rank-badge${r.rank <= 3 ? ' rb-podium' : ''}"><b>#${r.rank}</b> all-time ${r.label}</span>`).join('')}</div>`);

  // Trophy shelf
  const shelf = [
    ['trophy', 'Championships', n('Champions'), 'gold'], ['crown', 'MVP', n('MVP'), 'gold'], ['medal', 'Finals MVP', n('FMVP'), 'gold'],
    ['shield', 'DPOY', n('DPOY'), ''], ['star', 'All-Star', n('All Stars'), ''],
    ['list', 'All-NBA 1st', n('1st Team'), ''], ['list', 'All-NBA 2nd', n('2nd Team'), ''], ['list', 'All-NBA 3rd', n('3rd Team'), ''],
    ['shield', 'All-Defense 1st', n('1st D Team'), ''], ['shield', 'All-Defense 2nd', n('2nd D Team'), ''],
    ['star', 'Rookie of the Year', isRoty(p) ? 1 : 0, ''],
    ['star', String(p['Other Award'] || '').replace(/\s*\(\d+\)\s*$/, '').trim() || 'Other award', otherAwardCount(p), ''],
    ...[['PtsLeader', 'Scoring title'], ['RebLeader', 'Rebounding title'], ['AstLeader', 'Assists title'], ['StlLeader', 'Steals title'], ['BlkLeader', 'Blocks title']]
      .map(([k, l]) => { const c = DB.statLeaders.filter(r => r[k] && resolvePlayer(r[k], r.Season) === p).length; return ['chart', c > 1 ? l + 's' : l, c, '']; }),
    ['calendar', 'Finals appearances', n('Finals App'), ''],
  ].filter(t => t[2] > 0);
  // Where the legacy score comes from, with the title roles summed up in one line
  const L = legacy(p), rk = legacyRankOf(p);
  const partRows = LEGACY_PARTS.map(([k, label]) => ({ label, v: L.parts[k] })).filter(r => r.v > 0).sort((a, b) => b.v - a.v);
  const roleCount = {};
  (legacyContext().roles[p.Player] || []).forEach(r => roleCount[r.label] = (roleCount[r.label] || 0) + 1);
  const unlistedTitles = Math.max(0, n('Champions') - (legacyContext().roles[p.Player] || []).length);
  const span0 = careerSpan(p.Season);
  const ROLE_ORDER = ['single core', 'franchise player', 'co-star', 'second star', 'core'];
  const roleLine = [...Object.entries(roleCount).sort((a, b) => ROLE_ORDER.indexOf(a[0]) - ROLE_ORDER.indexOf(b[0])).map(([l, c]) => `${c} as ${l}`),
    ...(unlistedTitles ? [`${unlistedTitles} ${span0 && span0[0] < legacyContext().firstHistory ? 'before NBA History starts (estimated)' : 'as rotation player'}`] : [])].join(' | ');
  const legacyHtml = `<div class="chart-card"><div class="card-head"><div class="chart-title">${icon('chart')} Legacy Score</div>
      <button class="card-link" onclick="showSection('legacy')">Full ranking</button></div>
    <div class="legacy-total fold-keep"><b>${Math.round(L.total).toLocaleString()}</b><span>points${rk ? ` | #${rk} of ${everyPlayer().length}` : ''}</span></div>
    ${partRows.length ? `<div class="lg-parts">${partRows.map(r => `<div class="lg-part"><span>${r.label}</span><span class="lg-track"><i style="width:${Math.max(2, r.v / partRows[0].v * 100)}%"></i></span><b>${Math.round(r.v).toLocaleString()}</b></div>`).join('')}</div>` : '<p class="muted">No points yet.</p>'}
    ${roleLine ? `<div class="lg-roles"><b>Titles:</b> ${roleLine}</div>` : ''}
    ${(() => { const rr = legacyContext().ruRoles[p.Player] || [], cnt = {}; rr.forEach(r => cnt[r.label] = (cnt[r.label] || 0) + 1);
      const un = Math.max(0, n('Finals App') - n('Champions') - rr.length);
      const line = [...Object.entries(cnt).sort((a, b) => ROLE_ORDER.indexOf(a[0]) - ROLE_ORDER.indexOf(b[0])).map(([l, c]) => `${c} as ${l}`), ...(un ? [`${un} as rotation player`] : [])].join(' | ');
      return line ? `<div class="lg-roles lg-roles-ru"><b>Conference titles:</b> ${line}</div>` : ''; })()}</div>`;
  const shelfHtml = `<div class="chart-card"><div class="chart-title">${icon('trophy', 'ic-champ')} Trophy Shelf</div>
    ${shelf.length ? `<div class="trophy-shelf">${shelf.map(([ic, label, count, tone]) => `<div class="trophy ${tone}">${icon(ic)}<b>${count}</b><span>${label}</span></div>`).join('')}</div>` : '<p class="muted">No awards recorded yet.</p>'}
    </div>`;

  // Percentile bars
  let pctHtml = '';
  if (hasStats || avgOnly) {
    const pool = playerState.pool === 'pos' ? careerPlayers().filter(x => x.Position === p.Position) : careerPlayers();
    const rows = PCT_METRICS.filter(m => !(avgOnly && m.key === 'GP')).map(m => ({ m, v: m.get(p), pct: percentile(m, p, pool) })).filter(r => r.pct !== null);
    pctHtml = `<div class="chart-card"><div class="card-head"><div class="chart-title">${icon('chart')} Percentile Ranks</div>
      <div class="seg"><button class="${playerState.pool === 'all' ? 'active' : ''}" onclick="setPctPool('all')">All players</button><button class="${playerState.pool === 'pos' ? 'active' : ''}" onclick="setPctPool('pos')">${p.Position}s</button></div></div>
      <div class="pct-list">${rows.map(r => `<div class="pct-row"><span class="pct-label">${r.m.label}</span>
        <span class="pct-track"><i style="width:${Math.max(r.pct, 2)}%" class="${r.pct >= 90 ? 'elite' : r.pct >= 60 ? 'good' : ''}"></i></span>
        <span class="pct-num">${r.pct}</span><span class="pct-val">${r.m.fmt(r.v)}</span></div>`).join('')}</div></div>`;
  }

  // Advanced stats (active players: only what career averages allow)
  if (hasStats || avgOnly) {
    const adv = advStats(p), defs = avgOnly && getNum(p.DD2) === -Infinity ? ADV_ACTIVE.map(k => ADV_DEFS.find(d => d.key === k) || ADV_OREB) : ADV_DEFS;
    C.adv = (`<div class="chart-card"><div class="chart-title">${icon('line')} Advanced Stats</div>
      <div class="adv-grid">${defs.map(d => `<div class="adv stat-box" title="${d.how}"><b>${adv[d.key] === null ? '—' : d.fmt(adv[d.key])}</b><span>${d.label}</span>${rankTag(adv[d.key] === null ? null : careerRank(p, 'adv' + d.key, x => { const v = advStats(x)[d.key]; return v === null ? null : d.low ? -v : v; }))}</div>`).join('')}</div>${pointsMixHtml(adv.mix)}</div>`);
  }

  // Team journey
  const teams = playerTeams(p), retired = retiredFor(p);
  // Years with each team: from the Retired # tab when it lists this player there (two spells
  // with one team are split between the two stops), or the whole career for a one-team career
  const oneTeam = new Set(teams).size === 1;
  const stintYears = (t, i) => {
    const row = (DB.retiredList || []).find(r => r.years && r.type === 'Player' && teamByCode(r.code)?.Team === t && resolveRetired(r) === p);
    if (row) {
      const parts2 = row.years.split(/\s*,\s*/), nth = teams.slice(0, i).filter(x => x === t).length, count = teams.filter(x => x === t).length;
      return count > 1 && parts2.length === count ? parts2[nth] : row.years;
    }
    if (oneTeam && span) return `${span[0] - 1}–${span[1] === Infinity ? 'present' : span[1]}`;
    return '';
  };
  // Fill the gaps from the career span: a stop between two known ones (or the career's start
  // or end) ran from where the previous one ended to where the next one began
  const known = teams.map((t, i) => stintYears(t, i));
  const ends = y => { const n = String(y).match(/\d{4}/g); return n ? { from: Number(n[0]), to: /present/i.test(y) ? 'present' : Number(n[n.length - 1]) } : null; };
  const careerFrom = span ? span[0] - 1 : null, careerTo = span ? (span[1] === Infinity ? 'present' : span[1]) : null;
  // Only when the team list is complete: if a team's known years show more spells than the row
  // lists stops for it (Garnett's two Minnesota spells, one Minnesota column), the order can't be trusted
  const spells = known.flatMap(y => y ? y.split(/\s*,\s*/).map(ends).filter(Boolean) : []);
  const complete = teams.every((t, i) => !known[i] || known[i].split(',').length <= teams.filter(x => x === t).length);
  const yearsOf = known.map((y, i) => {
    if (y || !span || !complete) return y;
    const prev = i === 0 ? { to: careerFrom } : known[i - 1] ? ends(known[i - 1]) : null;
    const next = i === teams.length - 1 ? { from: careerTo } : known[i + 1] ? ends(known[i + 1]) : null;
    if (!prev || !next || prev.to == null || next.from == null) return '';
    const from = prev.to, to = next.from === 'present' ? Infinity : next.from;
    // Must be a real stretch that no known spell already covers
    if (from >= to || spells.some(sp => sp.from < to && (sp.to === 'present' ? Infinity : sp.to) > from)) return '';
    return `${from}–${next.from}`;
  });
  // Conference titles (Finals losses) per stop: listed runner-up seasons go to the stop whose years
  // cover them (or the only stop with that team); a one-team career gets every loss
  const ruYears = (legacyContext().ruRoles[p.Player] || []).map(r => r.yr);
  const nn = k => { const v = getNum(p[k]); return v === -Infinity ? 0 : Math.round(v); };
  const confTitlesAt = i => {
    const t = teams[i];
    if (oneTeam) return Math.max(ruYears.length, nn('Finals App') - nn('Champions'));
    return ruYears.filter(y => {
      if (finalsTeams(y).ru !== t) return false;
      const stops = teams.map((x, j) => j).filter(j => teams[j] === t);
      if (stops.length === 1) return true;
      const covering = stops.find(j => (yearsOf[j] || '').split(/\s*,\s*/).some(sp => { const e = ends(sp); return e && e.from < y && y <= (e.to === 'present' ? Infinity : e.to); }));
      return covering === undefined ? i === stops[0] : covering === i;
    }).length;
  };
  if (teams.length) C.journey = (`<div class="chart-card"><div class="chart-title">${icon('jersey')} Team Journey</div>
    <div class="journey">${teams.map((t, i) => {
      const red = p._titleStints, ret = retired.filter(r => r.team === t);
      // With red cells, mark the exact stint; a team with two red stints gets no count (it isn't known per stint)
      const twice = red && teams.filter((x, j) => x === t && red[j]).length > 1;
      const titles = red && !red[i] ? 0 : titlesWithTeam(p, t), label = twice ? 'Title' : `${titles} title${titles > 1 ? 's' : ''}`;
      const conf = confTitlesAt(i), confLabel = `${conf} conf. title${conf > 1 ? 's' : ''}`;
      return `${i ? '<span class="journey-arrow" aria-hidden="true">→</span>' : ''}<div class="journey-stop">
        <span class="journey-n">${i + 1}</span>${teamLink(t, t)}
        ${yearsOf[i] ? `<span class="journey-years">${yearsOf[i]}</span>` : ''}
        <span class="journey-tags">${titles ? `<em class="tag-gold">${icon('trophy')} ${label}</em>` : ''}${conf ? `<em class="tag-silver">${icon('trophy')} ${confLabel}</em>` : ''}${ret.map(r => `<em class="tag-ret">#${r.num} retired</em>`).join('')}</span></div>`;
    }).join('')}</div></div>`);

  // Finals the player played in as a listed star
  const finalsHtml = playerFinalsHtml(p);
  if (finalsHtml) C.finals = (finalsHtml);
  // Badges: career milestones with Bronze to Legendary levels
  const badgesHtml = playerBadgesHtml(p);
  if (badgesHtml) C.badges = (badgesHtml);

  // Career numbers (active players: per game only, totals come when they retire)
  if (hasStats || avgOnly) {
    const avg = k => { const v = perGame(p, k); return v === null ? '—' : v.toFixed(1); };
    // Active players' stats can lag behind the league: say which season they run to when they do
    const upTo = avgOnly ? (DB.currentUpdated || {}).stats : null, stale = upTo && DB.latestSeason && upTo < DB.latestSeason;
    C.stats = (`<div class="chart-card"><div class="card-head"><div class="chart-title">${icon('list')} Career Stats</div>${stale ? `<span class="muted">To ${seasonLabel(upTo)}</span>` : ''}</div>
      <div class="modal-section-title" style="border:0;margin:0 0 6px;padding:0;font-size:13px;color:var(--ink-3)">Per game</div>
      <div class="stat-grid">${[['PPG',avg('PTS')],['RPG',avg('REB')],['APG',avg('AST')],['SPG',avg('STL')],['BPG',avg('BLK')],['TOV',avg('TO')],['OREB',orebFmt(p)],['MPG',avg('MIN')],['GP/Season',gpSeason(p)],['FG%',pctFmt(p['FG%'])],['3P%',pctFmt(p['3P%'])],['FT%',pctFmt(p['FT%'])]].map(([l,v])=>{ const k = { PPG: 'PTS', RPG: 'REB', APG: 'AST', SPG: 'STL', BPG: 'BLK', MPG: 'MIN' }[l], pk = { 'FG%': 'FG%', '3P%': '3P%', 'FT%': 'FT%' }[l];
        const rk = l === 'GP/Season' ? careerRank(p, 'gpSeason', x => gpSeasonNum(x)) : l === 'OREB' ? careerRank(p, 'pgOREB', orebNum) : k ? careerRank(p, 'pg' + k, x => perGame(x, k)) : pk ? careerRank(p, pk, x => { const v = getNum(x[pk]); return v === -Infinity ? null : v; }) : null;
        return `<div class="stat-box avg-box"><div class="sv">${v}</div><div class="sl">${l}</div>${rankTag(rk)}</div>`; }).join('')}</div>
${avgOnly && getNum(p.PTS) === -Infinity ? '</div>' : `      <div class="modal-section-title" style="border:0;margin:16px 0 6px;padding:0;font-size:13px;color:var(--ink-3)">Totals</div>
      <div class="stat-grid">${[['Points',numFmt(p.PTS),'PTS'],['Rebounds',numFmt(p.REB),'REB'],['Assists',numFmt(p.AST),'AST'],['Steals',numFmt(p.STL),'STL'],['Blocks',numFmt(p.BLK),'BLK'],['Turnovers',numFmt(p.TO),'TO'],['Off. Rebounds',orebTotal(p),'OREB'],['Double-Dbl',numFmt(p.DD2),'DD2'],['Triple-Dbl',numFmt(p.TD3),'TD3'],['Minutes',numFmt(p.MIN),'MIN'],['Games',numFmt(p.GP),'GP'],['Seasons',numFmt(seasonsPlayed(p)),'Seasons'],
        ['FGM',numFmt(p.FGM),'FGM'],['3PM',numFmt(p['3PM']),'3PM'],['FTM',numFmt(p.FTM),'FTM'],['FGA',numFmt(p.FGA),'FGA'],['3PA',numFmt(p['3PA']),'3PA'],['FTA',numFmt(p.FTA),'FTA']]
        // An older workbook without DD2/TD3 for active players
        .map(([l, v, k]) => avgOnly && (k === 'DD2' || k === 'TD3') && getNum(p[k]) === -Infinity ? [l, 'TBC', k] : [l, v, k]).map(([l,v,k])=>{
        const r = ranks.find(x => x.key === k);
        return `<div class="stat-box${String(v).includes('/') ? ' wide' : ''}"><div class="sv">${v}</div><div class="sl">${l}</div>${rankTag(r ? r.rank : null)}</div>`; }).join('')}</div></div>`}`);
  } else {
    C.stats = (`<div class="chart-card"><p class="muted">Career stats appear once the player retires and is added to your All Players sheet. Active players are tracked by awards in the Current Player sheet.</p></div>`);
  }

  // Timeline
  const timeline = careerEvents(p.Player);
  if (timeline.length) C.timeline = (`<div class="chart-card"><div class="chart-title">${icon('calendar')} Career Timeline</div>
    <div class="tl-key">${[['ev-champ', 'Title'], ['ev-fmvp', 'Finals MVP'], ['ev-mvp', 'MVP'], ['ev-dpoy', 'DPOY'], ['ev-ru', 'Conference Title'], ['ev-nba1', 'All-NBA'], ['ev-stat', 'Stat leader'], ['ev-roy', 'Rookie']]
      .filter(([c]) => timeline.some(t => t.items.some(e => c === 'ev-nba1' ? /^ev-nba/.test(e.cls) : c === 'ev-roy' ? /^ev-(roy|rookie)$/.test(e.cls) : e.cls === c)))
      .map(([c, l]) => `<span class="tl-chip ${c}">${l}</span>`).join('')}</div>
    <div class="timeline">${timeline.map(t => `<div class="tl-row"><div class="tl-season">${seasonLink(t.yr)}</div>
      <div class="tl-items">${t.items.map(e => `<span class="tl-chip ${e.cls}"${e.tip ? ` title="${e.tip}"` : ''}>${e.cls === 'ev-champ' && e.label === 'Champion' ? icon('trophy','ic-champ') + ' ' : e.cls === 'ev-ru' ? icon('trophy','ic-silver') + ' ' : ''}${e.label}</span>`).join('')}</div></div>`).join('')}</div></div>`);

  // Similar players
  const sim = similarPlayers(p, 5);
  if (sim.length) C.similar = (`<div class="chart-card"><div class="chart-title">${icon('people')} Similar Players</div>
    <div class="sim-me"><b>${p.Player}</b><div class="sim-line">${one(perGame(p, 'PTS'))} PPG | ${one(perGame(p, 'REB'))} RPG | ${one(perGame(p, 'AST'))} APG</div>${Object.values(simStyle(p)).some(v => v !== null) ? `<div class="sim-line">${simLine(p)}</div>` : ''}</div>
    <div class="sim-grid">${sim.map(sp => `<div class="sim" role="button" tabindex="0" onclick="openPlayerModal('${jsArg(sp.p.Player)}')" onkeydown="if(event.key==='Enter')this.click()">
      <div class="sim-match">${sp.match}%</div><div class="sim-name">${sp.p.Player} ${posBadge(sp.p.Position)}</div>
      <div class="sim-line">${one(perGame(sp.p, 'PTS'))} PPG | ${one(perGame(sp.p, 'REB'))} RPG | ${one(perGame(sp.p, 'AST'))} APG</div>
      <div class="sim-line">${simLine(sp.p)}</div>
      <button class="card-link" onclick="event.stopPropagation();compareWith('${jsArg(p.Player)}','${jsArg(sp.p.Player)}')">Compare</button></div>`).join('')}</div></div>`);
  // Closest match, drawn as a percentile fingerprint
  if (sim.length) C.closest = (fingerprintHtml([p, sim[0].p], ['var(--p1)', 'var(--p2)'], { title: 'Closest Match', sub: `${p.Player} vs ${sim[0].p.Player}, a ${sim[0].match}% statistical match` }));

  C.pct = pctHtml; C.shelf = shelfHtml; C.legacy = legacyHtml;
  const grid = (m, sd) => `<div class="player-grid"><div>${m.filter(Boolean).join('')}</div><div>${sd.filter(Boolean).join('')}</div></div>`;
  const tabs = {
    home: grid([playerHomeLegacy(p), playerHomeBadges(p)], [C.shelf, sim.length ? playerHomeMatch(p, sim[0]) : '']),
    stats: (C.stats || '') + (C.adv || '') + grid([C.pct], [C.closest, C.similar]),
    career: (C.journey || '') + grid([C.timeline], [C.finals]),
    honors: (C.ranks || '') + grid([C.badges], [C.shelf, C.legacy]),
  };
  parts.push(playerHeroHtml(p));
  parts.push(Object.entries(tabs).map(([k, html]) => `<div class="tm-tab pl-tab" data-tab="${k}"${k === playerState.tab ? '' : ' hidden'}>${html || '<p class="muted">Nothing here yet.</p>'}</div>`).join(''));
  const pp = document.getElementById('playerPage');
  pp.innerHTML = parts.join('');
  finishPlayerHero(pp);
}
// ---------------------------------------------------------------------
// PLAYER HEADER AND TABS (same design as the team page, in his main team's colour)
// ---------------------------------------------------------------------
function playerRankAmong(p, get, pool) {
  const v = get(p); if (v === null || v === undefined || isNaN(v)) return null;
  const vals = pool.map(get).filter(x => x !== null && x !== undefined && !isNaN(x));
  const rk = vals.filter(x => x > v).length + 1, tie = vals.filter(x => x === v).length > 1;
  return { v, rk: (tie ? 'T-' : '') + ordinalRank(rk) };
}
function playerHeroHtml(p) {
  const n = k => { const v = getNum(p[k]); return v === -Infinity ? 0 : v; };
  const span = careerSpan(p.Season), active = isActive(p), hasStats = careerPlayers().includes(p);
  const nameParts = String(p.Player).split(' '), last = nameParts.length > 1 ? nameParts.pop() : '', first = nameParts.join(' ');
  const mt = mainTeam(p), team = mt.team, ctx = legacyContext();
  // Team journey: one box per stop, gold for a title there, silver for a conference title, rainbow ring for the main team
  const stops = playerTeams(p).map((t, i, arr) => {
    const ti = titlesWithTeam(p, t), cf = (ctx.ruRoles[p.Player] || []).filter(r => finalsTeams(r.yr).ru === t).length;
    const seen = arr.indexOf(t) !== i;   // a second spell with the same team: show the box again, counts only once
    const tip = `${t}${!seen && ti ? ` | ${ti} title${ti > 1 ? 's' : ''}` : ''}${!seen && cf ? ` | ${cf} conf. title${cf > 1 ? 's' : ''}` : ''}${t === team ? ' | main team' : ''}`;
    return `<button type="button" class="pl-stopbox${!seen && ti ? ' is-title' : !seen && cf ? ' is-conf' : ''}${t === team ? ' is-main' : ''}" title="${tip}" aria-label="${tip}" onclick="openTeamModal('${jsArg(t)}')">${teamLogo(t) || `<span>${teamCode(t)}</span>`}</button>`;
  }).join('');
  // Rows: per-game stats, his three biggest awards, his rankings
  const one = v => v === null || v === undefined || isNaN(v) ? '—' : v.toFixed(1);
  const statRow = hasStats || hasAvg(p) ? [['PPG', 'PTS'], ['RPG', 'REB'], ['APG', 'AST'], ['SPG', 'STL'], ['BPG', 'BLK']].map(([l, k]) => `<span><b>${one(perGame(p, k))}</b> ${l}</span>`).join('')
    // Active players have no career stats yet: seasons, teams, then the first three of the rest he has (skipping the awards row), badges last
    : null;
  // Up to four awards, in this order: MVP, titles, FMVP, DPOY, All-NBA, All-Defensive, All-Star, then ROTY, MIP, 6th Man
  const awards = [[n('MVP'), 'MVP'], [n('Champions'), n('Champions') === 1 ? 'Title' : 'Titles'], [n('FMVP'), 'FMVP'], [n('DPOY'), 'DPOY'],
    [n('All NBA Team'), 'All-NBA'], [n('1st D Team') + n('2nd D Team'), 'All-D'], [n('All Stars'), 'All-Star'],
    [isRoty(p) ? 1 : 0, 'ROTY'], [otherAward(p, 'MIP'), 'MIP'], [otherAward(p, '6th Man'), '6th Man']].filter(([v]) => v > 0).slice(0, 4);
  const statRowHtml = statRow !== null ? statRow : (() => {
    const shown = new Set(awards.map(([, l]) => l.replace(/s$/, '')));
    const statTitles = DB.statLeaders.filter(r => ['Pts', 'Reb', 'Ast', 'Stl', 'Blk'].some(k => r[k + 'Leader'] && resolvePlayer(r[k + 'Leader'], r.Season) === p)).length;
    const seasons = seasonsPlayed(p);
    return [['Seasons', seasons], ['Teams', new Set(playerTeams(p)).size], ['Finals', n('Finals App')], ['Stat titles', statTitles], ['1st Team', n('1st Team')],
      ['All-D', n('1st D Team') + n('2nd D Team')], ['Badges', playerBadges(p).length]]
      .filter(([l, v]) => v > 0 && !shown.has(l)).slice(0, 5).map(([l, v]) => `<span><b>${v}</b> ${v === 1 && /s$/.test(l) && l !== 'Finals' && l !== 'Badges' ? l.slice(0, -1) : v === 1 && l === 'Badges' ? 'Badge' : l}</span>`).join('');
  })();
  const top20 = DB.top20.find(x => x.Player === p.Player), posRank = (DB.positions[p.Position] || []).find(x => x.Player === p.Player), lr = legacyRankOf(p);
  // Career years from his first season's start to his last season's end, e.g. 1992–2011
  const years = span ? `${span[0] - 1}–${span[1] === Infinity || active ? 'now' : span[1]}` : (p.Season || '');
  // One line above the name: position | years | draft | seasons
  const d = draftInfo(p);
  const draft = !d ? '' : d.kind === 'undrafted' ? 'Undrafted' : d.kind === 'territorial' ? `${d.year} Territorial` : `${d.year}${d.league === 'ABA' ? ' ABA' : ''} ${d.round > 1 ? `R${d.round} ` : ''}#${d.pick ?? '?'} pick`;
  const kicker = [POS_NAMES[p.Position] || p.Position || 'Player', years, draft]
    .filter(Boolean).map(x => `<span>${x}</span>`).join('<i>|</i>');
  const color = team && TEAM_COLORS[team];
  return `<section class="tm-hero pl-hero" ${color ? `style="--tc:${color}"` : ''} data-team="${team || ''}">
    ${team ? `<div class="pl-bglogo${TEAM_LOGO_WHITE.has(team) ? ' tm-logo-white' : ''}" aria-hidden="true">${teamLogo(team, '', true)}</div>` : ''}
    <div class="pl-actions">${backButton('Back', 'playerBack()', true)}<button type="button" class="back-btn on-hero pl-cmp" onclick="compareWith('${jsArg(p.Player)}')" aria-label="Compare ${p.Player.replace(/"/g, '&quot;')}" title="Compare"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M17 4v16M3 8h8M13 16h8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>Compare</button></div>
    <div class="pl-top">
      <div class="tm-kicker pl-kicker">${kicker}</div>
      <h1 class="tm-name pl-name">${p.Player}</h1>
      ${(() => { const st = playerTypeName(p), sk = playerSkills(p); const t = playerTitle(p);
        return (st || t ? `<div class="pl-style">${st ? `<span class="pl-type">${st}</span>` : ''}${t ? `<button type="button" class="pl-title" aria-expanded="false" onclick="toggleTitleTip(this, event)">${icon('star')}${t}</button>` : ''}</div>` + (t ? `<div class="pl-tip" role="tooltip" hidden>${TITLE_MEANING[t]}</div>` : '') : '') + (sk.length ? `<div class="pl-skills">${sk.map(x => `<span>${x.label} <b>${'★'.repeat(x.stars)}</b></span>`).join('<i>|</i>')}</div>` : ''); })()}
      ${(() => { const eras = playerDecades(p).filter(x => x.era); return eras.length ? `<div class="pl-era">${icon('crown')} Face of an Era <span>| ${eras.map(x => x.decade).join(' & ')}</span></div>` : ''; })()}
      ${(() => { const h = hofStatus(p); return h.in ? `<div class="pl-era pl-hof">${icon('medal')} Hall of Fame <span>| ${h.cls ? `Class of ${h.cls}` : 'Inducted'}</span></div>`
        : h.active ? `<div class="pl-era pl-hof">${icon('medal')} Hall of Fame <span>| ${h.chance}%</span></div>` : ''; })()}
      ${stops ? `<div class="pl-stops" aria-label="Team journey">${stops}</div>` : ''}
    </div>
    <div class="pl-rows">
      <div class="pl-row pl-statrow">${statRowHtml}</div>
      ${awards.length ? `<div class="pl-row">${awards.map(([v, l]) => `<span><b>${v}</b> ${l}</span>`).join('<i>|</i>')}</div>` : ''}
      ${(() => { const cur = active ? (() => { const pool = DB.currentPlayers.map(x => resolvePlayer(x.Player) || x).filter(x => isActive(x)); const me = legacy(p).total; return pool.filter(x => legacy(x).total > me).length + 1; })() : null;
        const r = [lr ? `<b>#${lr}</b> Legacy` : '', cur ? `<b>#${cur}</b> Active` : '', posRank ? `<b>#${posRank.Rank}</b> ${p.Position}` : '', top20 ? `<b>#${top20.Rank}</b> All-Time` : ''].filter(Boolean);
        return r.length ? `<div class="pl-row pl-rankrow">${r.map(x => `<span>${x}</span>`).join('<i>|</i>')}</div>` : ''; })()}
    </div>
    <div class="tm-btns">${[['home', 'Home'], ['stats', 'Stats'], ['career', 'Career'], ['honors', 'Honors']].map(([k, l]) => `<button data-tab="${k}" class="${playerState.tab === k ? 'active' : ''}" onclick="setPlayerTab('${k}')">${l}</button>`).join('')}</div>
  </section>`;
}
// The name and the five stats each stay on one line: shrink the text until it fits
// Tapping a title opens a small box with what it means; a tap anywhere else closes it
function toggleTitleTip(btn, ev) {
  if (ev) ev.stopPropagation();
  const tip = btn.closest('.pl-top').querySelector('.pl-tip'); if (!tip) return;
  const open = tip.hidden;
  tip.hidden = !open; btn.setAttribute('aria-expanded', open);
  if (open) { const top = btn.closest('.pl-top').getBoundingClientRect(), r = btn.getBoundingClientRect();
    tip.style.top = (r.bottom - top.top + 8) + 'px'; tip.style.left = Math.max(0, Math.min(r.left - top.left, top.width - tip.offsetWidth)) + 'px'; }
}
document.addEventListener('click', () => document.querySelectorAll('.pl-tip:not([hidden])').forEach(t => { t.hidden = true; const b = t.closest('.pl-top').querySelector('.pl-title'); if (b) b.setAttribute('aria-expanded', 'false'); }));
function fitStatRow(root) {
  // Team journey on one row: boxes shrink (30 px at most) so every team fits
  const stops = root.querySelector('.pl-stops');
  if (stops) { const n = stops.children.length, gap = 7, w = stops.clientWidth; stops.style.setProperty('--box', Math.min(30, Math.floor((w - gap * (n - 1)) / n)) + 'px'); }
  // Stat labels stay on one line: shrink all five labels together until the widest fits its column
  const sr = root.querySelector('.pl-statrow');
  if (sr) { sr.style.removeProperty('--lbl'); const spans = [...sr.querySelectorAll('span')]; let size = 13;
    // A label must leave at least 8 px before the next column's line
    const tooWide = x => { const t = [...x.childNodes].find(c => c.nodeType === 3 && c.textContent.trim()); if (!t) return false;
      const r = document.createRange(); r.selectNodeContents(t); const pl = parseFloat(getComputedStyle(x).paddingLeft) || 0;
      return r.getBoundingClientRect().width > x.clientWidth - pl - 8; };
    for (let i = 0; i < 14 && spans.some(tooWide); i++) { size -= 0.5; sr.style.setProperty('--lbl', size + 'px'); } }
  root.querySelectorAll('.pl-name, .pl-kicker, .pl-skills, .pl-style').forEach(row => {
    row.style.fontSize = '';
    let size = parseFloat(getComputedStyle(row).fontSize);
    for (let i = 0; i < 60 && row.scrollWidth > row.clientWidth + 1 && size > 9; i++) { size -= 0.5; row.style.fontSize = size + 'px'; }
  });
}
addEventListener('resize', () => { const pp = document.getElementById('playerPage'); if (pp && pp.querySelector('.pl-statrow')) fitStatRow(pp); });
function finishPlayerHero(root) {
  const hero = root.querySelector('.pl-hero'); if (!hero) return;
  fitStatRow(root); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitStatRow(root));
  root.classList.remove('tm-themed'); ['--tc', '--ta-l', '--ta-d'].forEach(v => root.style.removeProperty(v));
  const team = hero.dataset.team; if (!team) return;
  if (TEAM_COLORS[team]) teamTheme(root, TEAM_COLORS[team]);
  else { const src = DB.logos && DB.logos[team], who = playerState.p; if (src) logoColor(src).then(c => { if (c && playerState.p === who) { hero.style.setProperty('--tc', c); teamTheme(root, c); } }); }
}
function setPlayerTab(tab) {
  queueBalance();
  playerState.tab = tab;
  const pp = document.getElementById('playerPage');
  pp.querySelectorAll('.pl-tab').forEach(el => el.hidden = el.dataset.tab !== tab);
  pp.querySelectorAll('.pl-hero .tm-btns button[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  hideBadgeTip && hideBadgeTip();
  const hero = pp.querySelector('.pl-hero');
  if (hero && scrollY > hero.offsetTop + hero.offsetHeight - 200) scrollTo({ top: hero.offsetTop + hero.offsetHeight - 160 });
}
const plMore = (tab, label) => `<button class="card-link th-more" onclick="setPlayerTab('${tab}')">${label} →</button>`;
// Home: short versions of each tab
function playerHomeLegacy(p) {
  const L = legacy(p), rk = legacyRankOf(p);
  const rows = LEGACY_PARTS.map(([k, label]) => ({ label, v: L.parts[k] })).filter(r => r.v > 0).sort((a, b) => b.v - a.v).slice(0, 8);
  return `<div class="chart-card"><div class="card-head"><div class="chart-title">${icon('chart')} Legacy</div>${plMore('honors', 'Full breakdown')}</div>
    <div class="legacy-total"><b>${Math.round(L.total).toLocaleString()}</b><span>points${rk ? ` | #${rk} of ${everyPlayer().length}` : ''}</span></div>
    ${rows.length ? `<div class="lg-parts">${rows.map((r, i) => `<div class="lg-part${i >= 3 ? ' fill-x' : ''}"${i >= 3 ? ' hidden' : ''}><span>${r.label}</span><span class="lg-track"><i style="width:${Math.max(2, r.v / rows[0].v * 100)}%"></i></span><b>${Math.round(r.v).toLocaleString()}</b></div>`).join('')}</div>` : ''}</div>`;
}
function playerHomeBadges(p) {
  const list = playerBadges(p); if (!list.length) return '';
  const top = [...list.filter(x => x.lv === 4), ...list.filter(x => x.lv === 5)];
  const counts = [4, 3, 2, 1, 5].map(lv => [lv, list.filter(x => x.lv === lv).length]).filter(([, c]) => c);
  return `<div class="chart-card bd-card"><div class="card-head"><div class="chart-title">${icon('star')} Badges <span class="muted">${list.length}</span></div>${plMore('honors', 'All badges')}</div>
    <div class="bd-counts">${counts.map(([lv, c]) => `<span class="bd-count ${tierClass(lv)}" title="${BADGE_TIERS[lv - 1]}"><i></i>${c}</span>`).join('')}</div>
    <div class="bd-chips">${top.length ? top.map(x => badgeChip(x.b, x.lv)).join('') : '<span class="muted">No Legendary or Grand badges yet.</span>'}</div></div>`;
}
// Shot diet and efficiency: true shooting, share of shots from three, free throws per shot
function simLine(p) { const s = simStyle(p), f = v => v === null ? '—' : v.toFixed(2).replace(/^0/, '');
  return `TS ${s.ts === null ? '—' : s.ts.toFixed(1) + '%'} | 3PAr ${f(s.tpr)} | FTr ${f(s.ftr)}`; }
// Points Mix: one bar, share of points from 2s, 3s and free throws
function pointsMixHtml(m) {
  if (!m) return '';
  const parts = [['two', '2PT'], ['three', '3PT'], ['ft', 'FT']], pc = v => Math.round(v * 100) + '%';
  return `<div class="pmix"><div class="pmix-head"><b>Points Mix</b><span>${parts.map(([k, l]) => `<em class="pm-${k}"><i></i>${l} ${pc(m[k])}</em>`).join('')}</span></div>
    <div class="pmix-bar">${parts.map(([k]) => m[k] > 0 ? `<i class="pm-${k}" style="width:${(m[k] * 100).toFixed(1)}%"></i>` : '').join('')}</div></div>`;
}
function playerHomeMatch(p, m) {
  return `<div class="chart-card"><div class="card-head"><div class="chart-title">${icon('people')} Closest Match</div>${plMore('stats', 'Stats')}</div>
    <div class="pl-match">${nameLink(m.p.Player)} ${posBadge(m.p.Position)} <b>${m.match}%</b></div>
    <p class="muted fx-note">The most similar career by the numbers.</p></div>`;
}
// Open Compare with one or two players already picked
function compareWith(a, b) {
  clearCompare();
  cmpSelect(1, a);
  if (b) cmpSelect(2, b);
  showSection('compare');
  renderCmpPick(); renderCompare();
  window.scrollTo(0, 0);
}

// =====================================================================
// COMPARE PLAYERS
// =====================================================================
let cmpPlayers = {1:null,2:null,3:null};
let cmpMode = 'avg', cmpEra = false;
const ALL_PLAYERS_LIST = () => [...DB.allPlayers,...DB.currentPlayers];
const cmpList = () => [1, 2, 3].map(n => cmpPlayers[n]).filter(Boolean);

function setCmpMode(m) {
  cmpMode = m;
  document.querySelectorAll('#cmpModeSeg button').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
  renderCompare();
}
function toggleCmpEra() {
  cmpEra = !cmpEra;
  const b = document.getElementById('cmpEraBtn'); b.classList.toggle('on', cmpEra); b.setAttribute('aria-pressed', cmpEra);
  renderCompare();
}
// Chosen players as chips, then one search box for the next empty spot
function renderCmpPick() {
  const el = document.getElementById('cmpPick'); if (!el) return;
  const free = [1, 2, 3].find(n => !cmpPlayers[n]);
  el.innerHTML = [1, 2, 3].filter(n => cmpPlayers[n]).map(n => `<span class="cmp-chip" style="--sw:var(--p${n})"><i></i>${cmpPlayers[n].Player}<button type="button" aria-label="Remove ${cmpPlayers[n].Player.replace(/"/g, '&quot;')}" onclick="cmpRemove(${n})">×</button></span>`).join('')
    + (free ? `<div class="cmp-add"><div class="search-wrap"><span class="icon">${icon('search')}</span><input type="text" id="cmpSearch" placeholder="${cmpList().length ? 'Add player' : 'Search player'}" autocomplete="off" oninput="cmpSuggest()" onkeydown="if(event.key==='Enter'){const o=document.querySelector('#cmpDropdown .cmp-option');if(o)o.onmousedown();}"></div><div id="cmpDropdown"></div></div>` : '');
}
function cmpSuggest() {
  const q = normName(document.getElementById('cmpSearch').value), dd = document.getElementById('cmpDropdown');
  if (!q) { dd.innerHTML = ''; return; }
  const chosen = cmpList(), score = n => { const nn = normName(n); return nn.startsWith(q) ? 0 : nn.split(' ').some(w => w.startsWith(q)) ? 1 : nn.includes(q) ? 2 : 9; };
  const matches = ALL_PLAYERS_LIST().filter(p => !chosen.includes(p)).map(p => ({ p, sc: score(p.Player || '') })).filter(x => x.sc < 9)
    .sort((a, b) => a.sc - b.sc || legacy(b.p).total - legacy(a.p).total).slice(0, 8).map(x => x.p);
  dd.innerHTML = matches.length ? `<div class="cmp-dropdown">${matches.map(p => `<div class="cmp-option" onmousedown="cmpSelect(0,'${jsArg(p.Player || '')}');return false;">${p.Player} <span class="muted">${p.Position || ''}</span></div>`).join('')}</div>` : '';
}
// n = 0 fills the first empty spot
function cmpSelect(n, name) {
  const p = ALL_PLAYERS_LIST().find(x => x.Player === name);
  if (!p) return;
  if (!n) n = [1, 2, 3].find(k => !cmpPlayers[k]); if (!n) return;
  cmpPlayers[n] = p;
  renderCmpPick(); renderCompare();
  const inp = document.getElementById('cmpSearch'); if (inp && cmpList().length < 2) inp.focus();
}
function cmpRemove(n) {
  cmpPlayers[n] = null;
  // Close the gap so colours stay in order
  const rest = cmpList(); cmpPlayers = { 1: rest[0] || null, 2: rest[1] || null, 3: rest[2] || null };
  renderCmpPick(); renderCompare();
}
function clearCompare() {
  cmpPlayers = { 1: null, 2: null, 3: null };
  renderCmpPick();
  const out = document.getElementById('cmpResult'); if (out) out.innerHTML = '';
}
// Era-adjusted: his number ÷ the average of players whose careers sat around his (every position,
// as in eraRatio) × the all-time average, so every era is put on one scale
function eraFactor(k, sig, p) {
  const mid = careerMid(p); if (mid === null) return null;
  const all = cached('cmpEraVals|' + k, () => everyPlayer().filter(hasAvg).map(x => ({ m: careerMid(x), v: sig(x) })).filter(x => x.m !== null && x.v !== null && x.v !== undefined && !isNaN(x.v)));
  if (!all.length) return null;
  const overall = cached('cmpEraAll|' + k, () => all.reduce((t, x) => t + x.v, 0) / all.length);
  const mean = cached('cmpEraMean|' + k + '|' + Math.round(mid), () => { const c = Math.round(mid), d = all.map(x => ({ v: x.v, d: Math.abs(x.m - c) })).sort((x, y) => x.d - y.d);
    let l = d.filter(x => x.d <= 10); if (l.length < 15) l = d.slice(0, 15); return l.reduce((t, x) => t + x.v, 0) / l.length; });
  return mean > 1e-9 ? overall / mean : null;
}
// Each row: value per player plus a bar showing that value's percentile among all
// players in the workbook; the leader of each row scores a point. low: fewer is better
function compareMetrics() {
  const num = key => p => { const v = getNum(p[key]); return v === -Infinity ? null : v; };
  const award = key => p => { const v = getNum(p[key]); return v === -Infinity ? 0 : v; };
  const era = (k, sig) => p => { const v = sig(p); if (v === null || v === undefined || isNaN(v) || !cmpEra) return v; const f = eraFactor(k, sig, p); return f === null ? null : v * f; };
  // A box-score stat in the chosen mode; the era factor always comes from the per-game number
  const stat = (key, pg) => p => {
    const g = pg(p); if (g === null || g === undefined) return null;
    const f = cmpEra && key !== 'MIN' ? eraFactor('pg' + key, pg, p) : 1; if (f === null) return null;
    if (cmpMode === 'total') { const gp = getNum(p.GP); return gp > 0 ? g * gp * f : null; }
    if (cmpMode === 'per36') { const m = perGame(p, 'MIN'); return m ? g * 36 / m * f : null; }
    return g * f;
  };
  const pg = k => p => perGame(p, k);
  const fmtStat = v => cmpMode === 'total' ? Math.round(v).toLocaleString() : v.toFixed(1);
  const int = v => Math.round(v).toLocaleString(), pc1 = v => v.toFixed(1) + '%', pc100 = v => (v * 100).toFixed(1) + '%';
  const L = {
    avg: ['PPG', 'RPG', 'APG', 'SPG', 'BPG', 'TOV', 'OREB', 'MPG'],
    per36: ['PTS / 36', 'REB / 36', 'AST / 36', 'STL / 36', 'BLK / 36', 'TOV / 36', 'OREB / 36'],
    total: ['Points', 'Rebounds', 'Assists', 'Steals', 'Blocks', 'Turnovers', 'Off. Rebounds', 'Minutes'],
  }[cmpMode];
  const keys = [['PTS', pg('PTS')], ['REB', pg('REB')], ['AST', pg('AST')], ['STL', pg('STL')], ['BLK', pg('BLK')], ['TO', pg('TO')], ['OREB', p => orebNum(p)], ['MIN', pg('MIN')]];
  const tsSig = p => advStats(p).ts, efgSig = p => advStats(p).efg, pct = key => p => num(key)(p);
  return [
    { header: { avg: 'Per game', total: 'Totals', per36: 'Per 36 minutes' }[cmpMode] + (cmpEra ? ' | era-adjusted' : '') },
    ...L.map((l, i) => ({ label: l, get: stat(...keys[i]), fmt: fmtStat, low: keys[i][0] === 'TO' })),
    { header: 'Career' },
    { label: 'Games', get: num('GP'), fmt: int }, { label: 'Seasons', get: p => seasonsPlayed(p) || null, fmt: int },
    { label: 'GP/Season', get: p => gpSeasonNum(p), fmt: v => v.toFixed(1) },
    { label: 'Double-Dbl', get: num('DD2'), fmt: int }, { label: 'Triple-Dbl', get: num('TD3'), fmt: int },
    { header: 'Shooting' + (cmpEra ? ' | era-adjusted' : '') },
    { label: 'FG%', get: era('fgp', pct('FG%')), fmt: pc1 }, { label: '3P%', get: era('tpp', pct('3P%')), fmt: pc1 }, { label: 'FT%', get: era('ftp', pct('FT%')), fmt: pc1 },
    { label: 'TS%', get: era('ts', tsSig), fmt: pc100 }, { label: 'eFG%', get: era('efg', efgSig), fmt: pc100 },
    { header: 'Impact' },
    { label: 'Game Score', get: p => advStats(p).gmsc, fmt: v => v.toFixed(1) },
    { label: 'Efficiency', get: p => advStats(p).eff, fmt: v => v.toFixed(1) },
    { label: 'Ast / TO', get: p => advStats(p).astTo, fmt: v => v.toFixed(2) },
    { header: 'Honors', awards: true },
    { label: 'Titles', get: award('Champions'), fmt: v => v, awards: true },
    { label: 'MVP', get: award('MVP'), fmt: v => v, awards: true },
    { label: 'Finals MVP', get: award('FMVP'), fmt: v => v, awards: true },
    { label: 'Finals App.', get: award('Finals App'), fmt: v => v, awards: true },
    { label: 'All-NBA', get: award('All NBA Team'), fmt: v => v, awards: true },
    { label: 'All-NBA 1st', get: award('1st Team'), fmt: v => v, awards: true },
    { label: 'All-Star', get: award('All Stars'), fmt: v => v, awards: true },
    { label: 'DPOY', get: award('DPOY'), fmt: v => v, awards: true },
    { label: 'All-Defensive', get: p => award('1st D Team')(p) + award('2nd D Team')(p), fmt: v => v, awards: true },
    { label: 'Badges', get: p => playerBadges(p).length, fmt: v => v, awards: true },
    { label: 'Gold+ badges', get: p => playerBadges(p).filter(x => x.lv === 3 || x.lv === 4).length, fmt: v => v, awards: true },
    { label: 'Grand badges', get: p => playerBadges(p).filter(x => x.lv === 5).length, fmt: v => v, awards: true },
    // Every part of the Legacy Score, in points (shown, not counted in categories led: Honors already counts them)
    { header: 'Legacy Score', awards: true },
    { label: 'Total', get: p => legacy(p).total, fmt: int, awards: true, noScore: true },
    // Parts grouped: season awards | Finals | team selections | All-Star | stat titles | production
    ...[[['mvp', 'dpoy', 'other'], 'Season awards'], [['fmvp', 'titles', 'finals'], 'Finals'], [['teams'], 'NBA Teams'], [['allStar'], 'All-Star'],
      [['statTitles'], 'Stat titles'], [['production'], 'Production']]
      .map(([ks, l]) => ({ label: l, get: p => ks.reduce((t, k) => t + (legacy(p).parts[k] || 0), 0), fmt: int, awards: true, noScore: true })),
    { header: 'Eras', awards: true },
    { label: 'All-Decade', get: p => playerDecades(p).length, fmt: v => v, awards: true },
    { label: 'Decade starter', get: p => playerDecades(p).filter(x => x.role === 'starter').length, fmt: v => v, awards: true },
    { label: 'Face of an Era', get: p => playerDecades(p).filter(x => x.era).length, fmt: v => v, awards: true },
  ];
}
// Finals where two of them met: who won
function cmpHeadToHead(players) {
  const out = [];
  players.forEach((a, i) => players.forEach((b, j) => { if (i >= j) return;
    const fa = finalsYears(a), fb = finalsYears(b);
    fa.won.filter(y => fb.lost.includes(y)).forEach(y => out.push({ y, w: i, l: j }));
    fb.won.filter(y => fa.lost.includes(y)).forEach(y => out.push({ y, w: j, l: i }));
  }));
  return out.sort((x, y) => x.y - y.y);
}
// =====================================================================
// AWARDS: every MVP, Finals MVP, DPOY and Rookie of the Year, with counts
// =====================================================================
let awardTab = 'MVP';
const AWARD_TABS = [['MVP', 'MVP'], ['FMVP', 'Finals MVP'], ['DPOY', 'DPOY'], ['ROY', 'Rookie of the Year']];
function setAwardTab(k) { awardTab = k; renderAwards(); }
function renderAwards() {
  document.getElementById('awardTabs').innerHTML = AWARD_TABS.map(([k, l]) => `<button class="${k === awardTab ? 'active' : ''}" onclick="setAwardTab('${k}')">${l}</button>`).join('');
  let list;
  const histKey = awardTab === 'ROY' ? 'ROTY' : awardTab;
  list = DB.history.filter(h => h[histKey] && h[histKey] !== '-').flatMap(h => coNames(h[histKey]).map((n, i, all) => ({ yr: Number(h.Season), name: n, key: playerKey(n, h.Season), team: all.length > 1 ? null : h[histKey + 'Team'] })))
    .filter(x => !isNaN(x.yr));
  let guessed = 0;
  if (awardTab === 'ROY') {
    // Players marked "o" in All Players for a season NBA History has no ROTY for: shown in their first season
    const have = new Set(list.map(x => x.yr)), named = new Set(list.map(x => x.key));
    everyPlayer().filter(p => /^o$/i.test(String(p.ROTY || '').trim()) && !named.has(p.Player)).forEach(p => {
      const yr = careerSpan(p.Season)?.[0];
      if (yr && !have.has(yr)) { list.push({ yr, name: p.Player, key: p.Player, guess: true }); guessed++; }
    });
  }
  list.sort((a, b) => a.yr - b.yr);
  const counts = {}, nth = list.map(x => (counts[x.key] = (counts[x.key] || 0) + 1));
  const label = AWARD_TABS.find(([k]) => k === awardTab)[1];
  const champOf = yr => finalsTeams(yr).champ;
  const rows = list.map((x, i) => ({ ...x, nth: nth[i] })).reverse().map(x => {
    const p = resolvePlayer(x.name, x.yr);
    const team = x.team || (awardTab === 'FMVP' ? champOf(x.yr) : null);
    return `<tr><td class="stick-1">${seasonLink(x.yr)}${x.guess ? '<span class="muted" title="Year not in NBA History; shown in the first season"> *</span>' : ''}</td><td>${nameLink(x.name, { season: x.yr })} ${p ? posBadge(p.Position) : ''}</td>
      <td class="nowrap">${team ? teamLink(team, teamCode(team)) : '<span class="muted">—</span>'}</td>
      ${awardTab === 'ROY' ? '' : `<td class="num">${x.nth > 1 ? `<b>${ordinal(x.nth)}</b>` : '1st'}</td>`}</tr>`;
  }).join('');
  const most = withRanks(Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).filter(([, c]) => c >= 2).slice(0, 15), ([, c]) => c);
  const span = list.length ? `${seasonLabel(list[0].yr)} to ${seasonLabel(list[list.length - 1].yr)}` : '';
  document.getElementById('awardsSub').textContent = `${list.length} ${awardTab === 'ROY' ? 'Rookies of the Year' : label + ' winners'} from NBA History${span ? ', ' + span : ''}`
    + (guessed ? ` | * ${guessed} from All Players, shown in the first season` : '');
  document.getElementById('awardsContent').innerHTML = `<div class="player-grid aw-grid">
    <div><div class="table-wrap stat-table"><table><thead><tr><th class="stick-1">Season</th><th>${label}</th><th>Team</th>${awardTab === 'ROY' ? '' : `<th class="num" title="Which win of the player's career">Win</th>`}</tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">No winners recorded.</td></tr>'}</tbody></table></div></div>
    <div>${(() => {
      // Which franchises its winners played for (from the logos beside each name in NBA History)
      const byTeam = {};
      list.forEach(x => { const t = x.team || (awardTab === 'FMVP' ? champOf(x.yr) : null); if (t) byTeam[t] = (byTeam[t] || 0) + 1; });
      const rows2 = withRanks(Object.entries(byTeam).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10), ([, c]) => c);
      return rows2.length ? `<div class="chart-card rb-card"><div class="chart-title">${icon('people')} ${label}s by Team</div>
        ${rows2.map(r => `<div class="rb-row"><span class="rb-rank">${r.rank}</span><span class="rb-main">${teamLink(r[0])}</span><span class="rb-val">${r[1]}</span></div>`).join('')}</div>` : '';
    })()}${most.length ? `<div class="chart-card rb-card"><div class="chart-title">${icon('trophy', 'ic-champ')} Most ${label}${awardTab === 'ROY' ? '' : 's'}</div>
      ${most.map(m => `<div class="rb-row"><span class="rb-rank">${m.rank}</span><span class="rb-main">${nameLink(m[0])}</span><span class="rb-val">${m[1]}</span></div>`).join('')}</div>` : ''}</div>
  </div>`;
}

// =====================================================================
// COMPARE TEAMS
// =====================================================================
function setCmpKind(kind) {
  document.querySelectorAll('.cmp-kind button').forEach(b => b.classList.toggle('active', b.dataset.kind === kind));
  document.getElementById('cmpPlayersUI').hidden = kind !== 'players';
  document.getElementById('cmpTeamsUI').hidden = kind !== 'teams';
  document.getElementById('cmpSub').textContent = kind === 'teams' ? 'Pick two or three franchises to compare side by side' : 'Pick two or three players to compare side by side';
  if (kind === 'teams') renderTeamCompare();
}
function populateTeamCompare() {
  const teams = DB.teams.filter(t => !t.defunct).sort((a, b) => (a.Rank || 99) - (b.Rank || 99)).map(t => t.Team);
  [1, 2, 3].forEach(n => {
    const el = document.getElementById('cmpTeam' + n), keep = el.value;
    el.innerHTML = (n === 3 ? '<option value="">None</option>' : '<option value="">Pick a team…</option>') + teams.map(t => `<option>${t}</option>`).join('');
    el.value = teams.includes(keep) ? keep : '';
  });
}
function teamCompareStats(team) {
  const t = DB.teams.find(x => x.Team === team);
  const fin = DB.history.map(h => ({ yr: Number(h.Season), ...finalsTeams(h.Season) })).filter(f => !isNaN(f.yr));
  const won = fin.filter(f => f.champ === team).length, lost = fin.filter(f => f.ru === team).length;
  const recs = Object.values(t.seasonRecords || {});
  const w = recs.reduce((a, r) => a + r.w, 0), l = recs.reduce((a, r) => a + r.l, 0);
  return { t, won, lost, w, l, seasons: recs.length, best: recs.length ? Math.max(...recs.map(r => r.w)) : null, sixty: recs.filter(r => r.w >= 60).length,
    retired: retiredForTeam(team).filter(r => r.type === 'Player').length, legend: franchiseLegends(team)[0], oneTeam: franchiseLegends(team).filter(x => x.oneTeam).length };
}
function renderTeamCompare() {
  const picks = [1, 2, 3].map(n => document.getElementById('cmpTeam' + n)?.value).map((v, i) => v ? { v, n: i + 1 } : null).filter(Boolean);
  const out = document.getElementById('cmpTeamResult');
  const uniq = picks.filter((p, i) => picks.findIndex(x => x.v === p.v) === i);
  if (uniq.length < 2) { out.innerHTML = '<p class="muted" style="padding:20px 0">Pick at least two teams to compare.</p>'; return; }
  const st = uniq.map(p => ({ ...p, s: teamCompareStats(p.v) }));
  const num = v => (v === null || v === undefined || isNaN(v)) ? null : Number(v);
  const metrics = [
    { header: 'Honors' },
    { label: 'Championships', get: s => num(s.t.Championship) },
    { label: 'Finals appearances (since 1979–80)', get: s => s.won + s.lost },
    { label: 'Finals wins', get: s => s.won, fmt: (v, s) => `${s.won}-${s.lost}` },
    { label: 'Conference titles', get: s => num(s.t['Conference Titles']) },
    { label: 'Division titles', get: s => num(s.t['Division Titles']) },
    { label: 'Playoff appearances', get: s => num(s.t.Playoffs) },
    { label: 'Glory Score', get: s => num(s.t['Glory Score']) },
    { header: `Regular season (Team Record)` },
    { label: 'Win %', get: s => s.seasons ? s.w / (s.w + s.l) : null, fmt: (v, s) => `${v.toFixed(3).replace(/^0/, '')} <span class="muted cmp-rec">(${s.w.toLocaleString()}-${s.l.toLocaleString()})</span>` },
    { label: 'Best season (wins)', get: s => s.best },
    { label: '60-win seasons', get: s => s.sixty },
    { label: 'Avg. wins, last 5 years', get: s => num(parseFloat(s.t['Avg. W Last 5Y'])), fmt: v => v.toFixed(1) },
    { label: 'Avg. wins, last 10 years', get: s => num(parseFloat(s.t['Avg. W Last 10Y'])), fmt: v => v.toFixed(1) },
    { header: 'Legends' },
    { label: 'Retired numbers', get: s => s.retired },
    { label: 'One-team careers', get: s => s.oneTeam },
  ];
  const colors = st.map(x => `var(--p${x.n})`), wins = st.map(() => 0);
  const rows = metrics.map(m => {
    if (m.header) return `<tr class="section-header"><td colspan="${st.length + 1}">${m.header}</td></tr>`;
    const vals = st.map(x => m.get(x.s)), valid = vals.filter(v => v !== null), best = valid.length ? Math.max(...valid) : null;
    const leaders = vals.map(v => v !== null && v === best && valid.filter(x => x === best).length === 1 && valid.length > 1);
    leaders.forEach((ld, i) => { if (ld) wins[i]++; });
    return `<tr><td>${m.label}</td>${st.map((x, i) => vals[i] === null ? '<td class="muted">—</td>'
      : `<td class="${leaders[i] ? 'cmp-best' : ''}"><span class="cmp-val">${m.fmt ? m.fmt(vals[i], x.s) : vals[i].toLocaleString()}</span></td>`).join('')}</tr>`;
  }).join('');
  // Head-to-head in the Finals
  const fin = DB.history.map(h => ({ yr: Number(h.Season), ...finalsTeams(h.Season) }));
  const h2h = [];
  for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) {
    const a = st[i].v, b = st[j].v, meet = fin.filter(f => (f.champ === a && f.ru === b) || (f.champ === b && f.ru === a)).sort((x, y) => y.yr - x.yr);
    if (meet.length) h2h.push(`<div class="rb-row"><span class="rb-rank"></span><span class="rb-main">${teamLink(a)} vs ${teamLink(b)}</span>
      <span class="rb-val">${meet.filter(f => f.champ === a).length}-${meet.filter(f => f.champ === b).length}</span>
      <span class="rb-sub">${meet.map(f => `<span class="nowrap">${teamLogo(f.champ)}${seasonLink(f.yr)}</span>`).join(' | ')}</span></div>`);
  }
  const top = Math.max(...wins);
  out.innerHTML = `<div class="cmp-board">${st.map((x, i) => `<div class="cmp-score${wins[i] === top && wins.filter(w => w === top).length === 1 ? ' lead' : ''}">
      <i class="cmp-swatch" style="background:${colors[i]}"></i><span class="cs-name">${teamLink(x.v)}</span><b>${wins[i]}</b><span class="cs-label">categories led</span></div>`).join('')}</div>
    <div style="overflow-x:auto;margin-top:8px"><table class="cmp-table cmp-teams cmp-n${st.length}"><thead><tr><th>Stat</th>${st.map((x, i) => `<th><div class="cmp-name" data-code="${teamCode(x.v)}"><i class="cmp-swatch" style="background:${colors[i]}"></i><span class="cmp-full">${teamLink(x.v)}</span><span class="cmp-short">${teamLink(x.v, shortTeam(x.v))}</span></div>
      <div class="cmp-sub">${x.s.t.Conference === 'EAST' ? 'East' : 'West'} | Est. ${x.s.t['Est. Date'] || '—'}${x.s.legend ? `<span class="cmp-legend"> | top legend ${nameLink(x.s.legend.p.Player)}</span><span class="cmp-legend-s">legend: ${nameLink(x.s.legend.p.Player, { label: x.s.legend.p.Player.split(' ').slice(-1)[0] })}</span>` : ''}</div></th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody></table></div>
    <div class="chart-card rb-card" style="margin-top:16px"><div class="chart-title">${icon('trophy', 'ic-champ')} Finals Meetings</div>
      ${h2h.length ? h2h.join('') : '<p class="muted">These teams have never met in the Finals.</p>'}</div>`;
}
function renderCompare() {
  const out = document.getElementById('cmpResult'); if (!out) return;
  const players = cmpList();
  if (players.length < 2) { out.innerHTML = ''; return; }
  const colors = [1,2,3].filter(n => cmpPlayers[n]).map(n => `var(--p${n})`);
  const wins = players.map(() => 0);
  const yrs = p => { const sp = careerSpan(p.Season); return sp ? `${sp[0] - 1}–${sp[1] === Infinity || isActive(p) ? 'now' : sp[1]}` : (p.Season || ''); };
  const rows = compareMetrics().map(m => {
    if (m.header) return `<tr class="section-header"><td colspan="${players.length + 1}">${m.header}</td></tr>`;
    const pool = m.awards ? everyPlayer() : careerPlayers();
    const vals = players.map(p => { const v = m.get(p); return v === null || v === undefined || isNaN(v) ? null : Number(v); });
    const valid = vals.filter(v => v !== null), best = valid.length ? (m.low ? Math.min(...valid) : Math.max(...valid)) : null;
    const leaders = vals.map(v => v !== null && v === best && valid.filter(x => x === best).length === 1 && valid.length > 1);
    if (!m.noScore) leaders.forEach((l, i) => { if (l) wins[i]++; });
    return `<tr><td>${m.label}</td>${players.map((p, i) => {
      if (vals[i] === null) return '<td class="muted">—</td>';
      let pc = percentile({ get: m.get }, p, pool); if (pc !== null && m.low) pc = 100 - pc;
      return `<td class="${leaders[i] ? 'cmp-best' : ''}"><div class="cmp-cell"><span class="cmp-val">${m.fmt(vals[i])}</span>
        <span class="cmp-bar"><i style="width:${pc === null ? 0 : Math.max(pc, 2)}%;background:${colors[i]}"></i></span></div></td>`;
    }).join('')}</tr>`;
  }).join('');
  const top = Math.max(...wins);
  // One header per player, side by side, in his main team's colour (like the player page)
  const board = `<div class="cmp-heads cmp-h${players.length}">${players.map((p, i) => {
    const team = mainTeam(p).team, c = team && TEAM_COLORS[team], n = k => { const v = getNum(p[k]); return v === -Infinity ? 0 : v; };
    const dec = playerDecades(p), face = dec.filter(x => x.era), b = playerBadges(p), leg = b.filter(x => x.lv === 4).length;
    const lead = wins[i] === top && wins.filter(w => w === top).length === 1, title = playerTitle(p), type = playerTypeName(p), lr = legacyRankOf(p);
    return `<div class="cmp-hero${lead ? ' lead' : ''}" style="${c ? `--tc:${c};` : ''}--sw:${colors[i]}">
      ${team ? `<div class="ch-logo${TEAM_LOGO_WHITE.has(team) ? ' tm-logo-white' : ''}">${teamLogo(team)}</div>` : ''}
      <div class="ch-kicker">${p.Position || ''}<i>|</i>${yrs(p)}${lr ? `<span class="ch-lr"><i>|</i>#${lr} Legacy</span>` : ''}</div>
      <div class="ch-name">${nameLink(p.Player)}</div>
      <div class="ch-style">${type ? `<span class="ch-type">${type.replace(/-/g, '\u2011')}</span>` : ''}${title ? `<span class="ch-title">${icon('star')}${title}</span>` : ''}</div>
      <div class="ch-era">${face.length ? `${icon('crown')}<span class="ch-long"><b>Face of an Era</b> | ${face.map(x => x.decade).join(' & ')}</span><span class="ch-short">${face.map(x => x.decade).join(' & ')} Era</span>` : dec.length ? `${icon('star')}<span class="ch-long"><b>All-Decade</b> | ${dec.length}×</span><span class="ch-short">All-Decade ${dec.length}×</span>` : '&nbsp;'}</div>
      <div class="ch-chips"><span><i class="ch-ic">${icon('trophy')}</i><b>${n('Champions')}</b><em> Titles</em></span><span><b>${n('MVP')}</b> MVP</span><span><i class="ch-ic">${icon('medal')}</i><b>${b.length}</b><em> Badges${leg ? ` | ${leg}★` : ''}</em></span></div>
      <div class="ch-score"><b>${wins[i]}</b> categories led</div></div>`;
  }).join('')}</div>`;
  const h2h = cmpHeadToHead(players), last = p => p.Player.split(' ').slice(-1)[0];
  const h2hCard = h2h.length ? `<div class="chart-card rb-card cmp-h2h"><div class="chart-title">${icon('trophy', 'ic-champ')} Head-to-Head <span class="muted">Finals</span></div>
    <div class="h2h-score">${players.map((p, i) => `<span style="--sw:${colors[i]}"><b>${h2h.filter(x => x.w === i).length}</b>${last(p)}</span>`).join('<i>|</i>')}</div>
    ${h2h.map(x => `<div class="rb-row"><span class="rb-rank"><i class="cmp-swatch" style="background:${colors[x.w]}"></i></span><span class="rb-main">${seasonLink(x.y)}</span><span class="rb-val rb-val-sm">${last(players[x.w])} def. ${last(players[x.l])}</span></div>`).join('')}</div>` : '';
  const head = `<thead><tr><th>Stat</th>${players.map((p, i) => `<th><div class="cmp-name"><i class="cmp-swatch" style="background:${colors[i]}"></i><span class="cmp-full">${nameLink(p.Player)}</span><span class="cmp-short">${nameLink(p.Player, { label: last(p) })}</span></div><div class="cmp-sub">${p.Position||''} | ${yrs(p)}</div></th>`).join('')}</tr></thead>`;
  out.innerHTML = `${board}${h2hCard}
    ${fingerprintHtml(players, colors, { title: 'Fingerprint', noNote: true })}
    <div style="overflow-x:auto;margin-top:8px"><table class="cmp-table cmp-n${players.length}">${head}<tbody>${rows}</tbody></table></div>`;
  // Long names shrink to stay on one line
  // (a play type shrinks to 10 px at most, then wraps rather than being cut)
  const fit = () => out.querySelectorAll('.ch-name, .ch-type, .ch-kicker, .ch-chips').forEach(el => { el.style.fontSize = ''; el.classList.remove('ch-wrap'); let size = parseFloat(getComputedStyle(el).fontSize);
    const min = el.classList.contains('ch-type') ? (players.length === 3 ? 10 : 12) : el.classList.contains('ch-name') ? 11 : 8;
    for (let i = 0; i < 40 && el.scrollWidth > el.clientWidth + 1 && size > min; i++) { size -= 0.5; el.style.fontSize = size + 'px'; }
    if (el.classList.contains('ch-type') && el.scrollWidth > el.clientWidth + 1) el.classList.add('ch-wrap'); });
  fit(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
}

// =====================================================================
// SEARCH FROM ANYWHERE (masthead button, or press "/")
// =====================================================================
let searchHits = [], searchSel = 0;
function openSearch() {
  if (!dataLoaded) return;
  const ov = document.getElementById('searchOverlay');
  ov.hidden = false;
  const input = document.getElementById('globalSearch');
  input.value = '';
  renderSearch();
  setTimeout(() => input.focus(), 30);
}
function closeSearch() { const ov = document.getElementById('searchOverlay'); if (ov) ov.hidden = true; }
function renderSearch() {
  const q = normName(document.getElementById('globalSearch').value);
  const box = document.getElementById('searchResults');
  if (!q) { searchHits = []; box.innerHTML = '<p class="muted search-tip">Type a player, team or season, e.g. "jordan", "lakers" or "2016".</p>'; return; }
  const score = name => { const nn = normName(name); return nn.startsWith(q) ? 0 : nn.split(' ').some(w => w.startsWith(q)) ? 1 : nn.includes(q) ? 2 : 9; };
  const players = everyPlayer().map(p => ({ p, sc: score(p.Player) })).filter(x => x.sc < 9)
    .sort((a, b) => a.sc - b.sc || legacy(b.p).total - legacy(a.p).total).slice(0, 8)
    .map(({ p }) => ({ kind: 'Player', label: p.Player, sub: `${POS_NAMES[p.Position] || ''}${p.Season ? ' | ' + p.Season : ''}${isActive(p) ? ' | Active' : ''}`, go: () => openPlayer(p) }));
  const teams = DB.teams.filter(t => !t.defunct && score(t.Team) < 9).slice(0, 5)
    .map(t => ({ kind: 'Team', label: t.Team, sub: `${t.Conference} | ${t.Championship || 0} titles`, go: () => { closeSearch(); openTeamModal(t.Team); } }));
  const yrs = allSeasonYears().filter(y => String(y).includes(q.replace(/\D/g, '')) && /\d/.test(q) || seasonLabel(y).replace(/\D/g, '').includes(q.replace(/\D/g, '')) && q.replace(/\D/g, '').length >= 2)
    .slice(0, 5).map(y => ({ kind: 'Season', label: seasonLabel(y), sub: (() => { const f = finalsTeams(y); return f.champ ? 'Champion: ' + f.champ : ''; })(), go: () => { closeSearch(); openSeason(y); } }));
  searchHits = [...players, ...teams, ...yrs];
  searchSel = 0;
  box.innerHTML = searchHits.length ? searchHits.map((h, i) => `<button class="search-hit${i === 0 ? ' sel' : ''}" onclick="pickSearch(${i})">
      <span class="sh-kind">${h.kind}</span><span class="sh-label">${h.label}</span><span class="sh-sub">${h.sub}</span></button>`).join('')
    : '<p class="muted search-tip">No matches.</p>';
}
function pickSearch(i) { const h = searchHits[i]; if (h) { closeSearch(); h.go(); } }
function searchKey(e) {
  if (e.key === 'Escape') { closeSearch(); return; }
  if (e.key === 'Enter') { e.preventDefault(); pickSearch(searchSel); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  searchSel = Math.max(0, Math.min(searchHits.length - 1, searchSel + (e.key === 'ArrowDown' ? 1 : -1)));
  document.querySelectorAll('.search-hit').forEach((b, i) => b.classList.toggle('sel', i === searchSel));
}
document.addEventListener('keydown', e => {
  if (e.key === '/' && dataLoaded && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) { e.preventDefault(); openSearch(); }
});
