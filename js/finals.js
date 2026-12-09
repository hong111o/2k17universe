// 2K17 NBA Stats Database · Finals page (every Finals head to head, upsets, matchups, rivalries)
// and the Finals card on player pages. Built from NBA History: Finals, Champion Stars, Runner-Up Stars.

// One entry per Finals: both teams and their listed stars ("Name (rating)")
const UPSET_EDGE = 3.5;
function finalsData() {
  return cached('finalsData', () => DB.history.map(h => {
    const yr = Number(h.Season), { champ, ru } = finalsTeams(yr);
    if (isNaN(yr) || !champ || !ru) return null;
    const stars = list => list.filter(x => x && x !== '-').map(x => {
      const m = String(x).match(/^(.*?)\s*\((\d+)\)\s*$/), name = (m ? m[1] : String(x)).trim();
      const p = resolvePlayer(name, yr);
      return { name, key: p ? p.Player : name, p, r: m ? Number(m[2]) : null };
    });
    const cs = stars([h.Star1, h.Star2, h.Star3]), rs = stars([h.RU1, h.RU2, h.RU3]);
    const top = s => s.length && s[0].r !== null ? Math.max(...s.filter(x => x.r !== null).map(x => x.r)) : null;
    const ct = top(cs), rt = top(rs);
    // Star power: each listed star adds the points they are rated above 80; the 3rd star counts half,
    // since many teams list only two (three 95s = 37.5 still beat a 97 + 88 = 25)
    const power = s => { const v = s.map(x => Math.max(0, (x.r ?? 80) - 80)).sort((a, b) => b - a); return (v[0] || 0) + (v[1] || 0) + 0.5 * (v[2] || 0); };
    const cp = power(cs), rp = power(rs);
    // Regular-season win gap (82 games), when both teams have a record
    const st = seasonStandings(yr), cr = st.find(r => r.team === champ), rr = st.find(r => r.team === ru);
    const pct = r => r.w / Math.max(1, r.w + r.l), wins = cr && rr ? Math.round((pct(rr) - pct(cr)) * 82) : null;
    // Favorite edge: half stars, half record (an injury can sink a record, a thin star list can hide depth).
    // Without a record only the star half counts. Upset: the runner-up's edge was 3.5 or more
    const edge = cs.length && rs.length ? 0.5 * (rp - cp) + 0.5 * (wins ?? 0) : 0;
    const upset = edge >= UPSET_EDGE ? edge : 0;
    return { yr, h, champ, ru, score: finalsScore(h), cs, rs, ct, rt, cp, rp, cr, rr, wins, edge, upset, fmvp: h.FMVP && h.FMVP !== '-' ? h.FMVP : null };
  }).filter(Boolean).sort((a, b) => b.yr - a.yr));
}
// Star duels: each team's top listed star against the other's, met in two or more Finals
function finalsRivalries() {
  return cached('finalsRivalries', () => {
    const pairs = {};
    const best = s => [...s].sort((a, b) => (b.r ?? 0) - (a.r ?? 0)).slice(0, 1);
    finalsData().forEach(f => best(f.cs).forEach(a => best(f.rs).forEach(b => {
      const [x, y] = [a.key, b.key].sort(), k = x + '|' + y;
      const e = (pairs[k] = pairs[k] || { x, y, n: 0, wins: { [x]: 0, [y]: 0 }, yrs: [] });
      e.n++; e.wins[a.key]++; e.yrs.push(f.yr);
    })));
    return Object.values(pairs).filter(e => e.n >= 2).sort((a, b) => b.n - a.n || Math.max(...b.yrs) - Math.max(...a.yrs));
  });
}
// Franchise pairs that met in the Finals more than once
function finalsMatchups() {
  return cached('finalsMatchups', () => {
    const m = {};
    finalsData().forEach(f => {
      const [x, y] = [f.champ, f.ru].sort(), k = x + '|' + y;
      const e = (m[k] = m[k] || { x, y, n: 0, wins: { [x]: 0, [y]: 0 }, yrs: [] });
      e.n++; e.wins[f.champ]++; e.yrs.push(f.yr);
    });
    return Object.values(m).filter(e => e.n >= 2).sort((a, b) => b.n - a.n || Math.max(...b.yrs) - Math.max(...a.yrs));
  });
}
// Finals won and lost by each franchise
function finalsByFranchise() {
  return cached('finalsByFranchise', () => {
    const t = {};
    finalsData().forEach(f => { (t[f.champ] = t[f.champ] || { w: 0, l: 0 }).w++; (t[f.ru] = t[f.ru] || { w: 0, l: 0 }).l++; });
    return Object.entries(t).map(([team, r]) => ({ team, ...r })).sort((a, b) => (b.w + b.l) - (a.w + a.l) || b.w - a.w);
  });
}

// Finals page: tabs, 10 rows a page
const FINALS_PAGE = 10;
const finalsState = { tab: 'all', q: '', page: 0 };
function setFinalsTab(t) { finalsState.tab = t; finalsState.page = 0; renderFinals(); }
function setFinalsFilter(f) { setFinalsTab(f === 'upsets' ? 'upsets' : 'all'); }
function onFinalsSearch(v) { finalsState.q = v.toLowerCase(); finalsState.page = 0; renderFinalsList(); }
function setFinalsPage(d) {
  finalsState.page += d; renderFinalsList();
  const t = document.querySelector('#finalsContent .fx-tabs'); if (t && t.getBoundingClientRect().top < 0) scrollTo({ top: scrollY + t.getBoundingClientRect().top - 140 });
}
function finalsPager(pages) {
  return pages > 1 ? `<div class="dr-pager"><button class="icon-btn" onclick="setFinalsPage(-1)" ${finalsState.page ? '' : 'disabled'} aria-label="Previous page">←<span class="nav-word"> Prev</span></button>
    <span>${finalsState.page + 1} / ${pages}</span>
    <button class="icon-btn" onclick="setFinalsPage(1)" ${finalsState.page < pages - 1 ? '' : 'disabled'} aria-label="Next page"><span class="nav-word">Next </span>→</button></div>` : '';
}

// Star chips for one side of a Finals, each with the role the legacy score gives it
function finalsStars(list, yr, roleMap) {
  if (!list.length) return '<span class="muted">No stars listed</span>';
  return list.map(s => {
    const role = s.p && (legacyContext()[roleMap][s.p.Player] || []).find(r => r.yr === yr);
    return `<span class="fx-star">${nameLink(s.name, { season: yr })}${s.r !== null ? ` <b>${s.r}</b>` : ''}${role ? `<i>${role.label}</i>` : ''}</span>`;
  }).join('');
}
// One team's record and star power, shown beside its name
function finalsMeta(f, power, rec) {
  if (!(f.cs.length && f.rs.length) && !rec) return '';
  return `<div class="fx-meta">${rec ? `<b>${rec.w}-${rec.l}</b>` : ''}${f.cs.length && f.rs.length ? `<span>star power ${power}</span>` : ''}</div>`;
}
function finalsCard(f) {
  return `<div class="fx-card${f.upset ? ' fx-upset' : ''}">
    <div class="fx-head" onclick="if(!event.target.closest('a'))this.parentNode.classList.toggle('open')"><span class="fx-season">${seasonLink(f.yr)}</span>${f.upset ? `<span class="fx-badge" title="The runner-up was the favorite by ${f.upset} (half star power, half record)">Upset</span>` : ''}<span class="fx-score">${f.h.Finals || ''}</span><span class="fx-caret" aria-hidden="true"></span></div>
    <div class="fx-sides">
      <div class="fx-side fx-win">${finalsMeta(f, f.cp, f.cr)}<div class="fx-team">${icon('trophy', 'ic-champ')} ${teamIn(f.champ, f.yr)}</div><div class="fx-stars">${finalsStars(f.cs, f.yr, 'roles')}</div>
        ${f.fmvp ? `<div class="fx-fmvp">Finals MVP · ${nameLink(f.fmvp, { season: f.yr })}</div>` : ''}</div>
      <div class="fx-side fx-lose">${finalsMeta(f, f.rp, f.rr)}<div class="fx-team">${icon('trophy', 'ic-silver')} ${teamIn(f.ru, f.yr)}</div><div class="fx-stars">${finalsStars(f.rs, f.yr, 'ruRoles')}</div></div>
    </div></div>`;
}
function finalsMatches(f) {
  const q = finalsState.q;
  if (finalsState.tab === 'upsets' && !f.upset) return false;
  if (!q) return true;
  return String(f.yr).includes(q) || seasonLabel(f.yr).includes(q) || [f.champ, f.ru].some(t => t.toLowerCase().includes(q)) ||
    [...f.cs, ...f.rs].some(s => s.name.toLowerCase().includes(q)) || String(f.h.Finals || '').toLowerCase().includes(q);
}
// The current tab's rows: Finals cards, or one of the ranked lists
function finalsTabRows() {
  const rivRow = e => { const [a, b] = [e.x, e.y]; return `<div class="rb-row"><span class="rb-rank">${e.n}</span><span class="rb-main">${nameLink(a)} <span class="muted">vs</span> ${nameLink(b)}</span>
    <span class="rb-val">${e.wins[a]}–${e.wins[b]}</span><span class="rb-sub">${e.yrs.slice().sort((p, q) => p - q).map(y => seasonLink(y)).join(', ')}</span></div>`; };
  const muRow = e => `<div class="rb-row"><span class="rb-rank">${e.n}</span><span class="rb-main">${teamLink(e.x, teamCode(e.x))} <span class="muted">vs</span> ${teamLink(e.y, teamCode(e.y))}</span>
    <span class="rb-val">${e.wins[e.x]}–${e.wins[e.y]}</span><span class="rb-sub">last met ${seasonLabel(Math.max(...e.yrs))}</span></div>`;
  const t = finalsState.tab;
  if (t === 'rivals') return { title: `${icon('people')} Finals Rivalries`, rows: finalsRivalries().map(rivRow), none: 'No two stars have met twice yet.' };
  if (t === 'matchups') return { title: `${icon('trophy', 'ic-champ')} Most Common Finals`, rows: finalsMatchups().map(muRow), none: 'No repeat matchups yet.' };
  if (t === 'teams') return { title: `${icon('list')} Finals Record by Franchise`, rows: finalsByFranchise().map((r, i) => `<div class="rb-row"><span class="rb-rank">${i + 1}</span><span class="rb-main">${teamLink(r.team)}</span><span class="rb-val">${r.w}–${r.l}</span><span class="rb-sub">${r.w + r.l} Finals</span></div>`), none: 'No Finals yet.' };
  return { cards: true, rows: finalsData().filter(finalsMatches).map(finalsCard), none: 'No Finals match.' };
}
function renderFinalsList() {
  const el = document.getElementById('finalsList'); if (!el) return;
  const { cards, title, rows, none } = finalsTabRows(), pages = Math.max(1, Math.ceil(rows.length / FINALS_PAGE));
  finalsState.page = Math.min(Math.max(finalsState.page, 0), pages - 1);
  const page = rows.slice(finalsState.page * FINALS_PAGE, (finalsState.page + 1) * FINALS_PAGE).join('') || `<p class="muted">${none}</p>`;
  const cnt = document.getElementById('finalsCount'); if (cnt) cnt.textContent = `${rows.length} Finals`;
  el.innerHTML = (cards ? `<div class="fx-list">${page}</div>` : `<div class="chart-card rb-card fx-rank"><div class="chart-title">${title}</div>${page}</div>`) + finalsPager(pages);
}
function renderFinals() {
  const all = finalsData();
  if (!all.length) { document.getElementById('finalsContent').innerHTML = '<p class="muted">No Finals in NBA History yet.</p>'; return; }
  const upsets = all.filter(f => f.upset), riv = finalsRivalries(), mu = finalsMatchups();
  const hasRu = all.some(f => f.rs.length);
  const tile = (label, value, sub) => `<div class="stat-card"><div class="label">${label}</div><div class="value value-name">${value}</div><div class="sub">${sub || '&nbsp;'}</div></div>`;
  const biggest = [...upsets].sort((a, b) => b.upset - a.upset || b.yr - a.yr)[0];
  const tabs = [['all', 'All'], ...(hasRu ? [['upsets', 'Upsets'], ['rivals', 'Rivals']] : []), ['matchups', 'Matchups'], ['teams', 'Teams']];
  if (!tabs.some(t => t[0] === finalsState.tab)) finalsState.tab = 'all';
  const listTab = finalsState.tab === 'all' || finalsState.tab === 'upsets';
  document.getElementById('finalsContent').innerHTML = `
    <div class="stats-cards fx-tiles">
      ${tile('Finals played', all.length, `${seasonLabel(all[all.length - 1].yr)} to ${seasonLabel(all[0].yr)}`)}
      ${hasRu ? tile('Upsets', upsets.length, biggest ? `biggest: ${seasonLabel(biggest.yr)}, ${teamCode(biggest.champ)} over ${teamCode(biggest.ru)}` : '') : ''}
      ${mu[0] ? tile('Most common Finals', `${teamCode(mu[0].x)} vs ${teamCode(mu[0].y)}`, `${mu[0].n} times`) : ''}
      ${riv[0] ? (() => { const sx = riv[0].x.split(' ').pop(), sy = riv[0].y.split(' ').pop(), same = sx === sy;
        return tile('Top Finals rivalry', same ? `${riv[0].x} vs ${riv[0].y}` : `${sx} vs ${sy}`, `${riv[0].n} Finals, ${riv[0].wins[riv[0].x]}–${riv[0].wins[riv[0].y]}`); })() : ''}
    </div>
    <div class="seg dr-tabs fx-tabs" style="--n:${tabs.length}">${tabs.map(([k, l]) => `<button class="${finalsState.tab === k ? 'active' : ''}" onclick="setFinalsTab('${k}')">${l}</button>`).join('')}</div>
    ${listTab ? `<div class="toolbar fx-toolbar"><div class="search-wrap"><span class="icon"><svg class="ic"><use href="#i-search"/></svg></span><input type="text" placeholder="Search season, team, player..." value="${finalsState.q}" oninput="onFinalsSearch(this.value)" aria-label="Search Finals"></div>
      <span class="muted fx-count" id="finalsCount"></span></div>` : ''}
    <div id="finalsList"></div>`;
  renderFinalsList();
}

// Player page: every Finals the player was a listed star in (or Finals MVP), with the opponents
function playerFinalsHtml(p) {
  const rows = [];
  finalsData().forEach(f => {
    const won = f.cs.some(s => s.p === p) || (f.fmvp && resolvePlayer(f.fmvp, f.yr) === p), lost = f.rs.some(s => s.p === p);
    if (won) rows.push({ f, won: true, opp: f.ru, oppStars: f.rs });
    else if (lost) rows.push({ f, won: false, opp: f.champ, oppStars: f.cs });
  });
  if (!rows.length) return '';
  const w = rows.filter(r => r.won).length, l = rows.length - w;
  // Who they met most: opposing listed stars across their Finals
  const met = {};
  rows.forEach(r => r.oppStars.forEach(s => { const e = (met[s.key] = met[s.key] || { name: s.name, n: 0, w: 0 }); e.n++; if (r.won) e.w++; }));
  const rivals = Object.values(met).filter(e => e.n >= 2).sort((a, b) => b.n - a.n).slice(0, 3);
  // Score from the player's side: a 4-2 loss reads 2–4
  const score = r => { const m = String(r.f.score).match(/(\d+)\D+(\d+)/); return m ? (r.won ? `${m[1]}–${m[2]}` : `${m[2]}–${m[1]}`) : ''; };
  return `<div class="chart-card pf-card"><div class="chart-title" title="Finals where the player is listed as a champion or runner-up star, or was Finals MVP">${icon('trophy', 'ic-champ')} Finals</div>
    <div class="pf-sum fold-keep"><span class="pf-tally"><b class="pf-wn">${w}</b> won</span><span class="pf-tally"><b>${l}</b> lost</span></div>
    <div class="pf-list">${rows.sort((a, b) => b.f.yr - a.f.yr).map(r => `<div class="pf-row">
      <span class="pf-season">${seasonLink(r.f.yr)}</span>
      <span class="pf-res ${r.won ? 'pf-w' : 'pf-l'}">${r.won ? 'W' : 'L'}</span>
      <span class="pf-opp"><span class="pf-team">${r.won ? 'over' : 'to'} ${teamIn(r.opp, r.f.yr, teamCode(r.opp))}</span>${r.oppStars.length ? `<span class="pf-stars">${r.oppStars.map(s => `<span class="nm">${s.name}</span>`).join(', ')}</span>` : ''}</span>
      <span class="pf-score">${score(r)}</span></div>`).join('')}</div>
    ${rivals.length ? `<div class="pf-rivals"><span>Most-met</span> ${rivals.map(e => `${nameLink(e.name)} <span class="muted">${e.w}–${e.n - e.w}</span>`).join(' · ')}</div>` : ''}</div>`;
}

// =====================================================================
// EAST VS WEST: titles, Finals, awards and how balanced each conference was
// A team's conference is the one it played in that season (its record), or today's when that season has no record.
// =====================================================================
function confAt(team, yr) { const r = seasonStandings(yr).find(x => x.team === team); return (r && r.conf) || (DB.teams.find(x => x.Team === team) || {}).Conference || ''; }
const ewState = { decs: null };
// Decades to compare: all by default; tapping one while all are on picks just that one
function toggleEwDecade(d) { d = Number(d); const all = ewState.all || []; let s = new Set(ewState.decs || []);
  if (s.size === all.length) s = new Set([d]); else { s.has(d) ? s.delete(d) : s.add(d); if (!s.size) s = new Set(all); } ewState.decs = [...s]; renderEastWest(); }
function setEwDecades(list) { ewState.decs = list; renderEastWest(); }
function renderEastWest() {
  const el = document.getElementById('ewContent'); if (!el) return;
  const F = finalsData().slice().sort((a, b) => a.yr - b.yr); if (!F.length) { el.innerHTML = '<p class="muted">No Finals yet.</p>'; return; }
  const side = k => k === 'EAST' ? 'E' : k === 'WEST' ? 'W' : 'O', dec = y => Math.floor(y / 10) * 10;
  const fin = F.map(f => ({ ...f, cc: side(confAt(f.champ, f.yr)) }));
  const decs = [...new Set(fin.map(f => dec(f.yr)))].sort((a, b) => b - a);
  ewState.all = decs; if (!ewState.decs || !ewState.decs.some(d => decs.includes(d))) ewState.decs = [...decs];
  const chosen = decs.filter(d => ewState.decs.includes(d)), allOn = chosen.length === decs.length, inSel = y => chosen.includes(dec(y));
  const fs = fin.filter(f => inSel(f.yr)), n = k => fs.filter(f => f.cc === k).length, te = n('E'), tw = n('W');
  // Title runs inside the chosen seasons
  let cur = null; const best = { E: 0, W: 0 }; fs.forEach(f => { cur = cur && cur.k === f.cc && cur.end === f.yr - 1 ? { ...cur, end: f.yr, n: cur.n + 1 } : { k: f.cc, end: f.yr, n: 1 }; if (best[cur.k] !== undefined) best[cur.k] = Math.max(best[cur.k], cur.n); });
  const champs = { E: new Set(), W: new Set() }, finalists = { E: new Set(), W: new Set() };
  fs.forEach(f => { const rc = side(confAt(f.ru, f.yr)); if (champs[f.cc]) { champs[f.cc].add(f.champ); finalists[f.cc].add(f.champ); } if (finalists[rc]) finalists[rc].add(f.ru); });
  const aw = [['MVP', 'MVP'], ['FMVP', 'Finals MVP'], ['DPOY', 'DPOY'], ['ROTY', 'Rookie of the Year']].map(([k, l]) => {
    const c = { E: 0, W: 0, any: 0 }; DB.history.filter(h => inSel(Number(h.Season))).forEach(h => { const t = h[k + 'Team'] && fullTeamName(h[k + 'Team']); if (t && h[k] && h[k] !== '-') { c.any++; const sd = side(confAt(t, Number(h.Season))); if (c[sd] !== undefined) c[sd]++; } });
    return [l, c]; }).filter(([, c]) => c.any);
  const m = { E: { best: 0, fifty: 0, top: [], eighth: [] }, W: { best: 0, fifty: 0, top: [], eighth: [] } }; let nRec = 0;
  standingsSeasons().filter(inSel).forEach(y => { const st = seasonStandings(y), b = [...st].sort((a, c) => c.raw - a.raw)[0]; nRec++; if (b && m[side(b.conf)]) m[side(b.conf)].best++;
    ['EAST', 'WEST'].forEach(k => { const r = st.filter(x => x.conf === k).sort((a, c) => c.raw - a.raw), s2 = m[side(k)], pct = x => x.w / Math.max(1, x.w + x.l) * 82; if (!r.length) return;
      s2.fifty += r.filter(x => pct(x) >= 50).length; s2.top.push(pct(r[0])); if (r.length >= 8) s2.eighth.push(pct(r[7])); }); });
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const row = (lbl, e, w, fmt = v => v, lowWins) => { if (e === null || w === null) return ''; const ew = lowWins ? e < w : e > w, ww = lowWins ? w < e : w > e;
    return `<div class="ew-row"><b class="${ew ? 'win' : ''}">${fmt(e)}</b><span>${lbl}</span><b class="${ww ? 'win' : ''}">${fmt(w)}</b></div>`; };
  const e1 = avg(m.E.top), w1 = avg(m.W.top), e8 = avg(m.E.eighth), w8 = avg(m.W.eighth);
  const decRow = d => { const x = fin.filter(f => dec(f.yr) === d), e = x.filter(f => f.cc === 'E').length, w = x.filter(f => f.cc === 'W').length, o = x.length - e - w;
    return `<div class="ew-dec${!allOn && chosen.includes(d) ? ' sel' : ''}" role="button" tabindex="0" onclick="toggleEwDecade(${d})"><span class="ew-y">${d}s</span><span class="ew-n e">${e}</span>
      <div class="ew-bar"><i class="e" style="flex:${e}"></i><i class="w" style="flex:${w}"></i>${o ? `<i class="o" style="flex:${o}"></i>` : ''}</div><span class="ew-n w">${w}</span></div>`; };
  el.innerHTML = `<div class="chart-card ew-top"><div class="ew-slim"><span class="e"><b>${te}</b> East</span><span class="w">West <b>${tw}</b></span></div>
      <div class="ew-thin"><i class="e" style="width:${te / Math.max(1, te + tw) * 100}%"></i><i class="w" style="width:${tw / Math.max(1, te + tw) * 100}%"></i></div></div>
    <div class="ew-chips"><button type="button" class="ew-chip${allOn ? ' on' : ''}" onclick="setEwDecades([${decs.join(',')}])">All time</button>
      ${decs.slice().reverse().map(d => `<button type="button" class="ew-chip${!allOn && chosen.includes(d) ? ' on' : ''}" onclick="toggleEwDecade(${d})">${d}s</button>`).join('')}</div>
    <div class="player-grid ew-grid">
      <div><div class="chart-card"><div class="chart-title">${icon('chart')} Head to Head</div>
        <div class="ew-row ew-head"><b>East</b><span></span><b>West</b></div>
        ${row('Titles', te, tw)}${row('Longest title run', best.E, best.W)}${row('Teams with a title', champs.E.size, champs.W.size)}${row('Teams that reached the Finals', finalists.E.size, finalists.W.size)}
        ${aw.map(([l, c]) => row(l, c.E, c.W)).join('')}
        ${nRec ? row('Best record in the league', m.E.best, m.W.best) + row('50-win seasons', m.E.fifty, m.W.fifty) + row('#1 Seed Average Wins', e1, w1, v => v.toFixed(1))
          + (e8 !== null && w8 !== null ? row('#8 Seed Average Wins', e8, w8, v => v.toFixed(1)) + row('Gap from #1 to #8', e1 - e8, w1 - w8, v => v.toFixed(1), true) : '') : ''}</div></div>
      <div><div class="chart-card"><div class="chart-title">${icon('trophy', 'ic-champ')} Titles by Decade</div><div class="ew-decs1">${decs.map(decRow).join('')}</div></div></div>
    </div>`;
}
