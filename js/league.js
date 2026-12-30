// 2K17 NBA Stats Database · League History, standings, Home, What's New, Season Hub, Record Book, Stat Leaders, Active Players, All-NBA and Decade Teams.
// Loaded in order by index.html; all files share one global scope.

// =====================================================================
// HISTORY
// =====================================================================
let histState = { filtered: [], page: 1, perPage: 10, decade: '', sort: {col:'Season', dir:-1} };
function buildStandingsTable(teamsArr, season, champFull, ruFull, topN, showConf) {
  topN = topN || 8;
  showConf = showConf !== undefined ? showConf : true;
  const top = teamsArr.length > 0 ? teamsArr[0].seasonRecords[season] : null;
  const hist = top && top.hist;
  return teamsArr.map((t, i) => {
    const rec = t.seasonRecords[season];
    const isChamp = champFull && t.Team === champFull;
    const isRU = ruFull && t.Team === ruFull;
    // Older seasons: shade only teams the sheet marks as playoff teams, and no cut line
    const madePlayoffs = hist ? rec.playoffs === true : (i + 1) <= topN;
    const pct = (rec.w / Math.max(rec.w + rec.l, 1)).toFixed(3).replace(/^0/, '');
    const gb = i === 0 ? '—' : (((top.w - rec.w) + (rec.l - top.l)) / 2).toFixed(1).replace('.0', '');
    const rowCls = [isChamp ? 'row-champ' : isRU ? 'row-ru' : madePlayoffs ? 'row-playoff' : '', !hist && i + 1 === topN ? 'cut' : ''].join(' ');
    return `<tr class="${rowCls}">
      <td class="st-rank">${i + 1}</td>
      <td class="st-team">${teamLink(t.Team, rec.label || t.Team)}</td>
      ${showConf ? `<td><span class="conf-badge">${rec.conf || t.Conference}</span></td>` : ''}
      <td class="num ${recClass(rec.w, rec.l)}">${rec.w}-${rec.l}</td>
      <td class="num st-pct">${pct}</td>
      <td class="num">${gb}</td>
      <td>${resultMark(isChamp, isRU, false)}</td>
    </tr>`;
  }).join('');
}

function standingsHead(showConf) {
  return `<thead><tr><th>#</th><th>Team</th>${showConf ? '<th>Conf</th>' : ''}<th class="num">W-L</th><th class="num st-pct">Win%</th><th class="num">GB</th><th class="st-mark"></th></tr></thead>`;
}
// East and West tables side by side (stacked on phones); '' if the season has no team records
function splitStandingsHtml(season) {
  const { champ, ru } = finalsTeams(season);
  const confOf = t => t.seasonRecords[season].conf || t.Conference;
  const playing = DB.teams.filter(t => t.seasonRecords?.[season]);
  const confs = ['EAST', 'WEST', 'CENTRAL'].filter(c => playing.some(t => confOf(t) === c));
  if (!confs.length) return '';
  const hist = playing.some(t => t.seasonRecords[season].hist);
  const block = c => { const teams = playing.filter(t => confOf(t) === c).sort((a,b) => b.seasonRecords[season].rawW - a.seasonRecords[season].rawW);
    return `<div>
      <div class="conf-title">${confTitle(c, season)}</div>
      <div style="overflow-x:auto"><table class="standings-table">${standingsHead(false)}<tbody>${buildStandingsTable(teams,season,champ,ru,8,false)}</tbody></table></div>
    </div>`; };
  return `<div class="split-standings${confs.length > 2 ? ' three' : ''}">${confs.map(block).join('')}</div>`;
}
// Season Hub standings: both conferences side by side, one conference, or the whole league
let seasonStandView = 'ALL';
function seasonStandViews(season) {
  const confs = ['EAST', 'WEST', 'CENTRAL'].filter(c => DB.teams.some(t => t.seasonRecords?.[season] && (t.seasonRecords[season].conf || t.Conference) === c));
  return [['ALL', 'League'], ...confs.map(c => [c, c[0] + c.slice(1).toLowerCase()])];
}
function seasonStandingsHtml(season, view) {
  if (view === 'BOTH') return splitStandingsHtml(season);
  const { champ, ru } = finalsTeams(season);
  const confOf = t => t.seasonRecords[season].conf || t.Conference;
  const teams = DB.teams.filter(t => t.seasonRecords?.[season] && (view === 'ALL' || confOf(t) === view)).sort((a, b) => b.seasonRecords[season].rawW - a.seasonRecords[season].rawW);
  const all = view === 'ALL';
  return `${all ? '' : `<div class="conf-title">${confTitle(view, season)}</div>`}<div style="overflow-x:auto"><table class="standings-table">${standingsHead(all)}<tbody>${buildStandingsTable(teams, season, champ, ru, all ? 16 : 8, all)}</tbody></table></div>`;
}
function setSeasonStand(view, season) {
  seasonStandView = view;
  document.getElementById('seasonStand').innerHTML = seasonStandingsHtml(season, view);
  document.querySelectorAll('.stand-seg button').forEach(b => b.classList.toggle('active', b.dataset.k === view));
}
function filterHistory() {
  histDecadeOptions();
  const q = document.getElementById('histSearch').value.toLowerCase();
  const dec = histState.decade;
  histState.filtered = DB.history.filter(h => (!dec || Math.floor(Number(h.Season) / 10) * 10 === Number(dec)) && (
    !q || String(h.Season).includes(q) ||
    ['MVP','FMVP','Finals'].some(k => String(h[k]||'').toLowerCase().includes(q)) ||
    fullTeamName(extractChampTeam(h.Finals||'')).toLowerCase().includes(q)));
  histState.page = 1;
  // Empty search and no decade: the season page; otherwise the list of matching seasons
  const searching = !!(q || dec);
  document.getElementById('histResults').hidden = !searching;
  document.getElementById('seasonBrowse').hidden = searching;
  renderHistory();
}
function clearHistSearch() {
  const i = document.getElementById('histSearch'); if (i) i.value = '';
  histState.decade = ''; filterHistory();
}
function sortHist(col) {
  toggleSortState('hist', col);
  histState.page = 1;
  renderHistory();
}
function renderHistory() {
  const { filtered, page, perPage } = histState;
  const s = sortStates.hist || {col:'Season',dir:-1};
  const sorted = [...filtered].sort((a,b) => (getNum(a[s.col])-getNum(b[s.col]))*s.dir || String(a[s.col]||'').localeCompare(String(b[s.col]||''))*s.dir);
  const slice = sorted.slice((page-1)*perPage, page*perPage);
  // One line per season; the full details live in Season Hub, which a tap opens
  const who = (name, team, yr) => (!name || name === '-') ? '<span class="muted">—</span>' : `${team ? teamLogo(team) : ''}${nameLink(name, { season: yr })}`;
  document.getElementById('histBody').innerHTML = slice.map(h => {
    const champAbbr = extractChampTeam(h.Finals || '');
    return `<tr class="hist-row" onclick="openSeason(${Number(h.Season)})">
      <td class="stick-1">${seasonLink(h.Season, seasonLabel(h.Season))}</td>
      <td><span class="hist-champion">${champAbbr ? icon('trophy', 'ic-champ') + ' ' + teamIn(fullTeamName(champAbbr), h.Season) : '<span class="muted">—</span>'}</span></td>
      <td class="muted nowrap">${h.Finals || '—'}</td>
      <td class="nowrap">${who(h.MVP, h.MVPTeam, h.Season)}</td>
      <td class="nowrap">${who(h.FMVP, h.FMVPTeam, h.Season)}</td>
    </tr>`;
  }).join('');
  // Phones: two short lines per season
  document.getElementById('histCards').innerHTML = slice.map(h => {
    const champAbbr = extractChampTeam(h.Finals || '');
    const aw = [['MVP', h.MVP, h.MVPTeam], ['FMVP', h.FMVP, h.FMVPTeam]].filter(([, n]) => n && n !== '-');
    return `<div class="hrow" role="button" tabindex="0" onclick="openSeason(${Number(h.Season)})" onkeydown="if(event.key==='Enter')this.click()">
      <div class="hr-top"><span class="hr-season">${seasonLabel(h.Season)}</span>
        <span class="hr-champ">${champAbbr ? `${teamLogo(fullTeamName(champAbbr))}${fullTeamName(champAbbr)}` : '<span class="muted">Not decided</span>'}</span>
        <span class="hr-score">${h.Finals ? String(h.Finals).replace(/^\S+\s+/, '').replace(/\s+\S+$/, '') : ''}</span></div>
      ${aw.length ? `<div class="hr-aw">${aw.map(([l, n, t]) => `<span><em>${l}</em> ${t ? teamLogo(t) : ''}${String(n)}</span>`).join('')}</div>` : ''}
    </div>`;
  }).join('');
  renderPag('histPag', filtered.length, perPage, page, 'goHistPage');
}
function goHistPage(p) {
  histState.page = p; renderHistory();
  const t = document.querySelector('#historyView .toolbar'); if (t && t.getBoundingClientRect().top < 0) scrollTo({ top: scrollY + t.getBoundingClientRect().top - 140 });
}
function setHistDecade(d) { histState.decade = d; filterHistory(); }
// Decade picker: every decade the NBA History sheet covers, newest first
function histDecadeOptions() {
  const decs = [...new Set(DB.history.map(h => Math.floor(Number(h.Season) / 10) * 10).filter(Number.isFinite))].sort((a, b) => b - a);
  const el = document.getElementById('histDecade'); if (!el) return;
  el.innerHTML = `<option value="">All decades</option>` + decs.map(d => `<option value="${d}"${String(d) === String(histState.decade) ? ' selected' : ''}>${d}s</option>`).join('');
}

// =====================================================================
// SEASON STANDINGS (shared by team popup, season page and record book)
// =====================================================================
let standingsCache = {};
// Every team's record and ranks for one season; [] if Team Record has no column for it.
// Playoffs = top 8 in conference (the 2K17 format; the sheet doesn't store it).
// Older seasons (Team History) carry their own conference and playoff note; playoffs there are
// only known when the sheet says so (null otherwise), since formats changed many times.
// Nickname for tight spots next to a logo: "Minnesota Timberwolves" -> "Timberwolves"
const shortTeam = name => { const s = String(name || ''); const m = s.match(/(Trail Blazers|Red Sox)$/); return m ? m[1] : s.split(' ').pop(); };
function teamShortIn(team, yr) { const t = DB.teams.find(x => x.Team === team), era = t && t.seasonRecords?.[yr]?.label; return teamLink(team, shortTeam(era || team)); }
// Team with the biggest jump in wins from the season before (by win %, so shorter seasons compare fairly)
function mostImproved(yr) {
  const prev = Object.fromEntries(seasonStandings(yr - 1).map(r => [r.team, r]));
  const pct = r => r.w / Math.max(1, r.w + r.l);
  return seasonStandings(yr).filter(r => prev[r.team]).map(r => ({ ...r, prev: prev[r.team], gain: Math.round((pct(r) - pct(prev[r.team])) * 82) }))
    .filter(r => r.gain > 0).sort((a, b) => b.gain - a.gain || b.w - a.w)[0] || null;
}
function seasonStandings(yr) {
  if (standingsCache[yr]) return standingsCache[yr];
  const teams = DB.teams.filter(t => t.seasonRecords?.[yr]);
  const rows = teams.map(t => { const rec = t.seasonRecords[yr];
    return { team: t.Team, label: rec.label || '', conf: rec.conf || t.Conference, w: rec.w, l: rec.l, raw: rec.rawW, hist: !!rec.hist, histPlayoffs: rec.playoffs }; });
  [...rows].sort((a,b) => b.raw - a.raw).forEach((r, i) => r.leagueRk = i + 1);
  [...new Set(rows.map(r => r.conf))].forEach(c => rows.filter(r => r.conf === c).sort((a,b) => b.raw - a.raw).forEach((r, i) => r.confRk = i + 1));
  rows.forEach(r => r.playoffs = r.hist ? r.histPlayoffs : r.confRk <= 8);
  return (standingsCache[yr] = rows);
}
const CONF_NAMES = { EAST: 'East', WEST: 'West', CENTRAL: 'Central' };
const confName = c => CONF_NAMES[c] || c;
// Before 1970-71 the NBA had divisions where it now has conferences
const confTitle = (c, season) => ({ EAST: 'Eastern', WEST: 'Western', CENTRAL: 'Central' }[c] || c) + (Number(season) < 1971 ? ' Division' : ' Conference');
// Seasons that have team records, oldest first
function standingsSeasons() {
  const yrs = new Set();
  DB.teams.forEach(t => Object.keys(t.seasonRecords || {}).forEach(y => yrs.add(Number(y))));
  return [...yrs].sort((a,b) => a - b);
}
// A team as it was called in that season (Minneapolis Lakers in 1950), linking to today's franchise
function teamIn(team, yr, label) {
  const t = team && DB.teams.find(x => x.Team === team), era = t && t.seasonRecords?.[yr]?.label;
  return teamLink(team, label || era || undefined);
}
function seasonLink(yr, label) {
  return `<span class="season-link" onclick="event.stopPropagation();openSeason(${Number(yr)})">${label || seasonLabel(yr)}</span>`;
}

// =====================================================================
// HOME: the latest season at a glance
// =====================================================================
let homeHighlights = [];
const icon = (id, cls) => `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
// Winning record: more wins than losses (old seasons weren't always 82 games)
function recClass(w, l) { return (l === undefined ? w >= 41 : w >= l) ? 'rec-win' : 'rec-loss'; }
// Trophy for the champion, silver trophy for the Finals loser, each with a text label for screen readers
function resultMark(isChamp, isRU, withText) {
  if (isChamp) return `<span class="result-mark" title="Champion">${icon('trophy', 'ic-champ')}${withText ? ' Champion' : '<span class="sr">Champion</span>'}</span>`;
  if (isRU) return `<span class="result-mark" title="Lost in Finals">${icon('trophy', 'ic-silver')}${withText ? ' Lost in Finals' : '<span class="sr">Lost in Finals</span>'}</span>`;
  return '';
}
// Recently opened players and teams, for the Home shortcuts
const RECENT_KEY = 'nba2k17-recent';
function noteRecent(kind, name) {
  if (!name) return;
  const list = (readJSON(RECENT_KEY) || []).filter(x => !(x.k === kind && x.n === name));
  list.unshift({ k: kind, n: name }); writeJSON(RECENT_KEY, list.slice(0, 8));
}
function recentHtml() {
  const list = (readJSON(RECENT_KEY) || []).filter(x => x.k === 'team' ? DB.teams.some(t => t.Team === x.n) : resolvePlayer(x.n)).slice(0, 6);
  return list.length ? `<div class="hm-recent"><span class="muted">Recent</span>${list.map(x => x.k === 'team'
    ? `<button class="hm-chip" onclick="openTeamModal('${jsArg(x.n)}')">${teamLogo(x.n)}${shortTeam(x.n)}</button>`
    : `<button class="hm-chip" onclick="openPlayer(resolvePlayer('${jsArg(x.n)}'))">${x.n}</button>`).join('')}</div>` : '';
}
// Home: the latest season in one slim strip in the leading team's colours; tap for the season page
function seasonBannerHtml(yr) {
  const { champ } = finalsTeams(yr), st = seasonStandings(yr), best = [...st].sort((a, b) => b.raw - a.raw)[0];
  const lead = champ || best?.team, row = st.find(r => r.team === lead), color = lead && TEAM_COLORS[lead], era = seasonEra(yr);
  return `<button type="button" class="hm-banner" ${color ? `style="--tc:${color}"` : ''} onclick="openSeason(${yr})">
    ${lead ? `<span class="hb-logo${TEAM_LOGO_WHITE.has(lead) ? ' tm-logo-white' : ''}">${teamLogo(lead, '', true)}</span>` : ''}
    <span class="hb-txt"><span class="hb-k">${seasonLabel(yr)} | ${champ ? 'Champions' : lead ? 'Best record' : 'Latest season'}${row ? ` ${row.w}-${row.l}` : ''}</span>
      <span class="hb-name">${lead ? shortTeam(DB.teams.find(t => t.Team === lead)?.seasonRecords?.[yr]?.label || lead) : 'Season'}</span>
      ${era ? `<span class="hb-era">${icon('crown')} The ${era.name} Era | ${era.decade}</span>` : ''}</span>
    <span class="hb-go">Season ›</span></button>`;
}
// One season's champion in his colours, laid out like the team page. Home shows the short version;
// the season page adds every award. No champion yet: the best record leads instead.
// Season page: the Finals as a split banner, champion on the left, runner-up on the right, series score between
function finalsBannerHtml(yr) {
  let { champ, ru } = finalsTeams(yr), open = false;
  // No Finals yet: the best team in each conference, side by side, with "Finals TBD" between
  if (!champ || !ru) {
    const st = seasonStandings(yr), top = c => st.filter(r => r.conf === c).sort((a, b) => b.raw - a.raw)[0];
    const e = top('EAST'), w = top('WEST'); if (!e || !w) return '';
    [champ, ru] = e.raw >= w.raw ? [e.team, w.team] : [w.team, e.team]; open = true;
  }
  const stRow = t => seasonStandings(yr).find(r => r.team === t);
  const h = DB.history.find(x => Number(x.Season) === yr) || {}, score = finalsScore(h);
  const label = t => DB.teams.find(x => x.Team === t)?.seasonRecords?.[yr]?.label || t;
  // Both colours are darkened if needed so the white names and codes stay readable
  const rgbOf = h => { const m = String(h || '').match(/[0-9a-f]{6}/i); return m ? [0, 2, 4].map(i => parseInt(m[0].slice(i, i + 2), 16)) : null; };
  // Alike: both very dark, both grey, or close in hue and brightness
  const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l]; const sat = d / (1 - Math.abs(2 * l - 1)); const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, sat, l]; };
  const alike = (a, b) => { if (!a || !b) return false; const [h1, s1, l1] = hsl(a), [h2, s2, l2] = hsl(b), dh = Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2));
    return (l1 < 0.2 && l2 < 0.2) || (s1 < 0.15 && s2 < 0.15) || (dh < 30 && Math.abs(l1 - l2) < 0.25 && s1 >= 0.15 && s2 >= 0.15); };
  const cRgb = rgbOf(TEAM_COLORS[champ]); let rRgb = rgbOf(TEAM_COLORS[ru]);
  // Alike colours keep the real team colours; a white edge on the diagonal and a dimmer runner-up keep them apart
  const same = alike(cRgb, rRgb);
  const col = { [champ]: cRgb ? readableTeamColor(cRgb) : 'var(--hero)', [ru]: rRgb ? readableTeamColor(rRgb) : 'var(--hero)' };
  const side = (t, cls) => `<div class="fb-side ${cls}" style="--c:${col[t]}">
      <span class="fb-code" aria-hidden="true">${teamCode(t)}</span>
      <button type="button" class="fb-team${TEAM_LOGO_WHITE.has(t) ? ' tm-logo-white' : ''}" onclick="openTeamModal('${jsArg(t)}')">${teamLogo(t, 'fb-logo', true)}
        <span class="fb-city">${label(t).slice(0, label(t).length - shortTeam(label(t)).length).trim()}</span><span class="fb-name">${shortTeam(label(t))}</span>
        ${stRow(t) ? `<span class="fb-seed">${stRow(t).conf && stRow(t).confRk ? `${confName(stRow(t).conf)} #${stRow(t).confRk} | ` : ''}${stRow(t).w}-${stRow(t).l}</span>` : ''}</button></div>`;
  // Both names at one size, small enough for the longer one to stay on one line
  const nameLen = Math.max(...[champ, ru].map(t => shortTeam(label(t)).length)), cityLen = Math.max(...[champ, ru].map(t => label(t).length - shortTeam(label(t)).length));
  const fit = `--fbn:${Math.min(1, 11 / Math.max(11, nameLen)).toFixed(3)};--fbc:${Math.min(1, 12 / Math.max(12, cityLen)).toFixed(3)}`;
  return `<div class="fb${same ? ' fb-alike' : ''}${open ? ' fb-open' : ''}" style="${fit}" aria-label="${open ? `${seasonLabel(yr)}: Finals not decided yet; ${label(champ)} and ${label(ru)} lead their conferences` : `${seasonLabel(yr)} Finals: ${label(champ)} beat ${label(ru)}${score ? ' ' + score : ''}`}">
    ${side(champ, 'fb-champ')}<div class="fb-edge" aria-hidden="true"></div>${side(ru, 'fb-ru')}
    ${open ? '<div class="fb-score fb-tbd"><small>Finals</small><b>TBD</b></div>' : score ? `<div class="fb-score"><small>Finals</small><b>${score}</b></div>` : ''}</div>`;
}
// Finals banner logos: wide logos (Lakers, Thunder) get less height, so both logos look about the same size
function evenFbLogos(root) {
  root.querySelectorAll('.fb-logo').forEach(img => {
    const set = () => { if (!img.naturalWidth) return; const r = img.naturalWidth / img.naturalHeight; img.style.setProperty('--fbr', (1 / Math.sqrt(Math.max(1, r))).toFixed(3)); };
    if (img.complete) set(); else img.addEventListener('load', set, { once: true });
  });
}
function seasonHeroHtml(yr, full) {
  const h = DB.history.find(x => Number(x.Season) === yr) || {};
  const { champ, ru } = finalsTeams(yr), st = seasonStandings(yr), champRow = st.find(r => r.team === champ);
  const best = [...st].sort((a, b) => b.raw - a.raw)[0], score = finalsScore(h);
  const lead = champ || best?.team, leadRow = champ ? champRow : best, color = lead && TEAM_COLORS[lead];
  const tName = lead ? (DB.teams.find(t => t.Team === lead)?.seasonRecords?.[yr]?.label || lead) : '';
  const nick = shortTeam(tName), city = tName.slice(0, tName.length - nick.length).trim(), era = seasonEra(yr);
  const has = v => v && v !== '-', who = v => nameLink(v, { season: yr });
  const aw = (label, v, extra) => v ? `<div class="hm-aw"><span class="tm-k">${label}</span><b>${v}</b>${extra ? `<span class="hm-x">${extra}</span>` : ''}</div>` : '';
  const mi = full && mostImproved(yr);
  const awards = full ? `<div class="hm-awards">
      ${aw('Finals MVP', has(h.FMVP) && (h.FMVPTeam ? teamLogo(h.FMVPTeam) : '') + who(h.FMVP))}${aw('MVP', has(h.MVP) && (h.MVPTeam ? teamLogo(h.MVPTeam) : '') + who(h.MVP))}
      ${aw('DPOY', has(h.DPOY) && (h.DPOYTeam ? teamLogo(h.DPOYTeam) : '') + who(h.DPOY))}${aw('ROTY', has(h.ROTY) && (h.ROTYTeam ? teamLogo(h.ROTYTeam) : '') + who(h.ROTY))}
      ${best && champ ? aw('Best record', teamShortIn(best.team, yr), `${best.w}-${best.l}`) : ''}
      ${mi ? aw('Most improved', teamShortIn(mi.team, yr), `${mi.prev.w}-${mi.prev.l} → ${mi.w}-${mi.l} | +${mi.gain} wins`) : ''}
    </div>`
    // Home: the awards in one short row
    : `<div class="hm-awrow">${[['Finals MVP', h.FMVP], ['MVP', h.MVP], ['DPOY', h.DPOY], ['ROTY', h.ROTY]].filter(([, v]) => has(v)).map(([l, v]) => `<span><em>${l}</em> ${who(v)}</span>`).join('<i>|</i>')}</div>`;
  const banner = full ? finalsBannerHtml(yr) : '';
  return `<section class="tm-hero hm-hero${full ? ' hm-full' : ''}${banner ? ' has-fb' : ''}" ${color ? `style="--tc:${color}"` : ''}>
    ${banner}
    <div class="tm-top">
      <div class="tm-id"><div class="tm-kicker hm-kicker">${icon('trophy')}${banner
          // Under the Finals banner: Champions | team | record (the season is in the picker above)
          ? `<span>${champ ? 'Champions' : 'Best record'}</span><i>|</i><span>${tName}</span>${leadRow ? `<i>|</i><span>${leadRow.w}-${leadRow.l}</span>` : ''}`
          : `<span>${seasonLabel(yr)} ${champ ? 'Champions' : lead ? 'Best record' : 'Season'}</span>${leadRow ? `<i>|</i><span>${leadRow.w}-${leadRow.l}</span>` : ''}`}</div>
        <h1 class="tm-name">${lead ? `<span class="hm-team" onclick="openTeamModal('${jsArg(lead)}')">${city ? `<span>${city}</span> ` : ''}<span>${nick}</span></span>` : 'Champion not recorded'}</h1>
        <div class="hm-sub">${ru ? `Beat ${teamIn(ru, yr)} ${score} in the Finals` : 'Finals not recorded yet'}${full ? '' : ` | ${seasonLink(yr, 'Season recap')}`}</div>
        ${era ? `<div class="tm-era"><div class="pl-era">${icon('crown')}<b>The ${era.player ? nameLink(era.player.Player, { label: era.name }) : era.name} Era</b><span>| ${era.decade}</span></div></div>` : ''}
      </div>
      ${lead ? `<div class="tm-logo${TEAM_LOGO_WHITE.has(lead) ? ' tm-logo-white' : ''}">${teamLogo(lead, 'tm-logo-img', true)}</div>` : ''}
    </div>
    ${awards}
  </section>`;
}
// Decade leaders: the workbook's decade Glory Score (Achievement Summary (Decade) tab):
// MVP 2 (on top of the 1st Team he is always on), All-NBA 1st 3, 2nd 2, 3rd 1
const RACE_PTS = { MVP: 2, 1: 3, 2: 2, 3: 1 };
function decadeRace(yr) {
  // Decades run by the year a season ends, 2070 to 2079 (2069-70 to 2078-79), as in the workbook
  const start = Math.floor(yr / 10) * 10, yrs = [];
  for (let y = start; y <= Math.min(yr, start + 9); y++) yrs.push(y);
  const pts = new Map();
  const add = (name, y, what) => { if (!name || name === '-') return; const p = resolvePlayer(String(name).replace(/\s*\(\d+\)$/, ''), y); if (!p) return;
    const e = pts.get(p) || { p, score: 0, items: { MVP: 0, 1: 0, 2: 0, 3: 0 } }; e.score += RACE_PTS[what]; e.items[what]++; pts.set(p, e); };
  yrs.forEach(y => {
    const h = DB.history.find(x => Number(x.Season) === y); if (h) add(h.MVP, y, 'MVP');
    const an = DB.allNbaSeasons.find(x => Number(x.season) === y);
    (an?.teams || []).filter(t => [1, 2, 3].includes(t.team)).forEach(t => t.slots.forEach(sl => add(sl.player, y, t.team)));
  });
  return { start, n: yrs.length, list: [...pts.values()].sort((a, b) => b.score - a.score || b.items.MVP - a.items.MVP || b.items[1] - a.items[1]).slice(0, 10) };
}
function decadeRaceCard(yr) {
  const r = decadeRace(yr); if (!r.list.length) return '';
  const era = seasonEra(yr);
  return `<div class="chart-card span-6"><div class="card-head"><div class="chart-title">${icon('crown')} Decade Leaders | ${r.start}s</div><span class="muted">${r.n} of 10 seasons</span></div>
    <div class="leader-list">${r.list.map((e, i) => `<div class="rb-row${i >= 5 ? ' fill-x' : ''}"${i >= 5 ? ' hidden' : ''}><span class="rb-rank">${i + 1}</span><span class="rb-main">${nameLink(e.p.Player)}${era?.player === e.p ? ` ${icon('crown', 'ic-champ')}` : ''}</span><span class="rb-val">${e.score}</span>
      <span class="rb-sub">${e.items.MVP ? `${e.items.MVP} MVP | ` : ''}All-NBA ${e.items[1]} / ${e.items[2]} / ${e.items[3]}</span></div>`).join('')}</div>
    <p class="muted hm-note">Glory Score: MVP 2 | All-NBA 1st 3 | 2nd 2 | 3rd 1${era ? ` | ${icon('crown', 'ic-champ')} the decade's era` : ''}</p></div>`;
}
// Milestones: active players closing in on a new all-time top-20 spot in a career stat
function milestonesCard() {
  const actives = everyPlayer().filter(p => isActive(p)), items = [];
  // The next spot in the NBA All-Time Record top 20, within about two seasons at their per-game pace
  const STAT_WORD = { PTS: 'Points', REB: 'Rebounds', AST: 'Assists', STL: 'Steals', BLK: 'Blocks', '3PM': 'Threes', FTM: 'Free Throws', FGM: 'Field Goals', GP: 'Games', MIN: 'Minutes', DD2: 'Double-Doubles', TD3: 'Triple-Doubles' };
  const num = v => parseFloat(String(v).replace(/,/g, ''));
  (DB.allTimeStats || []).filter(c => STAT_WORD[c.name]).forEach(c => actives.forEach(p => {
    const v = getNum(p[c.name]); if (v === -Infinity || v <= 0) return;
    const list = c.entries.filter(e => e.player !== p.Player).map(e => ({ who: e.player, v: num(e.value) })).filter(e => !isNaN(e.v)).sort((a, b) => b.v - a.v).slice(0, 20);
    const ahead = list.filter(e => e.v >= v); if (!ahead.length) return;
    const target = ahead[ahead.length - 1], rk = ahead.length, gap = Math.floor(target.v - v) + 1;
    const gp = getNum(p.GP), pace = c.name === 'GP' ? 1 : PER_GAME_COL[c.name] ? perGame(p, c.name) : gp > 0 ? v / gp : null;
    const games = pace ? Math.ceil(gap / pace) : null; if (games === null || games > 164) return;
    items.push({ p, k: c.name, rk, gap: games, what: STAT_WORD[c.name], html: `<span><b>${gap.toLocaleString()}</b> to pass ${nameLink(target.who)} for <b>#${rk}</b></span>${c.name === 'GP' ? '' : `<span class="ms-games">${games} games</span>`}` });
  }));
  const seen = {}, perCat = {}, list = items.sort((a, b) => a.rk - b.rk || a.gap - b.gap).filter(x => (seen[x.p.Player] || 0) < 2 && (perCat[x.k] || 0) < 3 && (seen[x.p.Player] = (seen[x.p.Player] || 0) + 1) && (perCat[x.k] = (perCat[x.k] || 0) + 1)).slice(0, 12);
  if (!list.length) return '';
  return `<div class="chart-card span-6"><div class="card-head"><div class="chart-title">${icon('star')} Milestones Ahead</div><span class="muted">Active players</span></div>
    <div class="ms-list">${list.map((x, i) => `<div class="ms-row${i >= 5 ? ' fill-x' : ''}"${i >= 5 ? ' hidden' : ''}><span class="ms-name">${nameLink(x.p.Player)} - ${x.what}</span><span class="ms-txt">${x.html}</span></div>`).join('')}</div></div>`;
}
function renderHome() {
  queueBalance();
  const el = document.getElementById('homeContent');
  const yr = DB.latestSeason;
  if (!yr) { el.innerHTML = '<p class="muted">No seasons found in NBA History.</p>'; return; }
  const h = DB.history.find(x => Number(x.Season) === yr) || {};
  const { champ, ru } = finalsTeams(yr);
  const st = seasonStandings(yr);
  const champRow = st.find(r => r.team === champ);
  const score = h.Finals ? String(h.Finals).replace(/^\S+\s+/, '').replace(/\s+\S+$/, '') : '';
  const award = v => v && v !== '-' ? nameLink(v, {season: yr}) : '<span class="name-plain">—</span>';
  const best = [...st].sort((a,b) => b.raw - a.raw)[0];
  const parts = [];
  const recap = recapCard();

  parts.unshift(`<div class="hm-top"><button type="button" class="hm-search" onclick="openSearch()">${icon('search')}<span>Search players, teams, seasons…</span><kbd>/</kbd></button>${recentHtml()}</div>`);
  parts.push(seasonBannerHtml(yr));
  if (recap) parts.push(`<div class="home-grid recap-wrap">${recap}</div>`);
  const cards = [];
  // What's New leads when there is one; otherwise a quiet line to bring the last one back
  if (!recap) { const rc = readJSON(RECAP_KEY);
    cards.push(`<div class="chart-card span-12 hm-quiet">${icon('star')} <span>Nothing new in this workbook since the last one${rc?.at ? ` (last change ${new Date(rc.at).toLocaleDateString([], { dateStyle: 'medium' })})` : ''}.</span>${rc?.groups?.length ? ` <button class="card-link" onclick="showRecap()">Show the last update</button>` : ''}</div>`); }
  cards.push(decadeRaceCard(yr), milestonesCard());
  cards.push(Math.random() < 0.5 ? archiveCard() : spotlightCard());
  parts.push(`<div class="home-grid">${cards.join('')}</div>`);
  el.innerHTML = parts.join('');
}

// =====================================================================
// HOME EXTRAS: a random past season and a random legend on every visit
// =====================================================================
const pickRandom = list => list[Math.floor(Math.random() * list.length)];
function finalsScore(h) { return h && h.Finals ? String(h.Finals).replace(/^\S+\s+/, '').replace(/\s+\S+$/, '') : ''; }
function archiveCard() {
  const yrs = DB.history.map(h => Number(h.Season)).filter(y => !isNaN(y) && y !== DB.latestSeason && finalsTeams(y).champ);
  if (!yrs.length) return '';
  const yr = pickRandom(yrs), h = DB.history.find(x => Number(x.Season) === yr) || {};
  const { champ, ru } = finalsTeams(yr), st = seasonStandings(yr), cr = st.find(r => r.team === champ);
  const best = [...st].sort((a, b) => b.raw - a.raw)[0], ago = DB.latestSeason - yr;
  const award = (label, v) => v && v !== '-' ? `<div class="rb-row"><span class="rb-rank"></span><span class="rb-main">${nameLink(v, { season: yr })}</span><span class="rb-val"></span><span class="rb-sub">${label}</span></div>` : '';
  return `<div class="chart-card span-12 rb-card" id="archiveCard"><div class="card-head"><div class="chart-title">${icon('calendar')} From the Archives</div>
      <button class="card-link" onclick="rerollHome('archive')">Another season</button></div>
    <div class="arch-head">${seasonLink(yr)} <span class="muted">| ${ago} season${ago === 1 ? '' : 's'} ago</span></div>
    <div class="arch-rows">
    <div class="rb-row"><span class="rb-rank">${icon('trophy', 'ic-champ')}</span><span class="rb-main">${teamIn(champ, yr)}</span><span class="rb-val">${cr ? `${cr.w}-${cr.l}` : ''}</span>
      <span class="rb-sub">Champion${ru ? ` | beat ${teamIn(ru, yr)} ${finalsScore(h)}` : ''}</span></div>
    ${award('Finals MVP', h.FMVP)}${award('MVP', h.MVP)}${award('DPOY', h.DPOY)}${award('ROTY', h.ROTY)}
    ${best && best.team !== champ ? `<div class="rb-row"><span class="rb-rank"></span><span class="rb-main">${teamIn(best.team, yr)}</span><span class="rb-val">${best.w}-${best.l}</span><span class="rb-sub">Best record</span></div>` : ''}</div>
  </div>`;
}
function spotlightCard() {
  const pool = legacyRanking().filter(r => !isActive(r.p) && r.rank <= 60);
  if (!pool.length) return '';
  const { p, rank } = pickRandom(pool), span = careerSpan(p.Season), one = v => v === null ? '—' : v.toFixed(1);
  const badges = allTimeRanks(p).slice(0, 3);
  return `<div class="chart-card span-12" id="spotlightCard"><div class="card-head"><div class="chart-title">${icon('star')} Legend Spotlight</div>
      <button class="card-link" onclick="rerollHome('spotlight')">Another legend</button></div>
    <div class="spot">
      <div class="spot-name">${nameLink(p.Player)} ${posBadge(p.Position)}</div>
      <div class="spot-sub">${span ? `${seasonLabel(span[0])} to ${seasonLabel(span[1])}` : (p.Season || '')} | Legacy #${rank}</div>
      <div class="spot-stats">${[['PPG', 'PTS'], ['RPG', 'REB'], ['APG', 'AST']].map(([l, k]) => `<div><b>${one(perGame(p, k))}</b><span>${l}</span></div>`).join('')}</div>
      <div class="spot-honors">${draftCareer(p)}</div>
      ${badges.length ? `<div class="rank-badges">${badges.map(r => `<span class="rank-badge${r.rank <= 3 ? ' rb-podium' : ''}"><b>#${r.rank}</b> all-time ${r.label}</span>`).join('')}</div>` : ''}
      <div class="spot-teams">${playerTeams(p).map(t => teamLink(t)).join(' → ')}</div>
    </div></div>`;
}
function rerollHome(which) {
  const el = document.getElementById(which === 'archive' ? 'archiveCard' : 'spotlightCard');
  if (el) el.outerHTML = which === 'archive' ? archiveCard() : spotlightCard();
}

// =====================================================================
// WHAT'S NEW: after loading a changed workbook, compare it with a snapshot
// of the previous one (kept in this browser) and list what changed
// =====================================================================
const SNAP_KEY = 'nba2k17-snapshot', RECAP_KEY = 'nba2k17-recap';
let loadInfo = { name: '', at: 0 };
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
function buildSnapshot() {
  const players = {};
  everyPlayer().forEach(p => {
    const r = {};
    allTimeRanks(p).forEach(x => { r[x.key] = x.rank; });
    players[p.Player] = { a: isActive(p) ? 1 : 0, r, L: legacyRankOf(p) || 0 };
  });
  return { v: 1, seasons: DB.history.map(h => Number(h.Season)).filter(y => !isNaN(y)), players,
    formula: JSON.stringify(legacyWeights()) + '|' + legacyRatio() };
}
function hashString(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return h; }
function readJSON(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
function writeJSON(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
function updateRecap() {
  const prev = readJSON(SNAP_KEY), snap = buildSnapshot();
  snap.sig = hashString(JSON.stringify([snap.seasons, snap.players]));
  snap.file = loadInfo.name; snap.at = loadInfo.at;
  if (prev && prev.v === 1 && prev.sig !== snap.sig) {
    const groups = diffSnapshots(prev, snap);
    if (groups.length) writeJSON(RECAP_KEY, { at: Date.now(), from: prev.file, fromAt: prev.at, groups, dismissed: false });
  }
  writeJSON(SNAP_KEY, snap);
}
function diffSnapshots(prev, cur) {
  const groups = [], P = n => everyPlayer().find(x => x.Player === n);
  const award = (label, v, yr) => v && v !== '-' ? `${label} ${nameLink(v, { season: yr })}` : '';
  // New seasons in NBA History
  // Seasons added before the previous latest one are history being filled in: one line, not one each
  const prevLatest = prev.seasons.length ? Math.max(...prev.seasons) : 0;
  const backfill = cur.seasons.filter(y => !prev.seasons.includes(y) && y < prevLatest).sort((a, b) => a - b);
  const seasons = cur.seasons.filter(y => !prev.seasons.includes(y) && y >= prevLatest).sort((a, b) => a - b).map(yr => {
    const h = DB.history.find(x => Number(x.Season) === yr) || {}, { champ, ru } = finalsTeams(yr);
    const t = DB.teams.find(x => x.Team === champ);
    const later = DB.history.filter(x => Number(x.Season) > yr && finalsTeams(x.Season).champ === champ).length;
    const nth = t && Number(t.Championship) ? Number(t.Championship) - later : 0;
    return `<b>${seasonLink(yr)}:</b> ${champ ? `${teamLink(champ)} win ${nth > 0 ? `their ${ordinal(nth)} title` : 'the title'}${ru ? `, beating ${teamLink(ru)} ${finalsScore(h)}` : ''}.` : ''}
      ${[award('Finals MVP', h.FMVP, yr), award('MVP', h.MVP, yr), award('DPOY', h.DPOY, yr), award('ROTY', h.ROTY, yr)].filter(Boolean).join(' | ')}`;
  });
  if (seasons.length) groups.push({ title: 'New season' + (seasons.length > 1 ? 's' : ''), icon: 'trophy', items: seasons });
  if (backfill.length) groups.push({ title: 'History added', icon: 'calendar', items: [`${backfill.length} earlier season${backfill.length > 1 ? 's' : ''} added to NBA History (${seasonLabel(backfill[0])}${backfill.length > 1 ? ' to ' + seasonLabel(backfill[backfill.length - 1]) : ''})`] });
  // Retirements
  const retired = Object.keys(cur.players).filter(n => prev.players[n]?.a === 1 && cur.players[n].a === 0).map(n => {
    const p = P(n); return `${nameLink(n)} retired | ${p ? draftCareer(p) : ''}${cur.players[n].L ? ` | legacy #${cur.players[n].L}` : ''}`;
  });
  if (retired.length) groups.push({ title: 'Retired', icon: 'jersey', items: retired });
  // New players
  const added = Object.keys(cur.players).filter(n => !prev.players[n] && cur.players[n].a === 1);
  if (added.length) groups.push({ title: 'New players', icon: 'people', items: [added.slice(0, 12).map(n => nameLink(n)).join(', ') + (added.length > 12 ? ` and ${added.length - 12} more` : '')] });
  // All-time ranks: moves into the top 10, or new entries in the top 20
  const labels = Object.fromEntries(ALL_TIME_CHECKS.map(([k, l]) => [k, l]));
  const moves = [];
  Object.entries(cur.players).forEach(([n, c]) => {
    const pr = prev.players[n]?.r || {};
    Object.entries(c.r).forEach(([k, nr]) => {
      const or = pr[k];
      if (or ? nr < or && nr <= 10 : nr <= 20) moves.push({ nr, html: `${nameLink(n)} ${or ? 'moves up to' : 'enters the top 20 at'} <b>#${nr}</b> all-time in ${labels[k]}${or ? ` <span class="muted">(was #${or})</span>` : ''}` });
    });
  });
  moves.sort((a, b) => a.nr - b.nr);
  if (moves.length) groups.push({ title: 'All-time ranks', icon: 'list', items: moves.slice(0, 12).map(m => m.html), more: Math.max(0, moves.length - 12) });
  // Legacy ranking (skipped when the formula changed, since every score moves then)
  if (prev.formula === cur.formula) {
    const lm = Object.entries(cur.players).filter(([n, c]) => c.L && c.L <= 25 && (!prev.players[n]?.L || c.L < prev.players[n].L)).sort((a, b) => a[1].L - b[1].L)
      .map(([n, c]) => `${nameLink(n)} moves up to <b>#${c.L}</b> in the legacy ranking${prev.players[n]?.L ? ` <span class="muted">(was #${prev.players[n].L})</span>` : ''}`);
    if (lm.length) groups.push({ title: 'Legacy ranking', icon: 'star', items: lm.slice(0, 8), more: Math.max(0, lm.length - 8) });
  }
  return groups;
}
function recapCard() {
  const rc = readJSON(RECAP_KEY);
  if (!rc || rc.dismissed || !rc.groups?.length) return '';
  const when = t => t ? new Date(t).toLocaleDateString([], { dateStyle: 'medium' }) : '';
  return `<div class="chart-card span-12 recap-card" id="recapCard"><div class="card-head"><div class="chart-title">${icon('star')} What's New</div>
      <button class="card-link" onclick="dismissRecap()">Hide</button></div>
    <div class="recap-sub">Since your previous workbook${rc.from ? ` (${rc.from}${rc.fromAt ? ', ' + when(rc.fromAt) : ''})` : ''}</div>
    <div class="recap-groups">${rc.groups.map(g => `<div class="recap-group"><div class="recap-title">${icon(g.icon)} ${g.title}</div>
      <ul>${g.items.map(i => `<li>${i}</li>`).join('')}${g.more ? `<li class="muted">and ${g.more} more</li>` : ''}</ul></div>`).join('')}</div></div>`;
}
function dismissRecap() {
  const rc = readJSON(RECAP_KEY); if (rc) { rc.dismissed = true; writeJSON(RECAP_KEY, rc); }
  document.getElementById('recapCard')?.remove();
  if (document.getElementById('sec-settings').classList.contains('active')) renderSettings();
}
function showRecap() {
  const rc = readJSON(RECAP_KEY); if (rc) { rc.dismissed = false; writeJSON(RECAP_KEY, rc); }
  renderHome(); showSection('overview'); window.scrollTo(0, 0);
}

// =====================================================================
// SEASON DETAIL PAGE
// =====================================================================
let seasonState = { yr: null, list: [] };
function allSeasonYears() {
  const yrs = new Set();
  DB.history.forEach(h => { if (!isNaN(Number(h.Season))) yrs.add(Number(h.Season)); });
  standingsSeasons().forEach(y => yrs.add(y));
  DB.allNbaSeasons.forEach(s => yrs.add(Number(s.season)));
  DB.statLeaders.forEach(s => { if (statRowEntered(s)) yrs.add(Number(s.Season)); });
  return [...yrs].sort((a,b) => b - a);
}
function openSeasonFromHash() {
  const m = location.hash.match(/^#season-(\d{4})$/);
  if (!m) return false;
  openSeason(Number(m[1]));
  return true;
}
function openSeason(yr) {
  closeModal();
  if (document.getElementById('histSearch')?.value || histState.decade) clearHistSearch();
  seasonState.list = allSeasonYears();
  if (!seasonState.list.length) { showSection('season'); return; }
  yr = Number(yr) || seasonState.yr || seasonState.list[0];
  if (!seasonState.list.includes(yr)) yr = seasonState.list[0];
  seasonState.yr = yr;
  renderSeason();
  showSection('season');
  window.scrollTo(0, 0);
}
function stepSeason(dir) {
  const i = seasonState.list.indexOf(seasonState.yr) - dir; // list is newest first
  if (i >= 0 && i < seasonState.list.length) openSeason(seasonState.list[i]);
}
function renderSeason() {
  const yr = seasonState.yr, list = seasonState.list;
  const sel = document.getElementById('seasonSelect');
  sel.innerHTML = list.map(y => `<option value="${y}"${y === yr ? ' selected' : ''}>${seasonLabel(y)}</option>`).join('');
  document.getElementById('seasonPrev').disabled = list.indexOf(yr) >= list.length - 1;
  document.getElementById('seasonNext').disabled = list.indexOf(yr) <= 0;
  document.getElementById('seasonTitle').textContent = `${seasonLabel(yr)} Season`;
  document.querySelector('#sec-season .season-head').classList.add('has-hero');
  const se = seasonEra(yr), seEl = document.getElementById('seasonEra');
  seEl.hidden = !se; if (se) seEl.innerHTML = `${icon('crown')} ${se.player ? `The ${nameLink(se.player.Player, { label: se.name })} Era` : se.label}`;

  const h = DB.history.find(x => Number(x.Season) === yr);
  const { champ, ru } = finalsTeams(yr);
  const standings = seasonStandings(yr);
  const champRow = standings.find(r => r.team === champ);
  const best = [...standings].sort((a,b) => b.raw - a.raw)[0];
  const award = v => v && v !== '-' ? nameLink(v, {season: yr}) : '<span class="muted">—</span>';
  const tile = (label, value, sub) => `<div class="stat-card"><div class="label">${label}</div><div class="value value-name">${value}</div><div class="sub">${sub || '&nbsp;'}</div></div>`;
  const finalsScore = h?.Finals ? String(h.Finals).replace(/^\S+\s+/, '').replace(/\s+\S+$/, '') : '';
  const sections = [];

  sections.push(seasonHeroHtml(yr, true));

  // Champion and runner-up stars, each with the role the legacy score gives them
  const starCard = (title, list, roleMap, team) => {
    const stars = list.filter(Boolean); if (!stars.length) return;
    sections.push(`<div class="chart-card"><div class="chart-title">${icon('star')} ${title} <span class="muted">(rating)</span>${team ? ` <span class="muted">| ${teamIn(team, yr)}</span>` : ''}</div>
    <div class="decade-player-chips">${stars.map(st => {
      const clean = String(st).replace(/\s*\(\d+\)\s*$/, '').trim(), rating = String(st).match(/\((\d+)\)$/)?.[1];
      const p = resolvePlayer(clean, yr), role = p && (legacyContext()[roleMap][p.Player] || []).find(r => r.yr === yr);
      return `<div class="decade-chip starter">${nameLink(clean, {season: yr})}${rating ? ` <span class="muted">(${rating})</span>` : ''}${role ? ` <span class="muted">| ${role.label}</span>` : ''}</div>`;
    }).join('')}</div></div>`);
  };
  if (h) { starCard('Champion Stars', [h.Star1, h.Star2, h.Star3], 'roles', champ); starCard('Runner-up Stars', [h.RU1, h.RU2, h.RU3], 'ruRoles', ru); }

  const sl = DB.statLeaders.find(x => Number(x.Season) === yr);
  const leaders = [['Points','PtsLeader','PtsTeam','PPG'],['Rebounds','RebLeader','RebTeam','RPG'],['Assists','AstLeader','AstTeam','APG'],
                   ['Steals','StlLeader','StlTeam','SPG'],['Blocks','BlkLeader','BlkTeam','BPG'],['Minutes','MinLeader','MinTeam','MPG']];
  sections.push(`<div class="chart-card"><div class="chart-title">${icon('chart')} Stat Leaders</div>${sl && statRowEntered(sl)
    // Phones: two leaders per row; the team is shown by its nickname so each box stays narrow
    ? `<div class="stats-cards sl-grid" style="margin-bottom:0">${leaders.filter(([, k]) => sl[k]).map(([label, k, tk, unit]) =>
        `<div class="stat-card sl-card"><div class="label">${label}</div><div class="value value-name">${nameLink(sl[k], {season: yr})}</div>
          <div class="sl-team">${sl[tk] ? teamLink(sl[tk], shortTeam(fullTeamName(sl[tk]))) : '<span class="muted">—</span>'}</div>
          <div class="sl-num"><b>${sl[unit] === undefined || sl[unit] === '' || isNaN(Number(sl[unit])) ? (sl[unit] ?? '') : Number(sl[unit]).toFixed(1)}</b><span>${unit}</span></div></div>`).join('')}</div>`
    : '<p class="muted">Not entered yet in Season Stat Leader.</p>'}</div>`);

  const split = splitStandingsHtml(yr);
  const firstStandings = standingsSeasons()[0];
  const views = split ? seasonStandViews(yr) : [];
  if (!views.some(([k]) => k === seasonStandView)) seasonStandView = 'ALL';
  sections.push(`<div class="chart-card"><div class="card-head card-head-wrap"><div class="chart-title">${icon('list')} Standings</div>${views.length > 2 ? `<div class="seg stand-seg">${views.map(([k, l]) => `<button data-k="${k}" class="${k === seasonStandView ? 'active' : ''}" onclick="setSeasonStand('${k}', ${yr})">${l}</button>`).join('')}</div>` : ''}</div>
    <div id="seasonStand">${split ? seasonStandingsHtml(yr, seasonStandView) :
    `<p class="muted">No team records for this season${firstStandings ? ` (Team Record starts in ${seasonLabel(firstStandings)})` : ''}.</p>`}</div></div>`);

  const an = DB.allNbaSeasons.find(x => Number(x.season) === yr);
  sections.push(`<div class="chart-card"><div class="chart-title">${icon('star')} All-NBA Teams</div>${an ? allNbaTeamsHtml(an)
    : '<p class="muted">No All-NBA teams recorded for this season.</p>'}</div>`);

  document.getElementById('seasonContent').innerHTML = sections.join('');
  evenFbLogos(document.getElementById('seasonContent'));
}

// =====================================================================
// RECORD BOOK
// Everything here is derived from NBA History, Team Record and
// Season Stat Leader; each card says which seasons it covers.
// =====================================================================
// Standard competition ranking: ties share a rank (1, 2, 2, 4)
function withRanks(items, valueOf) {
  return items.map((it, i) => ({ ...it, rank: i && valueOf(items[i-1]) === valueOf(it) ? null : i + 1 }))
    .map((it, i, arr) => ({ ...it, rank: it.rank ?? arr.slice(0, i).reverse().find(x => x.rank)?.rank }));
}
// show: rows after this many are extras, shown only when the card has room beside a taller one
// Record Book: one section at a time, 10 rows per card with a pager
const REC_PAGE = 10, recState = { tab: null };
let recordPaging = false;
function rbPage(btn, d) {
  const card = btn.closest('.rb-card'), rows = [...card.querySelectorAll(':scope > .rb-row')], pages = Math.ceil(rows.length / REC_PAGE);
  const pg = Math.min(Math.max(0, Number(card.dataset.page || 0) + d), pages - 1); card.dataset.page = pg;
  rows.forEach((r, i) => r.hidden = Math.floor(i / REC_PAGE) !== pg);
  const [prev, label, next] = card.querySelector('.dr-pager').children;
  prev.disabled = pg === 0; next.disabled = pg === pages - 1; label.textContent = `${pg + 1} / ${pages}`;
}
function setRecTab(id) {
  recState.tab = id;
  document.querySelectorAll('#recordsContent .rb-section').forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll('#recordsContent .rec-tabs button').forEach(b => b.classList.toggle('active', b.dataset.id === id));
  queueBalance();
}
function recordCard(title, rows, note, empty, show = Infinity) {
  if (recordPaging) {
    const pages = Math.ceil(rows.length / REC_PAGE);
    const body = rows.length ? rows.map((r, i) => `<div class="rb-row"${i >= REC_PAGE ? ' hidden' : ''}>
      <span class="rb-rank">${r.rank ?? ''}</span><span class="rb-main">${r.main}</span><span class="rb-val">${r.val}</span>${r.sub ? `<span class="rb-sub">${r.sub}</span>` : ''}</div>`).join('') : `<p class="muted">${empty || 'Nothing recorded yet.'}</p>`;
    const pager = pages > 1 ? `<div class="dr-pager"><button class="icon-btn" onclick="rbPage(this,-1)" disabled aria-label="Previous page">←</button><span>1 / ${pages}</span><button class="icon-btn" onclick="rbPage(this,1)" aria-label="Next page">→</button></div>` : '';
    return `<div class="chart-card rb-card rb-paged"><div class="chart-title">${title}</div>${body}${pager}</div>`;
  }
  const body = rows.length ? rows.map((r, i) => `<div class="rb-row${i >= show ? ' fill-x' : ''}"${i >= show ? ' hidden' : ''}>
      <span class="rb-rank">${r.rank ?? ''}</span>
      <span class="rb-main">${r.main}</span>
      <span class="rb-val">${r.val}</span>
      ${r.sub ? `<span class="rb-sub">${r.sub}</span>` : ''}
    </div>`).join('') : `<p class="muted">${empty || 'Nothing recorded yet.'}</p>`;
  // A long list takes the whole row and splits into columns instead of leaving the row empty beside it
  if (rows.length > 30 && show === Infinity) return `<div class="chart-card rb-card rb-wide"><div class="chart-title">${title}</div><div class="rb-cols">${body}</div></div>`;
  return `<div class="chart-card rb-card"><div class="chart-title">${title}</div>${body}</div>`;
}
// Runs of the same value over consecutive seasons: [{key, start, end, len}]
function seasonRuns(entries) {
  const runs = [];
  entries.sort((a,b) => a.yr - b.yr).forEach(e => {
    const last = runs.find(r => r.key === e.key && r.end === e.yr - 1);
    if (last) { last.end = e.yr; last.len++; } else runs.push({ key: e.key, start: e.yr, end: e.yr, len: 1 });
  });
  return runs;
}
const spanLabel = r => r.len === 1 ? seasonLink(r.start) : `${seasonLink(r.start)} to ${seasonLink(r.end)}`;
// Same player? Uses name matching so "Shaquile" and "Shaquille" count as one
function samePlayer(a, b, yr) {
  if (!a || !b || a === '-' || b === '-') return false;
  const pa = resolvePlayer(a, yr), pb = resolvePlayer(b, yr);
  return pa && pb ? pa === pb : normName(a) === normName(b);
}
function playerKey(name, yr) { const p = resolvePlayer(name, yr); return p ? p.Player : String(name); }

function renderRecords() {
  const latest = DB.latestSeason;
  const yrs = standingsSeasons();
  const finals = DB.history.map(h => {
    const m = String(h.Finals || '').match(/^(\S+)\s+4\s*[-–]\s*(\d)\s+(\S+)/);
    return m ? { yr: Number(h.Season), champ: fullTeamName(m[1]), ru: fullTeamName(m[3]), losses: Number(m[2]), raw: h.Finals } : null;
  }).filter(Boolean);
  const finalsYrs = finals.map(f => f.yr);
  const histSpan = finalsYrs.length ? `${seasonLabel(Math.min(...finalsYrs))} to ${seasonLabel(Math.max(...finalsYrs))}` : '';
  const teamSpan = yrs.length ? `${seasonLabel(yrs[0])} to ${seasonLabel(yrs[yrs.length-1])}` : '';
  const out = [], tabs = [];
  recordPaging = true;
  const section = (title, sub, cards) => { const id = 'rb-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-'); tabs.push([id, title]);
    out.push(`<div class="rb-section" id="${id}">${sub ? `<div class="rb-section-sub">${sub}</div>` : ''}<div class="rb-grid">${cards.join('')}</div></div>`); };
  const resultIcon = (team, yr) => { const f = finals.find(x => x.yr === yr); return ' ' + resultMark(f?.champ === team, f?.ru === team, false); };

  // ----- Team seasons
  if (yrs.length) {
    const all = yrs.flatMap(yr => seasonStandings(yr).map(r => ({ ...r, yr })));
    const teamRow = r => ({ main: teamIn(r.team, r.yr), val: `${r.w}-${r.l}`, sub: seasonLink(r.yr) + resultIcon(r.team, r.yr) });
    const top = (list, n, dir) => withRanks([...list].sort((a,b) => dir * (b.raw - a.raw)).slice(0, n + 10), r => r.w).map(r => ({ ...teamRow(r), rank: r.rank }));
    const champs = all.filter(r => finals.some(f => f.yr === r.yr && f.champ === r.team));
    section('Team Seasons', `From Team Record, ${teamSpan}`, [
      recordCard('Best Records', top(all, 10, 1), '', '', 10),
      recordCard('Worst Records', top(all, 10, -1), '', '', 10),
      recordCard('Most Wins by a Champion', top(champs, 5, 1), '', '', 5),
      recordCard('Fewest Wins by a Champion', top(champs, 5, -1), '', '', 5),
      recordCard('Best Teams to Miss the Playoffs', top(all.filter(r => r.playoffs === false), 5, 1), 'Playoffs = top 8 in conference', '', 5),
      recordCard('Worst Playoff Teams', top(all.filter(r => r.playoffs === true), 5, -1), 'Playoffs = top 8 in conference', '', 5),
    ]);
  }

  // ----- Turnarounds: one-season jumps and drops (by win %, scaled to 82 games), and worst to first
  if (yrs.length > 1) {
    const pct = r => r.w / Math.max(1, r.w + r.l);
    const swings = yrs.slice(1).flatMap(yr => { const prev = Object.fromEntries(seasonStandings(yr - 1).map(r => [r.team, r]));
      return seasonStandings(yr).filter(r => prev[r.team]).map(r => ({ ...r, yr, prev: prev[r.team], gain: Math.round((pct(r) - pct(prev[r.team])) * 82) })); });
    const swingRow = r => ({ main: teamIn(r.team, r.yr), val: `${r.gain > 0 ? '+' : ''}${r.gain}`, sub: `${r.prev.w}-${r.prev.l} → ${r.w}-${r.l} | ${seasonLink(r.yr)}${resultIcon(r.team, r.yr)}` });
    const ups = withRanks(swings.filter(r => r.gain > 0).sort((a, b) => b.gain - a.gain || b.yr - a.yr).slice(0, 20), r => r.gain).map(r => ({ ...swingRow(r), rank: r.rank }));
    const downs = withRanks(swings.filter(r => r.gain < 0).sort((a, b) => a.gain - b.gain || b.yr - a.yr).slice(0, 20), r => r.gain).map(r => ({ ...swingRow(r), rank: r.rank }));
    // Worst to first: a team with one of the league's three worst records won the title within five seasons
    const w2f = [], usedBad = new Set();
    [...finals].sort((a, b) => a.yr - b.yr).forEach(f => {
      for (let back = 1; back <= 5; back++) {
        const st = seasonStandings(f.yr - back); if (!st.length) continue;
        const me = st.find(r => r.team === f.champ); if (!me || me.leagueRk < st.length - 2) continue;
        // Each bad season counts once, for the first title that followed it
        const k = f.champ + '|' + (f.yr - back); if (usedBad.has(k)) break; usedBad.add(k);
        w2f.push({ f, back, me, n: st.length }); break;
      }
    });
    section('Turnarounds', 'Change in wins from one season to the next (by win %, scaled to 82 games)', [
      recordCard('Biggest Turnarounds', ups, '', 'No turnarounds yet.', 10),
      recordCard('Biggest Collapses', downs, '', 'No collapses yet.', 10),
      recordCard(`Worst to First | ${w2f.length}`, w2f.sort((a, b) => b.f.yr - a.f.yr).map(x => ({ main: teamIn(x.f.champ, x.f.yr), val: `${x.back} yr${x.back > 1 ? 's' : ''}`,
        sub: `${x.me.leagueRk === x.n ? 'worst' : x.me.leagueRk === x.n - 1 ? '2nd-worst' : '3rd-worst'} record in ${seasonLink(x.f.yr - x.back)} (${x.me.w}-${x.me.l}), champion ${seasonLink(x.f.yr)}` })), 'Bottom three in the league, then a title within five seasons', 'No worst-to-first champions yet.'),
    ]);
  }

  // ----- Streaks
  const runCard = (title, runs, minLen, n, mainOf, note, unit) => {
    const best = runs.filter(r => r.len >= minLen).sort((a,b) => b.len - a.len || b.end - a.end).slice(0, n + 10);
    return recordCard(title, withRanks(best, r => r.len).map(r => ({
      rank: r.rank, main: mainOf(r.key, r.end), val: `${r.len} ${unit || 'seasons'}`,
      sub: spanLabel(r) + (r.end === latest ? ' <span class="rb-active">ongoing</span>' : '') })), note, 'No streaks yet.', n);
  };
  const teamPlayoffEntries = flag => yrs.flatMap(yr => seasonStandings(yr).filter(r => r.playoffs === flag).map(r => ({ key: r.team, yr })));
  section('Streaks', '', [
    runCard('Consecutive Titles', seasonRuns(finals.map(f => ({ key: f.champ, yr: f.yr }))), 2, 8, k => teamLink(k), histSpan, 'titles'),
    runCard('Consecutive Finals Appearances', seasonRuns(finals.flatMap(f => [{ key: f.champ, yr: f.yr }, { key: f.ru, yr: f.yr }])), 3, 8, k => teamLink(k), histSpan, 'Finals'),
    runCard('Consecutive MVPs', seasonRuns(DB.history.filter(h => h.MVP && h.MVP !== '-').map(h => ({ key: playerKey(h.MVP, h.Season), yr: Number(h.Season) }))), 2, 8, (k, yr) => nameLink(k, {season: yr}), histSpan, 'MVPs'),
    ...(yrs.length ? [
      runCard('Longest Playoff Streaks', seasonRuns(teamPlayoffEntries(true)), 3, 8, k => teamLink(k), `${teamSpan} | playoffs = top 8 in conference`),
      runCard('Longest Playoff Droughts', seasonRuns(teamPlayoffEntries(false)), 3, 8, k => teamLink(k), `${teamSpan} | playoffs = top 8 in conference`),
    ] : []),
  ]);

  // ----- Finals
  const appear = {};
  finals.forEach(f => { [[f.champ, 'w'], [f.ru, 'l']].forEach(([t, k]) => { appear[t] = appear[t] || { w: 0, l: 0 }; appear[t][k]++; }); });
  const appearRows = withRanks(Object.entries(appear).map(([t, v]) => ({ t, n: v.w + v.l, v })).sort((a,b) => b.n - a.n || b.v.w - a.v.w).slice(0, 20), r => r.n)
    .map(r => ({ rank: r.rank, main: teamLink(r.t), val: `${r.n}`, sub: `${r.v.w} won | ${r.v.l} lost` }));
  const pairs = {};
  finals.forEach(f => { const k = [f.champ, f.ru].sort().join('|'); (pairs[k] = pairs[k] || []).push(f.yr); });
  const pairRows = withRanks(Object.entries(pairs).filter(([, v]) => v.length >= 2).sort((a,b) => b[1].length - a[1].length || Math.max(...b[1]) - Math.max(...a[1])).slice(0, 8), ([, v]) => v.length)
    .map(r => ({ rank: r.rank, main: r[0].split('|').map(t => teamLink(t)).join(' vs '), val: `${r[1].length}×`, sub: r[1].sort((a,b) => b - a).map(y => seasonLink(y, String(y))).join(', ') }));
  const seriesList = (losses) => finals.filter(f => f.losses === losses).sort((a,b) => b.yr - a.yr)
    .map(f => ({ main: `${teamLink(f.champ)} over ${teamLink(f.ru)}`, val: '', sub: seasonLink(f.yr) }));
  const sweeps = seriesList(0), sevens = seriesList(3);
  section('Finals', histSpan ? `From NBA History, ${histSpan}` : '', [
    recordCard('Most Finals Appearances', appearRows, '', '', 10),
    recordCard('Most Common Finals Matchups', pairRows, '', 'No repeat matchups yet.'),
    recordCard(`Sweeps (4-0) | ${sweeps.length}`, sweeps),
    recordCard(`Went to Game 7 (4-3) | ${sevens.length}`, sevens),
  ]);

  // ----- Heartbreak: Finals lost, and greats without a ring
  {
    const n = (p, k) => { const v = getNum(p[k]); return v === -Infinity ? 0 : Math.round(v); };
    const ps = everyPlayer().map(p => ({ p, app: n(p, 'Finals App'), won: n(p, 'Champions') })).map(x => ({ ...x, lost: Math.max(0, x.app - x.won) }));
    const mostLost = withRanks(ps.filter(x => x.lost > 0).sort((a, b) => b.lost - a.lost || a.won - b.won).slice(0, 20), x => x.lost)
      .map(x => ({ rank: x.rank, main: nameLink(x.p.Player), val: `${x.lost}`, sub: `${x.app} Finals | ${x.won} title${x.won === 1 ? '' : 's'}` }));
    const noRing = ps.filter(x => x.won === 0).map(x => ({ ...x, rk: legacyRankOf(x.p) })).filter(x => x.rk).sort((a, b) => a.rk - b.rk).slice(0, 20)
      .map((x, i) => ({ rank: i + 1, main: nameLink(x.p.Player), val: `#${x.rk}`, sub: `${x.app ? `${x.app} Finals, no title` : 'never reached the Finals'}${isActive(x.p) ? ' | <span class="rb-active">active</span>' : ''}` }));
    const confNoRing = withRanks(ps.filter(x => x.won === 0 && x.app > 0).sort((a, b) => b.app - a.app || (legacyRankOf(a.p) || 999) - (legacyRankOf(b.p) || 999)).slice(0, 20), x => x.app)
      .map(x => ({ rank: x.rank, main: nameLink(x.p.Player), val: `${x.app}`, sub: `conference title${x.app > 1 ? 's' : ''}, never won the Finals` }));
    const teamLost = withRanks(Object.entries(appear).filter(([, v]) => v.l > 0).map(([t, v]) => ({ t, v })).sort((a, b) => b.v.l - a.v.l || a.v.w - b.v.w).slice(0, 20), r => r.v.l)
      .map(r => ({ rank: r.rank, main: teamLink(r.t), val: `${r.v.l}`, sub: `${r.v.w + r.v.l} Finals | ${r.v.w} won` }));
    section('Heartbreak', 'Finals lost (Finals App − Champions on each player row) and the best players without a title', [
      recordCard('Most Finals Lost', mostLost, '', 'No Finals losses recorded.', 10),
      recordCard('Best Players Without a Title', noRing, 'Ranked by legacy score', '', 10),
      recordCard('Most Conference Titles, No Ring', confNoRing, '', 'Everyone who reached the Finals won one.', 10),
      recordCard('Franchises: Most Finals Lost', teamLost, '', '', 10),
    ]);
  }

  // ----- Dynasties
  const runRows = (len, minTitles) => withRanks(teamWindows(len).filter(r => r.titles >= minTitles).slice(0, 20), r => r.titles * 100 + r.finals)
    .map(r => ({ rank: r.rank, main: teamLink(r.team), val: `${r.titles} title${r.titles > 1 ? 's' : ''}`, sub: runLabel(r) }));
  const decadeRows = teamsOfDecades().map(({ d, best }) => ({ rank: `${d}s`, main: teamLink(best.team), val: `${best.titles} title${best.titles > 1 ? 's' : ''}`,
    sub: `${best.finals} Finals${best.w + best.l ? ` | ${best.w}-${best.l}` : ''}` }));
  section('Dynasties', histSpan ? `From NBA History, ${histSpan}` : '', [
    recordCard('Best 3-Season Runs', runRows(3, 2), '', 'No team has won 2 titles in 3 seasons yet.', 8),
    recordCard('Best 5-Season Runs', runRows(5, 2), '', 'No team has won 2 titles in 5 seasons yet.', 8),
    recordCard('Best 10-Season Runs', runRows(10, 3), '', 'No team has won 3 titles in 10 seasons yet.', 8),
    recordCard('Team of Each Decade', decadeRows).replace('rb-card', 'rb-card rb-years'),
  ]);

  // ----- Award doubles
  // One row per player: "3 times: 2077–78, 2076–77, 2059–60"
  const doubles = (a, b) => {
    const hits = DB.history.filter(h => samePlayer(h[a], h[b], h.Season)).sort((x,y) => y.Season - x.Season);
    const by = new Map();
    hits.forEach(h => { const k = playerKey(h[a], h.Season); if (!by.has(k)) by.set(k, []); by.get(k).push(h); });
    const groups = [...by.values()].map(seasons => ({ seasons })).sort((x,y) => y.seasons.length - x.seasons.length || y.seasons[0].Season - x.seasons[0].Season);
    const rows = withRanks(groups, g => g.seasons.length).map(({ rank, seasons: g }) => ({ rank, main: nameLink(g[0][a], {season: g[0].Season}), val: '',
      sub: (g.length > 1 ? `${g.length} times: ` : '') + g.map(h => seasonLink(h.Season)).join(', ') }));
    rows.total = hits.length; return rows;
  };
  const mvpFmvp = doubles('MVP', 'FMVP'), mvpDpoy = doubles('MVP', 'DPOY');
  const dblTitle = (label, r) => `${label} | ${r.total}` + (r.total !== r.length ? ` by ${r.length} players` : '');
  section('Award Doubles', histSpan ? `From NBA History, ${histSpan}` : '', [
    recordCard(dblTitle('MVP + Finals MVP (+ Title)', mvpFmvp), mvpFmvp),
    recordCard(dblTitle('MVP + DPOY', mvpDpoy), mvpDpoy, '', 'No player has won both in the same season yet.'),
  ]);

  // ----- Leader seasons
  const cats = [['Points per Game','PtsLeader','PtsTeam','PPG'],['Rebounds per Game','RebLeader','RebTeam','RPG'],['Assists per Game','AstLeader','AstTeam','APG'],
                ['Steals per Game','StlLeader','StlTeam','SPG'],['Blocks per Game','BlkLeader','BlkTeam','BPG'],['Minutes per Game','MinLeader','MinTeam','MPG']];
  // ----- Stat titles: who led the league most often (grows as Season Stat Leader fills in)
  const titleCats = [['Scoring Titles', 'PtsLeader'], ['Rebounding Titles', 'RebLeader'], ['Assists Titles', 'AstLeader'],
                     ['Steals Titles', 'StlLeader'], ['Blocks Titles', 'BlkLeader'], ['Minutes Titles', 'MinLeader']];
  const entered = DB.statLeaders.filter(statRowEntered).length;
  section('Stat Titles', entered ? `From Season Stat Leader | ${entered} season${entered === 1 ? '' : 's'} entered` : '', titleCats.map(([title, k]) => {
    const by = new Map();
    DB.statLeaders.filter(r => r[k]).forEach(r => { const key = playerKey(r[k], r.Season); if (!by.has(key)) by.set(key, []); by.get(key).push(r); });
    const groups = [...by.entries()].map(([key, rs]) => ({ key, rs: rs.sort((a, b) => b.Season - a.Season) })).sort((a, b) => b.rs.length - a.rs.length || b.rs[0].Season - a.rs[0].Season).slice(0, 16);
    return recordCard(title, withRanks(groups, g => g.rs.length).map(g => ({ rank: g.rank, main: nameLink(g.key, { season: g.rs[0].Season }), val: String(g.rs.length),
      sub: g.rs.map(r => seasonLink(r.Season)).join(', ') })), '', 'No seasons entered yet.', 8);
  }));

  section('Leader Seasons', '', cats.map(([title, k, tk, unit]) => {
    const rows = DB.statLeaders.filter(r => r[k] && !isNaN(parseFloat(r[unit]))).map(r => ({ ...r, v: parseFloat(r[unit]) }));
    const top = withRanks(rows.sort((a,b) => b.v - a.v).slice(0, 20), r => r.v);
    return recordCard(title, top.map(r => ({ rank: r.rank, main: nameLink(r[k], {season: r.Season}), val: r.v.toFixed(1),
      sub: seasonLink(r.Season) + (r[tk] ? ' | ' + teamLink(r[tk]) : '') })), `Based on ${rows.length} season${rows.length === 1 ? '' : 's'} entered`, 'No seasons entered yet.', 10);
  }));

  // A few headline records for the Home page
  homeHighlights = [];
  if (yrs.length) {
    const b = yrs.flatMap(yr => seasonStandings(yr).map(r => ({ ...r, yr }))).sort((x,y) => y.raw - x.raw)[0];
    homeHighlights.push({ label: 'Best record', main: teamLink(b.team), val: `${b.w}-${b.l}`, sub: seasonLink(b.yr) });
  }
  const titleRun = seasonRuns(finals.map(f => ({ key: f.champ, yr: f.yr }))).sort((x,y) => y.len - x.len || y.end - x.end)[0];
  if (titleRun?.len > 1) homeHighlights.push({ label: 'Longest title streak', main: teamLink(titleRun.key), val: `${titleRun.len} straight`, sub: spanLabel(titleRun) });
  if (yrs.length) {
    const live = seasonRuns(teamPlayoffEntries(true)).filter(r => r.end === latest).sort((x,y) => y.len - x.len)[0];
    if (live) homeHighlights.push({ label: 'Longest active playoff streak', main: teamLink(live.key), val: `${live.len} seasons`, sub: spanLabel(live) });
  }
  const mostFinals = Object.entries(appear).sort((x,y) => (y[1].w + y[1].l) - (x[1].w + x[1].l))[0];
  if (mostFinals) homeHighlights.push({ label: 'Most Finals appearances', main: teamLink(mostFinals[0]), val: `${mostFinals[1].w + mostFinals[1].l}`, sub: `${mostFinals[1].w} won | ${mostFinals[1].l} lost` });

  recordPaging = false;
  if (!tabs.some(([id]) => id === recState.tab)) recState.tab = tabs[0]?.[0];
  document.getElementById('recordsContent').innerHTML = `<div class="seg stat-tabs dr-tabs rec-tabs">${tabs.map(([id, t]) => `<button data-id="${id}" onclick="setRecTab('${id}')">${t}</button>`).join('')}</div>` + out.join('');
  setRecTab(recState.tab);
}

// =====================================================================
// STAT LEADERS
// =====================================================================
let statState = { filtered: [], page: 1, perPage: 40, cat: 'Pts' };
const STAT_LEADER_KEYS = ['PtsLeader','RebLeader','AstLeader','StlLeader','BlkLeader','MinLeader'];
// Seasons are listed in the sheet before their leaders are typed in
function statRowEntered(s) { return STAT_LEADER_KEYS.some(k => s[k]); }
// One table per stat (tabs), so each fits a phone: Season, Leader, Team, value and which title it was
const STAT_CATS = [['Pts', 'Points', 'PPG'], ['Reb', 'Rebounds', 'RPG'], ['Ast', 'Assists', 'APG'], ['Stl', 'Steals', 'SPG'], ['Blk', 'Blocks', 'BPG'], ['Min', 'Minutes', 'MPG']];
function setStatCat(k) { statState.cat = k; filterStat(); }
function filterStat() {
  const cat = statState.cat || 'Pts', [, label, unit] = STAT_CATS.find(c => c[0] === cat);
  document.getElementById('statCatTabs').innerHTML = STAT_CATS.map(([k, l]) => `<button class="${k === cat ? 'active' : ''}" onclick="setStatCat('${k}')">${l}</button>`).join('');
  const q = document.getElementById('statSearch').value.toLowerCase();
  const has = s => !!s[cat + 'Leader'];
  const matches = DB.statLeaders.filter(s => !q || String(s.Season).includes(q) || seasonLabel(s.Season).includes(q) || String(s[cat + 'Leader'] || '').toLowerCase().includes(q));
  const showMissing = document.getElementById('statShowMissing')?.checked;
  statState.filtered = showMissing ? matches : matches.filter(has);
  statState.page = 1;
  // Seasons marked "-" (stat not tracked yet) aren't missing data
  const entered = matches.filter(has).length, untracked = matches.filter(s => s[cat + 'NA']).length, missing = matches.length - entered - untracked;
  document.getElementById('statCount').textContent = `${entered} seasons with a ${label.toLowerCase()} leader` + (missing ? ` | ${missing} not entered` : '') + (untracked ? ` | not tracked before ${seasonLabel(Math.max(...matches.filter(s => s[cat + 'NA']).map(s => Number(s.Season))) + 1)}` : '');
  renderStat();
}
function renderStat() {
  const { filtered, page, perPage } = statState;
  const cat = statState.cat || 'Pts', [, label, unit] = STAT_CATS.find(c => c[0] === cat);
  // Which title of the player's career each one was (counted oldest first)
  const nth = new Map(), seen = {};
  [...DB.statLeaders].filter(s => s[cat + 'Leader']).sort((a, b) => a.Season - b.Season).forEach(s => {
    const k = playerKey(s[cat + 'Leader'], s.Season); seen[k] = (seen[k] || 0) + 1; nth.set(s, seen[k]); });
  const fmt = v => { const n = parseFloat(v); return isNaN(n) ? '—' : Number.isInteger(n) ? n.toFixed(1) : String(n); };
  const sorted = [...filtered].sort((a, b) => getNum(b.Season) - getNum(a.Season));
  const slice = sorted.slice((page - 1) * perPage, page * perPage);
  document.getElementById('statHead').innerHTML = `<th class="stick-1">Season</th><th>${label} Leader</th><th>Team</th><th class="num">${unit}</th><th class="num">Title</th>`;
  document.getElementById('statBody').innerHTML = slice.map(s => !s[cat + 'Leader']
    ? `<tr class="row-pending"><td class="stick-1">${seasonLink(s.Season)}</td><td colspan="4">${s[cat + 'NA'] ? 'Not tracked yet' : 'Not entered yet'}</td></tr>`
    : `<tr><td class="stick-1">${seasonLink(s.Season)}</td><td style="font-weight:600">${nameLink(s[cat + 'Leader'], { season: s.Season })}</td>
      <td class="team-tag">${teamLink(s[cat + 'Team'])}</td><td class="num highlight">${fmt(s[unit])}</td>
      <td class="num">${nth.get(s) > 1 ? `<b>${ordinal(nth.get(s))}</b>` : '1st'}</td></tr>`).join('');
  renderPag('statPag', filtered.length, perPage, page, 'goStatPage');
}
function goStatPage(p) { statState.page = p; renderStat(); }

// =====================================================================
// CURRENT PLAYERS
// =====================================================================
let curState = { filtered: [], page: 1, perPage: 30 };
function filterCurrent() {
  const q = document.getElementById('curSearch').value.toLowerCase();
  const pos = document.getElementById('curPosFilter').value;
  curState.filtered = DB.currentPlayers.filter(p =>
    (!q || String(p.Player||'').toLowerCase().includes(q)) &&
    (!pos || p.Position === pos) && playerMatchesFilters(p, 'cur'));
  curState.page = 1;
  document.getElementById('curCount').textContent = curState.filtered.length + ' players';
  // Set subtitle with season
  if (DB.latestSeason) document.getElementById('currentSub').textContent = `Active Players — Season ${seasonLabel(DB.latestSeason)}`;
  renderCurrent();
}
// Global so the header's inline onclick handlers can reach it
function onSortCur(col) {
  toggleSortState('cur', col);
  curState.page = 1;
  renderCurrent();
}
function renderCurrent() {
  const { filtered, page, perPage } = curState;
  const curSI = col => { const s2 = sortStates.cur||{}; return s2.col===col?(s2.dir>0?' ↑':' ↓'):''; };
  document.getElementById('curHead').innerHTML = `
    <th class="stick-1" onclick="onSortCur('Player')">Player${curSI('Player')}</th>
    <th>Pos</th>
    <th onclick="onSortCur('Season')">Season${curSI('Season')}</th>
    <th class="num" onclick="onSortCur('Exp')">Exp${curSI('Exp')}</th>
    <th class="num" onclick="onSortCur('Finals App')">Finals${curSI('Finals App')}</th>
    <th class="num" onclick="onSortCur('MVP')">MVP${curSI('MVP')}</th>
    <th class="num" onclick="onSortCur('Champions')">Champ${curSI('Champions')}</th>
    <th class="num" onclick="onSortCur('FMVP')">FMVP${curSI('FMVP')}</th>
    <th class="num" onclick="onSortCur('All Stars')">All-Stars${curSI('All Stars')}</th>
    <th class="num" onclick="onSortCur('All NBA Team')">All-NBA${curSI('All NBA Team')}</th>
    <th class="num" onclick="onSortCur('1st Team')">1st${curSI('1st Team')}</th>
    <th class="num" onclick="onSortCur('2nd Team')">2nd${curSI('2nd Team')}</th>
    <th class="num" onclick="onSortCur('3rd Team')">3rd${curSI('3rd Team')}</th>
    <th class="num" onclick="onSortCur('1st D Team')">1st-D${curSI('1st D Team')}</th>
    <th class="num" onclick="onSortCur('2nd D Team')">2nd-D${curSI('2nd D Team')}</th>
    <th class="num" onclick="onSortCur('DPOY')">DPOY${curSI('DPOY')}</th>
    <th class="num" onclick="onSortCur('Legacy')">Legacy${curSI('Legacy')}</th>
    <th class="num" onclick="onSortCur('Badges')">Badges${curSI('Badges')}</th>
    <th>ROTY</th>
    <th onclick="onSortCur('Other Award')">Other${curSI('Other Award')}</th>
    <th>Teams</th>`;
  // Sort current players
  const curS = sortStates.cur || {col:'Season', dir:1};
  const curSorted = [...curState.filtered].sort((a,b) => {
    if (curS.col === 'Legacy') return ((legacyRow(a)?.score ?? -1) - (legacyRow(b)?.score ?? -1)) * curS.dir;
    if (curS.col === 'Badges') return (badgeSortVal(a) - badgeSortVal(b)) * curS.dir;
    const av = a[curS.col], bv = b[curS.col];
    const an = parseFloat(av), bn = parseFloat(bv);
    if (!isNaN(an) && !isNaN(bn)) return (an - bn) * curS.dir;
    return String(av||'').localeCompare(String(bv||'')) * curS.dir;
  });
  const curSlice = curSorted.slice((curState.page-1)*curState.perPage, curState.page*curState.perPage);
  document.getElementById('curBody').innerHTML = curSlice.map(p => {
    const other = p['Other Award'];
    const roty = isRoty(p);
    const teams = [];
    for (let i=1;i<=6;i++){const k=i===1?'Team':'Team'+i; if(p[k])teams.push(p[k]);}
    return `<tr>
      <td class="stick-1">${plink(p.Player||'—')}</td>
      <td>${posBadge(p.Position)}</td>
      <td class="muted">${p.Season||'—'}</td>
      <td class="num">${p.Exp||'—'}</td>
      <td class="num">${p['Finals App']||0}</td>
      <td class="num">${p.MVP||0}</td>
      <td class="num">${p.Champions||0}</td>
      <td class="num">${p.FMVP||0}</td>
      <td class="num">${p['All Stars']||0}</td>
      <td class="num">${p['All NBA Team']||0}</td>
      <td class="num">${p['1st Team']||0}</td>
      <td class="num">${p['2nd Team']||0}</td>
      <td class="num">${p['3rd Team']||0}</td>
      <td class="num">${p['1st D Team']||0}</td>
      <td class="num">${p['2nd D Team']||0}</td>
      <td class="num">${p.DPOY||0}</td>
      <td class="num">${legacyCell(p)}</td>
      <td class="num">${badgeCell(p)}</td>
      <td>${roty?'Yes':'<span class="muted">—</span>'}</td>
      <td class="muted">${other&&other!=='/'&&other!==0?other:'—'}</td>
      <td>${[...new Set(teams)].map(t=>`<span class="team-tag">${teamLink(t)}</span>`).join(' ')}</td>
    </tr>`;
  }).join('');
  document.getElementById('curCards').innerHTML = curSlice.map(p => playerCard(p, null, 'avg', true)).join('');
  renderPag('curPag', filtered.length, perPage, page, 'goCurPage');
}
function goCurPage(p) { curState.page = p; renderCurrent(); }

// =====================================================================
// ALL-NBA TEAMS
// =====================================================================
let allNbaState = { filtered: [], page: 1, perPage: 8 };
// A listed name ("M.Jordan") plus the full name it belongs to, for search
function allNbaNames(name, season) {
  return cached('anbName|' + name + '|' + season, () => { const p = resolvePlayer(name, Number(season)); return (name + ' ' + (p ? p.Player : '')).toLowerCase(); });
}
function allNbaHit(name, season) { const q = (document.getElementById('allnbaSearch')?.value || '').trim().toLowerCase(); return q.length > 1 && !/^\d/.test(q) && allNbaNames(name, season).includes(q); }
function filterAllNba() {
  const q = document.getElementById('allnbaSearch').value.toLowerCase();
  allNbaState.filtered = DB.allNbaSeasons.filter(s =>
    !q || String(s.season).includes(q) || seasonLabel(s.season).includes(q.replace(/-/g, '–')) ||
    s.teams.some(t => t.slots.some(sl => allNbaNames(sl.player, s.season).includes(q))));
  allNbaState.page = 1;
  renderAllNba();
}
function allNbaTeamsHtml(s) {
  return s.teams.map(t => `<div class="allnba-team-row">
    <div class="allnba-team-label">${['1ST TEAM','2ND TEAM','3RD TEAM'][t.team-1]||t.team+'TH'}</div>
    <div>${t.slots.map(sl => `<div class="allnba-slot${allNbaHit(sl.player, s.season) ? ' hit' : ''}">
      <span class="allnba-pos">${sl.pos}</span>
      <span class="allnba-player">${nameLink(sl.player, {season: s.season})}</span>
    </div>`).join('')}</div>
  </div>`).join('');
}
function renderAllNba() {
  const { filtered, page, perPage } = allNbaState;
  const slice = filtered.slice((page-1)*perPage, page*perPage);
  document.getElementById('allNbaContent').innerHTML = slice.map(s => `
    <div class="allnba-season">
      <div class="allnba-season-title">${seasonLink(s.season, 'Season ' + seasonLabel(s.season))}</div>
      ${allNbaTeamsHtml(s)}
    </div>`).join('');
  renderPag('allNbaPag', filtered.length, perPage, page, 'goAllNbaPage');
}
function goAllNbaPage(p) { allNbaState.page = p; renderAllNba(); }

// =====================================================================
// DECADE TEAMS
// =====================================================================
function formatDecadeVal(v) {
  if (!v) return '';
  const s = String(v);
  const m = s.match(/^(.+?)\s*\((\d+)\)\s*$/);
  if (m) return `<span style="display:flex;justify-content:space-between;align-items:center;gap:12px;"><span>${m[1].trim()}</span><span class="di-count">${m[2]}&#215;</span></span>`;
  return `<span>${s}</span>`;
}
function decadeInfoItem(label, vals) {
  const validVals = (vals||[]).filter(Boolean);
  if (!validVals.length) return '';
  return `<div class="decade-info-item">
    <div class="di-label">${label}</div>
    <div class="di-val">${validVals.map(v=>formatDecadeVal(v)).join('')}</div>
  </div>`;
}
// One decade at a time, newest first, with older / newer arrows
const decadeState = { i: 0 };
function setDecade(i) { decadeState.i = Number(i); initDecades(); }
function initDecades() {
  const el = document.getElementById('decadeGrid'); if (!el) return;
  const list = [...DB.decades].sort((a, b) => (decadeStart(b) || 0) - (decadeStart(a) || 0));
  if (!list.length) { el.innerHTML = ''; return; }
  const i = decadeState.i = Math.min(Math.max(decadeState.i, 0), list.length - 1);
  const nav = `<div class="season-nav decade-nav"><button class="icon-btn" onclick="setDecade(${i + 1})" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Older decade">←<span class="nav-word"> Older</span></button>
    <select onchange="setDecade(this.value)" aria-label="Decade">${list.map((d, j) => `<option value="${j}"${j === i ? ' selected' : ''}>${d.decade}${d.era ? ' — ' + d.era : ''}</option>`).join('')}</select>
    <button class="icon-btn" onclick="setDecade(${i - 1})" ${i === 0 ? 'disabled' : ''} aria-label="Newer decade"><span class="nav-word">Newer </span>→</button></div>`;
  // Side list (desktop): every decade with its Glory Score leader
  const side = `<div class="chart-card rb-card decade-side"><div class="chart-title">${icon('calendar')} All Decades</div>${list.map((d, j) => {
    const st = decadeStart(d), top = st === null || isNaN(st) ? null : decadeRace(Math.min(st + 9, DB.latestSeason || st + 9)).list[0];
    return `<div class="decade-pick${j === i ? ' on' : ''}" role="button" tabindex="0" onclick="if(!event.target.closest('a'))setDecade(${j})" onkeydown="if(event.key==='Enter')setDecade(${j})"><b>${String(d.decade).replace(/\s*Era$/i, '')}</b><span class="dp-era">${d.era || ''}</span>${top ? `<span class="dp-top">${nameLink(top.p.Player)} <em>${top.score}</em></span>` : ''}</div>`; }).join('')}</div>`;
  el.innerHTML = `<div class="decade-main">` + nav + [list[i]].map(d => {
    const chip = (name, cls, posLabel) => {
      const p = resolvePlayer(name);
      const click = p ? ` onclick="openPlayerModal('${jsArg(p.Player)}')"` : '';
      const title = p && p.Player !== name ? ` title="${p.Player}"` : '';
      const pos = posLabel ? `<span class="chip-pos">${posLabel}</span>` : '';
      return `<div class="decade-chip ${cls}${p ? '' : ' unlinked'}"${click}${title}>${pos}${name}</div>`;
    };
    const starterHtml = d.starter.map((name, i) => chip(name, 'starter', d.positions[i])).join('');
    const subHtml = d.subs.map(name => chip(name, 'sub')).join('');
    const infoHtml = [
      decadeInfoItem('Best Franchise', [d.info.franchise1, d.info.franchise2].filter(Boolean)),
      decadeInfoItem('Decade MVP', d.info.mvpList || []),
      decadeInfoItem('Decade DPOY', d.info.dotyList || []),
    ].join('');
    return `<div class="decade-card">
      <div class="decade-name">${d.decade}${d.era?' — '+d.era:''}</div>
      ${d.starter.length ? `<div class="decade-label">Starting Five</div><div class="decade-player-chips">${starterHtml}</div>` : ''}
      ${d.subs.length ? `<div class="decade-label">Bench</div><div class="decade-player-chips">${subHtml}</div>` : ''}
      ${(() => { const st = decadeStart(d); if (st === null || isNaN(st)) return ''; const r = decadeRace(Math.min(st + 9, DB.latestSeason || st + 9)).list;
        return r.length ? `<div class="dc-glory"><div class="dc-glory-list"><span class="dc-glory-k">Glory Score</span>${r.slice(0, 3).map((e, i) => `<span><b>${i + 1}</b> ${nameLink(e.p.Player)} <em>${e.score}</em></span>`).join('')}</div></div>` : ''; })()}
      ${infoHtml ? `<div class="decade-info">${infoHtml}</div>` : ''}
    </div>`;
  }).join('') + `</div>` + side;
}

// =====================================================================
// ERAS: how the game was played in each decade, split by Guards | Wings | Bigs
// =====================================================================
// Each player counts in the decade of his career's middle season; 1950s–70s are one Early Era (few players)
const ERA_POS = [['G', 'Guards', 'var(--p1)'], ['W', 'Wings', 'var(--p3)'], ['B', 'Bigs', 'var(--p2)']];
const ERA_METRICS = [
  ['par3', '3PT Share', p => { const v = advStats(p).par3; return v === null ? null : v * 100; }, v => v.toFixed(0) + '%'],
  ['ts', 'TS%', p => { const v = advStats(p).ts; return v === null ? null : v * 100; }, v => v.toFixed(1)],
  ['pts', 'PPG', p => perGame(p, 'PTS'), v => v.toFixed(1)],
  ['reb', 'RPG', p => perGame(p, 'REB'), v => v.toFixed(1)],
  ['ast', 'APG', p => perGame(p, 'AST'), v => v.toFixed(1)]];
// Style tag: the stat furthest from the average decade (in spreads, Early Era left out of the average), when at least one spread away
const ERA_TAGS = { par3: ['Three-Point Era', 'Inside Era'], ts: ['Efficiency Era', 'Grind-It-Out Era'], pts: ['Scoring Era', 'Low-Scoring Era'],
  reb: ['Big Man Era', 'Perimeter Era'], ast: ['Passing Era', 'Isolation Era'] };
let eraMetric = 'par3', eraPick = [];
// Era chips: none = every decade card, one = that decade, two or three = side-by-side compare (a fourth replaces the oldest pick)
function toggleEra(k) {
  if (k === null) eraPick = [];
  else if (eraPick.includes(k)) eraPick = eraPick.filter(x => x !== k);
  else { eraPick.push(k); if (eraPick.length > 3) eraPick.shift(); }
  renderEras();
}
function eraKey(p) { const m = careerMid(p); if (m === null) return null; const d = Math.floor((m - 1) / 10) * 10; return d < 1980 ? 'Early' : d + 's'; }
function eraData() {
  return cached('eraData', () => {
    const by = {};
    everyPlayer().filter(hasAvg).forEach(p => { const k = eraKey(p), g = styleGroup(p); if (!k || !g) return; (by[k] = by[k] || []).push(p); });
    const keys = Object.keys(by).sort((a, b) => (a === 'Early' ? 0 : parseInt(a)) - (b === 'Early' ? 0 : parseInt(b)));
    const avg = (xs, f) => { const v = xs.map(f).filter(v => v !== null && v !== undefined && !isNaN(v)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const rows = keys.map(k => {
      const players = by[k], pos = {}, bal = {};
      ERA_POS.forEach(([g]) => { const xs = players.filter(p => styleGroup(p) === g); pos[g] = { n: xs.length, v: Object.fromEntries(ERA_METRICS.map(([m, , f]) => [m, xs.length ? avg(xs, f) : null])) }; });
      // Balanced: the mean of the three position means, so the player mix does not move it
      ERA_METRICS.forEach(([m]) => { const v = ERA_POS.map(([g]) => pos[g].v[m]).filter(v => v !== null); bal[m] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; });
      const types = {}; players.forEach(p => { const t = (styleRanking(p)[0] || {}).name; if (t) types[t] = (types[t] || 0) + 1; });
      const start = k === 'Early' ? null : parseInt(k), d = start === null ? null : (DB.decades || []).find(x => decadeStart(x) === start);
      return { key: k, players, pos, bal, types: Object.entries(types).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3),
        face: d ? eraPlayer(d) : null, name: d ? eraName(d) : '' };
    });
    ERA_METRICS.forEach(([m]) => {
      const v = rows.filter(r => r.key !== 'Early').map(r => r.bal[m]).filter(v => v !== null), mean = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) || 1;
      rows.forEach(r => { r.z = r.z || {}; r.z[m] = r.bal[m] === null ? 0 : (r.bal[m] - mean) / sd; });
    });
    rows.forEach(r => { const [m, z] = Object.entries(r.z).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]; r.tag = Math.abs(z) >= 1 ? ERA_TAGS[m][z >= 0 ? 0 : 1] : 'Balanced Era'; });
    return rows;
  });
}
function setEraMetric(m) { eraMetric = m; renderEras(); }
function eraChartSvg(rows, m) {
  const fmt = ERA_METRICS.find(x => x[0] === m)[3];
  const W = 360, H = 190, L = 34, R = 8, T = 10, B = 24, n = rows.length;
  const vals = rows.flatMap(r => [...ERA_POS.map(([g]) => r.pos[g].v[m]), r.bal[m]]).filter(v => v !== null);
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * 0.08 || 1; lo = Math.max(0, lo - pad); hi += pad;
  const x = i => L + (W - L - R) * (n === 1 ? 0.5 : i / (n - 1)), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const ticks = [0, 1, 2, 3].map(i => lo + (hi - lo) * i / 3);
  const line = (get, color, dash) => { let d = '', open = false; rows.forEach((r, i) => { const v = get(r); if (v === null) { open = false; return; } d += (open ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); open = true; });
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${dash ? 1.5 : 2.2}" ${dash ? 'stroke-dasharray="4 3"' : ''} stroke-linejoin="round"/>`; };
  const dots = ([g, , color]) => rows.map((r, i) => { const c = r.pos[g], v = c.v[m]; if (v === null) return '';
    return `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.2" fill="${c.n < 3 ? 'var(--surface)' : color}" stroke="${color}" stroke-width="1.6"><title>${r.key} ${g === 'G' ? 'Guards' : g === 'W' ? 'Wings' : 'Bigs'}: ${fmt(v)} (${c.n})</title></circle>`; }).join('');
  const step = (W - L - R) / Math.max(1, n - 1);
  const bands = rows.map((r, i) => eraPick.includes(r.key) ? `<rect x="${(x(i) - step / 2).toFixed(1)}" y="${T}" width="${step.toFixed(1)}" height="${H - T - B}" class="era-band"/>` : '').join('');
  return `<svg class="era-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${m} by decade">${bands}
    ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="era-grid"/><text x="${L - 4}" y="${(y(t) + 3).toFixed(1)}" class="era-ax" text-anchor="end">${fmt(t)}</text>`).join('')}
    ${rows.map((r, i) => `<text x="${x(i).toFixed(1)}" y="${H - 6}" class="era-ax${eraPick.includes(r.key) ? ' era-ax-on' : ''}" text-anchor="middle">${r.key === 'Early' ? 'Early' : "'" + r.key.slice(2, 4)}</text>`).join('')}
    ${line(r => r.bal[m], 'var(--ink-3)', true)}
    ${ERA_POS.map(([g, , color]) => line(r => r.pos[g].v[m], color)).join('')}
    ${ERA_POS.map(dots).join('')}
  </svg>`;
}
function renderEras() {
  const el = document.getElementById('erasContent'); if (!el || !dataLoaded) return;
  const rows = eraData(), cell = (m, v) => v === null ? '–' : ERA_METRICS.find(x => x[0] === m)[3](v);
  el.innerHTML = `<div class="card era-top">
      <div class="seg era-seg">${ERA_METRICS.map(([m, l]) => `<button class="${m === eraMetric ? 'active' : ''}" onclick="setEraMetric('${m}')">${l}</button>`).join('')}</div>
      ${eraChartSvg(rows, eraMetric)}
      <div class="fp-legend era-legend">${ERA_POS.map(([, l, c]) => `<span class="fp-key"><i style="background:${c}"></i>${l}</span>`).join('')}<span class="fp-key era-bal"><i></i>All</span><span class="fp-key era-few"><i></i>Under 3 players</span></div>
    </div>
    <div class="era-chips"><button class="${eraPick.length ? '' : 'on'}" onclick="toggleEra(null)">All</button>${rows.slice().reverse().map(r => `<button class="${eraPick.includes(r.key) ? 'on' : ''}" onclick="toggleEra('${r.key}')">${r.key === 'Early' ? 'Early' : "'" + r.key.slice(2)}</button>`).join('')}</div>
    ${eraPick.length >= 2 ? eraCompareHtml(rows.filter(r => eraPick.includes(r.key)).reverse()) : ''}
    <div class="era-list">${(eraPick.length === 1 ? rows.filter(r => r.key === eraPick[0]) : eraPick.length ? [] : rows.slice().reverse()).map(r => `
      <div class="card era-card">
        <div class="era-head"><span class="era-dec">${r.key === 'Early' ? 'Early Era' : r.key}</span><span class="era-tag">${r.tag}</span><span class="era-n">${r.players.length} players</span></div>
        ${r.face ? `<div class="era-face">${icon('crown')}<b>${nameLink(r.face.Player)}</b><span>| ${r.name} Era</span></div>` : ''}
        <table class="era-table"><thead><tr><th></th>${ERA_METRICS.map(([, l]) => `<th>${l === '3PT Share' ? '3PT' : l}</th>`).join('')}</tr></thead><tbody>
          ${ERA_POS.map(([g, l, c]) => { const p = r.pos[g]; return `<tr class="${p.n < 3 ? 'era-thin' : ''}"><td><i style="background:${c}"></i>${l} <span>${p.n}</span></td>${ERA_METRICS.map(([m]) => `<td>${cell(m, p.v[m])}</td>`).join('')}</tr>`; }).join('')}
        </tbody></table>
        <div class="era-types">${r.types.map(([t, n]) => `<span>${STYLE_NOUN[t] || t} <b>${n}</b></span>`).join('<i>|</i>')}</div>
      </div>`).join('')}</div>`;
}
// Two or three decades side by side: every stat for each position and the All average, the higher value marked
function eraCompareHtml(sel) {
  const fmtOf = m => ERA_METRICS.find(x => x[0] === m)[3];
  const lines = [...ERA_POS.map(([g, l, c]) => ({ l, c, get: (r, m) => r.pos[g].v[m], n: r => r.pos[g].n })), { l: 'All', c: null, get: (r, m) => r.bal[m], n: r => r.players.length }];
  return `<div class="era-cmp era-cmp${sel.length}">
    <div class="era-cmp-heads">${sel.map(r => `<div class="era-cmp-head"><span class="era-dec">${r.key === 'Early' ? 'Early' : r.key}</span><span class="era-tag">${r.tag}</span>
      <span class="era-cmp-face">${r.face ? `${icon('crown')}${nameLink(r.face.Player, sel.length === 3 ? { label: r.name } : {})}` : '&nbsp;'}</span><span class="era-n">${r.players.length} players</span></div>`).join('')}</div>
    ${ERA_METRICS.map(([m, l]) => `<div class="era-cmp-sec">${l}</div>
      <table class="era-cmp-table">${lines.map(ln => { const v = sel.map(r => ln.get(r, m)), best = Math.max(...v.filter(x => x !== null));
        return `<tr class="${ln.c ? '' : 'era-all'}"><td>${ln.c ? `<i style="background:${ln.c}"></i>` : ''}${ln.l}</td>${sel.map((r, i) => `<td class="${v[i] === best && sel.length > 1 && v.filter(x => x === best).length === 1 ? 'era-hi' : ''}${ln.c && ln.n(r) < 3 ? ' era-few-v' : ''}">${v[i] === null ? '–' : fmtOf(m)(v[i])}</td>`).join('')}</tr>`; }).join('')}</table>`).join('')}
    <div class="era-cmp-sec">Top play types</div>
    <div class="era-cmp-types">${sel.map(r => `<div>${r.types.map(([t, n]) => `<span>${(STYLE_NOUN[t] || t).replace(/-/g, '\u2011')}&nbsp;<b>${n}</b></span>`).join('')}</div>`).join('')}</div>
  </div>`;
}
