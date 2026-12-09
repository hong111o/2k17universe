// 2K17 NBA Stats Database · Ring of Honor: every retired number in the league in one place
// (Retired # tab merged with the # Retired columns of All Players, as on each team page).

function ringData() {
  return cached('ringData', () => DB.teams.filter(t => !t.defunct).flatMap(t => retiredForTeam(t.Team).map(r => ({ ...r, team: t.Team, numKey: String(r.num).trim() }))));
}
const ringState = { q: '', team: '', kind: 'players', tab: 'team' };
function setRingKind(k) { ringState.kind = k; renderRingList(); document.querySelectorAll('#ringKind button').forEach(b => b.classList.toggle('active', b.dataset.k === k)); }
function setRingTab(t) { ringState.tab = t; renderRing(); }
function setRingTeam(t) { ringState.team = t; renderRing(); }
function renderRing() {
  const all = ringData(), players = all.filter(r => r.type === 'Player');
  const el = document.getElementById('ringContent');
  if (!all.length) { el.innerHTML = '<p class="muted">No retired numbers recorded yet.</p>'; return; }
  // Players honored by two or more franchises
  const byPlayer = {};
  players.forEach(r => (byPlayer[r.player] = byPlayer[r.player] || []).push(r));
  const multi = Object.entries(byPlayer).map(([player, rs]) => ({ player, rs, teams: new Set(rs.map(r => r.team)).size })).filter(x => x.teams >= 2)
    .sort((a, b) => b.teams - a.teams || a.player.localeCompare(b.player));
  // Franchises by count, and the most-retired jersey numbers
  const byTeam = {};
  all.forEach(r => { const e = (byTeam[r.team] = byTeam[r.team] || { players: 0, all: 0 }); e.all++; if (r.type === 'Player') e.players++; });
  const teams = Object.entries(byTeam).sort((a, b) => b[1].players - a[1].players || b[1].all - a[1].all);
  const byNum = {};
  players.filter(r => /^\d+$/.test(r.numKey)).forEach(r => (byNum[r.numKey] = byNum[r.numKey] || []).push(r));
  const nums = Object.entries(byNum).sort((a, b) => b[1].length - a[1].length || Number(a[0]) - Number(b[0]));
  const tile = (label, value) => `<div class="stat-card"><div class="label">${label}</div><div class="value">${value}</div></div>`;
  const names = teams.map(([t]) => t).sort();
  if (!names.includes(ringState.team)) ringState.team = teams[0][0];
  const i = names.indexOf(ringState.team);
  const TABS = [['team', 'By Team'], ['multi', 'Honored by 2+ Teams'], ['most', 'Most Retired']];
  let body;
  recordPaging = true;
  if (ringState.tab === 'multi') {
    body = `<div class="rb-grid ring-one">${recordCard(`${icon('people')} Honored by 2+ Teams`, multi.map(m => ({ rank: m.teams,
      main: m.rs.some(r => r.linked) ? nameLink(m.player) : `<span class="name-plain">${m.player}</span>`, val: '',
      sub: m.rs.map(r => `#${r.num} ${teamLink(r.team, teamCode(r.team))}`).join(' · ') })), '', 'No player is honored by two teams yet.')}</div>`;
  } else if (ringState.tab === 'most') {
    body = `<div class="rb-grid">${recordCard(`${icon('jersey')} Most Retired Numbers`, withRanks(teams.map(([t, v]) => ({ t, v })), x => x.v.players).map(x => ({ rank: x.rank, main: teamLink(x.t), val: String(x.v.players),
        sub: x.v.all > x.v.players ? `+${x.v.all - x.v.players} coaches and others` : '' })))}
      ${recordCard(`${icon('jersey')} Most-Retired Jersey Numbers`, withRanks(nums.map(([n, rs]) => ({ n, rs })), x => x.rs.length).map(x => ({ rank: x.rank, main: '#' + x.n, val: String(x.rs.length),
        sub: `${x.rs.slice(0, 4).map(r => r.player).join(', ')}${x.rs.length > 4 ? ` and ${x.rs.length - 4} more` : ''}` })))}</div>`;
  } else {
    body = `<div class="chart-card"><div class="card-head card-head-wrap"><div class="chart-title ring-team-title">${teamLink(ringState.team)}</div>
      <div class="season-nav"><button class="icon-btn" onclick="setRingTeam('${jsArg(names[Math.max(i - 1, 0)])}')" ${i === 0 ? 'disabled' : ''} aria-label="Previous team">←</button>
        <select onchange="setRingTeam(this.value)" aria-label="Team">${names.map(t => `<option value="${t}"${t === ringState.team ? ' selected' : ''}>${t}</option>`).join('')}</select>
        <button class="icon-btn" onclick="setRingTeam('${jsArg(names[Math.min(i + 1, names.length - 1)])}')" ${i === names.length - 1 ? 'disabled' : ''} aria-label="Next team">→</button></div></div>
      <div class="toolbar ring-toolbar"><div class="search-wrap"><span class="icon"><svg class="ic"><use href="#i-search"/></svg></span><input type="text" placeholder="Search every team: player, number..." value="${ringState.q.replace(/"/g, '&quot;')}" oninput="ringState.q=this.value.toLowerCase();renderRingList()" aria-label="Search retired numbers"></div>
        <div class="seg" id="ringKind">${[['players', 'Players'], ['all', 'Everyone'], ['game', 'Game era']].map(([k, l]) => `<button data-k="${k}" class="${ringState.kind === k ? 'active' : ''}" onclick="setRingKind('${k}')">${l}</button>`).join('')}</div></div>
      <div class="muted ring-count" id="ringCount"></div>
      <div id="ringList" class="ring-list"></div></div>`;
  }
  recordPaging = false;
  el.innerHTML = `
    <div class="stats-cards ring-tiles">
      ${tile('Retired numbers', players.length)}
      ${teams[0] ? tile('Most by one team', `${teams[0][1].players} <small class="ring-code">${teamCode(teams[0][0])}</small>`) : ''}
      ${tile('Honored by 2+ teams', multi.length)}
      ${tile('Honored by 3+ teams', multi.filter(m => m.teams >= 3).length)}
    </div>
    <div class="seg stat-tabs dr-tabs ring-tabs">${TABS.map(([k, l]) => `<button class="${ringState.tab === k ? 'active' : ''}" onclick="setRingTab('${k}')">${l}</button>`).join('')}</div>
    ${body}`;
  if (ringState.tab === 'team') renderRingList();
  queueBalance();
}
function renderRingList() {
  const q = ringState.q, isGame = r => { const y = String(r.years || '').match(/\d{4}/g); return !!y && y.some(v => Number(v) > 2016); };
  const list = ringData().filter(r => (ringState.kind === 'all' || r.type === 'Player') && (ringState.kind !== 'game' || isGame(r)) && (q ? true : r.team === ringState.team) &&
    (!q || String(r.player).toLowerCase().includes(q) || ('#' + r.num).includes(q) || String(r.num) === q || r.team.toLowerCase().includes(q)));
  const groups = {};
  list.forEach(r => (groups[r.team] = groups[r.team] || []).push(r));
  const cnt = document.getElementById('ringCount'); if (!cnt) return;
  cnt.textContent = q ? `${list.length} found · ${Object.keys(groups).length} franchises` : '';
  const listEl = document.getElementById('ringList'); listEl.classList.toggle('searching', !!q);
  listEl.innerHTML = Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0])).map(([t, rs]) => `<div class="ring-team">
    <div class="ring-team-head">${teamLink(t)} <span class="muted">${rs.length}</span></div>
    <div class="ring-items">${rs.sort((a, b) => (parseInt(a.num) || 999) - (parseInt(b.num) || 999)).map(r => `<div class="ring-item">
      <span class="ring-num">${r.type === 'Player' ? r.num : '—'}</span>
      <span class="ring-who">${r.linked ? nameLink(r.player) : `<span class="name-plain">${r.player}</span>`}${r.type !== 'Player' ? ` <span class="muted">${r.type}</span>` : ''}${r.years ? `<span class="ring-years">${r.years}</span>` : ''}</span></div>`).join('')}</div></div>`).join('') || '<p class="muted">Nothing matches.</p>';
}
