// 2K17 NBA Stats Database · Settings, Data Check, phone card lists and the installable app.
// Loaded in order by index.html; all files share one global scope.

// =====================================================================
// SETTINGS + DATA CHECK
// =====================================================================
function colLetter(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
// Checks the workbook for numbers that can't all be right. Returns [{level, sheet, cell, msg}]
function runDataCheck() {
  const out = [], add = (level, sheet, cell, msg) => out.push({ level, sheet, cell, msg });
  const H = DB.allPlayers.headers || [], col = k => H.indexOf(k);
  const cellOf = (row, k, headers) => { const i = (headers || H).indexOf(k); return i < 0 ? '' : colLetter(i) + row._row; };
  const num = (r, k) => { const v = getNum(r[k]); return v === -Infinity ? null : v; };
  // 0. Headers the dashboard couldn't find (a column was renamed or moved)
  layoutWarnings.forEach(w => add('warn', w.sheet, 'Row 1', w.msg));
  // 1. Every season's wins must add up to teams x 41
  (DB.teamSeasonCols || []).forEach(sc => {
    const recs = DB.teams.filter(t => t.seasonRecords[sc.year]);
    if (!recs.length) return;
    const total = recs.reduce((a, t) => a + t.seasonRecords[sc.year].w, 0), want = recs.length * 41;
    if (total !== want) add('error', 'Team Record', `${colLetter(sc.idx)} (season ${sc.year})`, `Wins add up to ${total}, but ${recs.length} teams × 41 = ${want} (off by ${total - want > 0 ? '+' : ''}${total - want}). One team's wins are probably mistyped.`);
  });
  // 2. Last Title / Last Finals vs NBA History
  const lastT = {}, lastF = {};
  DB.history.forEach(h => { const { champ, ru } = finalsTeams(h.Season); const y = Number(h.Season);
    if (champ) lastT[champ] = Math.max(lastT[champ] || 0, y); [champ, ru].filter(Boolean).forEach(t => lastF[t] = Math.max(lastF[t] || 0, y)); });
  DB.teams.forEach(t => {
    if (lastT[t.Team] && getNum(t['Last Title']) !== -Infinity && Number(t['Last Title']) !== lastT[t.Team]) add('error', 'Team Record', 'I' + t._row, `${t.Team}: Last Title is ${t['Last Title']}, but NBA History has their latest title in ${lastT[t.Team]}.`);
    if (lastF[t.Team] && getNum(t['Last Finals']) !== -Infinity && Number(t['Last Finals']) !== lastF[t.Team]) add('error', 'Team Record', 'J' + t._row, `${t.Team}: Last Finals is ${t['Last Finals']}, but NBA History has their latest Finals in ${lastF[t.Team]}.`);
  });
  // 3. Player rows that contradict themselves
  // Stats the NBA only started recording later (first season, by end year); a career that began
  // earlier has totals for part of it only. ABA careers mix ABA games into the totals.
  const TRACKED_FROM = { REB: 1951, MIN: 1952, STL: 1974, BLK: 1974, TO: 1978 };
  DB.allPlayers.forEach(r => {
    const gp = num(r, 'GP'), start = careerSpan(r.Season)?.[0], aba = /\(ABA\)/.test(String(r.Draft || ''));
    [['PTS','APG','points per game'],['REB','ARG','rebounds per game'],['AST','AAG','assists per game'],['STL','ASG','steals per game'],['BLK','ABG','blocks per game'],['TO','TOV','turnovers per game'],['MIN','MPG','minutes per game']].forEach(([t, a, label]) => {
      const tv = num(r, t), av = num(r, a);
      if (aba || (TRACKED_FROM[t] && start && start < TRACKED_FROM[t])) return;
      if (gp && tv !== null && av !== null && Math.abs(tv / gp - av) > 0.15) add('warn', 'All Players', cellOf(r, a), `${r.Player}: ${label} is ${av}, but ${t} ${tv.toLocaleString()} ÷ ${gp.toLocaleString()} games = ${(tv / gp).toFixed(1)}.`);
    });
    [['FG%','FGM','FGA'],['3P%','3PM','3PA'],['FT%','FTM','FTA']].forEach(([pc, m, a]) => {
      const pv = num(r, pc), mv = num(r, m), av = num(r, a);
      if (mv !== null && av !== null && mv > av) add('error', 'All Players', `${cellOf(r, m)}:${cellOf(r, a)}`, `${r.Player}: ${m} ${mv.toLocaleString()} is more than ${a} ${av.toLocaleString()} (swapped?).`);
      else if (pv !== null && mv !== null && av && Math.abs(mv / av * 100 - pv) > 0.6) add('warn', 'All Players', cellOf(r, pc), `${r.Player}: ${pc} is ${pv}, but ${m} ÷ ${a} = ${(mv / av * 100).toFixed(1)}%.`);
    });
    const sum = ['1st Team','2nd Team','3rd Team'].reduce((a, k) => a + (num(r, k) || 0), 0);
    if (num(r, 'All NBA Team') !== null && sum && sum !== num(r, 'All NBA Team')) add('error', 'All Players', cellOf(r, 'All NBA Team'), `${r.Player}: All NBA Team is ${num(r, 'All NBA Team')}, but 1st + 2nd + 3rd = ${sum}.`);
    for (let i = 1; i <= 11; i++) { const k = i === 1 ? 'Team' : 'Team' + i, v = r[k]; if (v && !TEAM_NAMES[v]) add('warn', 'All Players', cellOf(r, k), `${r.Player}: team code "${v}" isn't recognized${TEAM_NAMES[String(v).toUpperCase()] ? ` (did you mean ${String(v).toUpperCase()}?)` : ''}.`); }
    if (r.Draft && !/^\d{2}(Rnd\dPick\d+|Territorial|Undrafted|Rnd\d \(ABA\))$/.test(String(r.Draft))) add('info', 'All Players', cellOf(r, 'Draft'), `${r.Player}: draft code "${r.Draft}" is unusual; read as ${draftLabel(draftInfo(r))}.`);
  });
  // Current Player: All NBA Team must be 1st + 2nd + 3rd (a column formula can slip when columns are added)
  (DB.currentPlayers || []).forEach(r => { if (!r.Player) return;
    const sum = ['1st Team','2nd Team','3rd Team'].reduce((a, k) => a + (num(r, k) || 0), 0), all = num(r, 'All NBA Team');
    if (all !== null && Math.abs(all - sum) > 0.01) add('error', 'Current Player', cellOf(r, 'All NBA Team', DB.currentPlayers.headers), `${r.Player}: All NBA Team is ${Math.round(all * 10) / 10}, but 1st + 2nd + 3rd = ${sum}.`); });
  // Current Player: the Award / Stats box says when each was last brought up to date
  [['stats', 'Stats'], ['awards', 'Award']].forEach(([k, l]) => { const y = (DB.currentUpdated || {})[k];
    if (y && DB.latestSeason && y < DB.latestSeason) add('info', 'Current Player', l + ' box', `Active players' ${k} were last updated for ${seasonLabel(y)}; the latest season is ${seasonLabel(DB.latestSeason)}.`); });
  // Current Player: points from the makes (2 x FGM + 3PM + FTM) must match points per game
  (DB.currentPlayers || []).forEach(r => { if (!r.Player) return;
    const fgm = num(r, 'FGM'), tpm = num(r, '3PM'), ftm = num(r, 'FTM'), gp = num(r, 'GP'), ppg = num(r, 'APG');
    if (fgm === null || ftm === null || !gp || ppg === null) return;
    const v = (2 * fgm + (tpm || 0) + ftm) / gp;
    if (Math.abs(v - ppg) > 0.15) add('warn', 'Current Player', cellOf(r, 'APG', DB.currentPlayers.headers), `${r.Player}: points per game is ${ppg}, but the makes give ${(2 * fgm + (tpm || 0) + ftm).toLocaleString()} points ÷ ${gp.toLocaleString()} games = ${v.toFixed(1)}.`);
    if (tpm !== null && tpm > fgm) add('error', 'Current Player', cellOf(r, '3PM', DB.currentPlayers.headers), `${r.Player}: 3PM ${tpm.toLocaleString()} is more than FGM ${fgm.toLocaleString()}.`); });
  // Current Player: triple-doubles are also double-doubles, and neither can pass games played
  (DB.currentPlayers || []).forEach(r => { if (!r.Player) return;
    const dd = num(r, 'DD2'), td = num(r, 'TD3'), gp = num(r, 'GP'), H = DB.currentPlayers.headers;
    if (dd !== null && td !== null && td > dd) add('error', 'Current Player', cellOf(r, 'TD3', H), `${r.Player}: TD3 ${td.toLocaleString()} is more than DD2 ${dd.toLocaleString()}.`);
    if (dd !== null && gp && dd > gp) add('error', 'Current Player', cellOf(r, 'DD2', H), `${r.Player}: DD2 ${dd.toLocaleString()} is more than GP ${gp.toLocaleString()}.`); });
  // Red team cells (title teams) must agree with Champions
  if (DB.hasTitleColors) [['All Players', DB.allPlayers], ['Current Player', DB.currentPlayers]].forEach(([sheet, list]) => (list || []).forEach(r => {
    if (!r._titleStints || !r.Player) return;
    const champs = Math.max(getNum(r.Champions), 0), red = new Set(titleTeams(r)).size;
    const at = cellOf(r, 'Champions', list.headers) || cellOf(r, 'Team', list.headers);
    if (champs && !red) add('warn', sheet, at, `${r.Player}: ${champs} title${champs > 1 ? 's' : ''}, but no team cell is in red.`);
    else if (!champs && red) add('warn', sheet, at, `${r.Player}: ${red} team${red > 1 ? 's are' : ' is'} in red, but Champions is ${r.Champions ?? 'empty'}.`);
    else if (red > champs) add('warn', sheet, at, `${r.Player}: ${red} teams are in red, but only ${champs} title${champs > 1 ? 's' : ''}.`);
  }));
  // 4. Ranking sheets must match All Players
  [['Top 20', DB.top20], ...POSITIONS.map(pos => [pos, DB.positions[pos]])].forEach(([sheet, list]) => (list || []).forEach(r => {
    const base = DB.allPlayers.find(x => x.Player === r.Player);
    if (!base) { add('warn', sheet, 'B' + r._row, `"${r.Player}" isn't in All Players.`); return; }
    if (POSITIONS.includes(sheet) && base.Position !== sheet) add('warn', sheet, 'B' + r._row, `${r.Player} is on the ${sheet} sheet, but All Players lists ${base.Position}.`);
    // Retired numbers are compared as a set: the same numbers in another order are fine
    const retKeys = (list.headers || []).filter(k => /^# Retired/.test(k) && k in base);
    const retSet = o => retKeys.map(k => String(o[k] ?? '').trim()).filter(Boolean).sort().join('|');
    const diffs = (list.headers || []).filter(k => k in base && !retKeys.includes(k) && !['Rank','Position','Rookie Team','RookieTeam','_row'].includes(k))
      .filter(k => { const a = r[k], b = base[k]; return !((a ?? '') === (b ?? '') || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.05)); });
    const parts = diffs.map(k => `${k} ${r[k] ?? 'blank'} here, ${base[k] ?? 'blank'} in All Players`);
    if (retKeys.length && retSet(r) !== retSet(base)) parts.push(`retired numbers ${retKeys.map(k => r[k]).filter(Boolean).join(', ') || 'none'} here, ${retKeys.map(k => base[k]).filter(Boolean).join(', ') || 'none'} in All Players`);
    if (parts.length) add('warn', sheet, 'row ' + r._row, `${r.Player}'s ${sheet} row doesn't match All Players row ${base._row}: ${parts.slice(0, 4).join('; ')}${parts.length > 4 ? ` and ${parts.length - 4} more` : ''}.`);
  }));
  // 5. Award counts vs NBA History, for careers that History fully covers
  const firstHist = Math.min(...DB.history.map(h => Number(h.Season)).filter(y => !isNaN(y)));
  const histCount = {};
  DB.history.forEach(h => [['MVP','MVP'],['FMVP','FMVP'],['DPOY','DPOY']].forEach(([k, key]) => { const p = h[k] && h[k] !== '-' ? resolvePlayer(h[k], h.Season) : null; if (p) { histCount[key + '|' + p.Player] = (histCount[key + '|' + p.Player] || 0) + 1; } }));
  everyPlayer().forEach(p => { const span = careerSpan(p.Season); if (!span || span[0] < firstHist) return;
    const headers = isActive(p) ? DB.currentPlayers.headers : H, sheet = isActive(p) ? 'Current Player' : 'All Players';
    ['MVP','FMVP','DPOY'].forEach(k => { const have = num(p, k) || 0, hist = histCount[k + '|' + p.Player] || 0;
      if (have !== hist) add('error', sheet, cellOf(p, k, headers), `${p.Player}: ${k} is ${have}, but NBA History lists ${hist}.`); }); });
  // 6. All-NBA counts vs the All NBA Team sheet. The sheet can have gaps (seasons never
  //    entered), so counts must match only when every season of the career is in the sheet;
  //    otherwise the sheet can only be wrong if it lists MORE selections than the player has.
  if (DB.allNbaSeasons.length) {
    const covered = new Set(DB.allNbaSeasons.filter(s => s.teams.some(t => t.slots.length)).map(s => Number(s.season))), cnt = {};
    DB.allNbaSeasons.forEach(s => s.teams.forEach(t => t.slots.forEach(sl => { const p = resolvePlayer(sl.player, s.season); if (p) cnt[t.team + '|' + p.Player] = (cnt[t.team + '|' + p.Player] || 0) + 1; })));
    const lastSeason = DB.latestSeason || Math.max(...covered);
    everyPlayer().forEach(p => { const span = careerSpan(p.Season); if (!span) return;
      let full = true;
      for (let y = span[0]; y <= Math.min(span[1], lastSeason); y++) if (!covered.has(y)) { full = false; break; }
      const headers = isActive(p) ? DB.currentPlayers.headers : H, sheet = isActive(p) ? 'Current Player' : 'All Players';
      [[1,'1st Team'],[2,'2nd Team'],[3,'3rd Team']].forEach(([n, k]) => { const have = num(p, k) || 0, got = cnt[n + '|' + p.Player] || 0;
        if (full ? have !== got : got > have) add('error', sheet, cellOf(p, k, headers), `${p.Player}: ${k} All-NBA is ${have}, but the All NBA Team sheet lists ${got}${full ? '' : ' (more than the player has, even though some of their seasons are missing from that sheet)'}.`); }); });
  }
  // 7. Names that only match a player approximately
  const seen = new Set();
  const nameCheck = (sheet, cell, raw, season) => {
    if (!raw || raw === '-') return;
    const clean = String(raw).replace(/\s*\(\d+\)\s*$/, '').trim();
    if (/^[A-Za-z]\.\s*\S/.test(clean)) return;
    const p = resolvePlayer(clean, season);
    if (p && p.Player !== clean && !seen.has(sheet + clean)) { seen.add(sheet + clean); add('info', sheet, cell, `"${clean}" is spelled differently from "${p.Player}" in the player sheets.`); }
  };
  const hc = { ...(DB.historyCols || {}) }; (DB.historyStarCols || []).forEach((c, i) => { hc['Star' + (i + 1)] = c; }); (DB.historyRuCols || []).forEach((c, i) => { hc['RU' + (i + 1)] = c; });
  DB.history.forEach(h => Object.entries(hc).forEach(([k, c]) => coNames(h[k]).forEach(n => nameCheck('NBA History', XLSX.utils.encode_col(c) + h._row, n, h.Season))));
  [...DB.awardRecords, ...DB.allTimeStats].forEach(cat => cat.entries.forEach(e => nameCheck('NBA All-Time Record', `${cat.name} list`, e.player)));
  DB.decades.forEach(d => [...d.starter, ...d.subs].forEach(n => nameCheck('Decade NBA Team', d.decade, n)));
  // (Names with no All Players or Current Player row are fine: not every player is worth a row)
  // 10. Team History: every season's wins and losses must balance, and its Finals
  //     column must agree with NBA History
  const thName = 'Team History BC';
  const bySeason = {};
  (DB.teamHistoryRows || []).forEach(h => { const s = (bySeason[h.yr] = bySeason[h.yr] || { w: 0, l: 0, rows: [] }); s.w += h.w; s.l += h.l; s.rows.push(h); });
  Object.entries(bySeason).forEach(([yr, s]) => {
    if (s.w !== s.l) add('error', thName, `rows of ${seasonLabel(yr)}`, `${seasonLabel(yr)}: wins add up to ${s.w} but losses to ${s.l}. A record is probably mistyped.`);
    const { champ, ru } = finalsTeams(yr), name = h => (teamByCode(h.fr) || { Team: TEAM_NAMES[h.fr] }).Team;
    const marked = s.rows.filter(h => /champ/i.test(h.finals)), lostF = s.rows.filter(h => /lost finals/i.test(h.finals));
    if (champ && marked.length && !marked.some(h => name(h) === champ)) add('warn', thName, 'N' + marked[0]._row, `${seasonLabel(yr)}: Finals says ${marked.map(name).join(', ')} won, but NBA History has ${champ}.`);
    if (ru && lostF.length && !lostF.some(h => name(h) === ru)) add('warn', thName, 'N' + lostF[0]._row, `${seasonLabel(yr)}: Finals says ${lostF.map(name).join(', ')} lost, but NBA History has ${ru}.`);
  });
  //     A franchise that disappears for many years probably isn't one team (the 1949-50 Denver
  //     Nuggets folded; today's Nuggets joined in 1976-77): flag the lone early seasons
  const byFr = {};
  (DB.teamHistoryRows || []).forEach(h => (byFr[h.fr] = byFr[h.fr] || []).push(h));
  Object.entries(byFr).forEach(([fr, list]) => {
    const yrs = list.map(h => h.yr).sort((a, b) => a - b);
    for (let i = 1; i < yrs.length; i++) if (yrs[i] - yrs[i - 1] > 10) {
      const early = list.filter(h => h.yr < yrs[i]);
      add('warn', thName, 'C' + early[0]._row, `${fr}: ${early.map(h => `${seasonLabel(h.yr)} ${h.label}`).join(', ')} then nothing until ${seasonLabel(yrs[i])}. If that was a different team, give its rows their own code in Franchise and Team.`);
    }
  });
  // 11. Retired #: a player's retired number should also be on his All Players row
  (DB.retiredList || []).forEach(r => {
    const t = teamByCode(r.code);
    if (!t) { add('warn', 'Retired #', 'A' + r._row, `Team code "${r.code}" isn't recognized.`); return; }
    if (r.type !== 'Player') return;
    const p = resolveRetired(r);
    if (!p) return;
    const sp = careerSpan(p.Season), yrs = (String(r.years || '').match(/\d{4}/g) || []).map(Number);
    if (sp && yrs.length) {
      const from = Math.min(...yrs) + 1, to = Math.max(...yrs);
      // Years before the NBA career are fine when they're NBL/BAA-era or with an ex-ABA team
      const before = from < sp[0] && !(from < 1950 || (from < 1977 && ['Brooklyn Nets', 'Denver Nuggets', 'Indiana Pacers', 'San Antonio Spurs'].includes(t.Team)));
      if (before || (sp[1] !== Infinity && to > sp[1])) add('warn', 'Retired #', 'G' + r._row, `${p.Player}: Years with Franchise ${r.years} go outside the career in All Players (${p.Season}).`);
    }
    if (isActive(p)) return;
    const has = retiredNums(p).some(v => { const [n, ...rest] = String(v).trim().split(/\s+/); return String(n) === String(r.num) && teamByCode(rest.join(' '))?.Team === t.Team; });
    if (!has) add('warn', 'All Players', cellOf(p, '# Retired'), `${p.Player}: Retired # lists ${r.num} ${r.code}, but the player's All Players row doesn't.`);
  });
  // 12. Rookie of the Year: NBA History's ROTY column and the "o" in All Players should agree,
  //     and the season should be the player's first
  if (DB.historyCols && DB.historyCols.ROTY !== undefined) {
    const col = XLSX.utils.encode_col(DB.historyCols.ROTY), covered = new Set(DB.history.filter(h => h.ROTY && h.ROTY !== '-').map(h => Number(h.Season)));
    DB.history.forEach(h => coNames(h.ROTY === '-' ? '' : h.ROTY).forEach(n => {
      const p = resolvePlayer(n, h.Season);
      if (!p) return;
      if (!/^o$/i.test(String(p.ROTY || '').trim())) add('warn', 'All Players', cellOf(p, 'ROTY'), `${p.Player}: NBA History lists ${seasonLabel(h.Season)} Rookie of the Year, but the ROTY column isn't marked "o".`);
      const sp = careerSpan(p.Season);
      // (a late debut like David Robinson's two years after the draft is fine)
      if (sp && Math.abs(Number(h.Season) - sp[0]) > 2) add('warn', 'NBA History', col + h._row, `${p.Player} is ${seasonLabel(h.Season)} Rookie of the Year, but the career in All Players starts in ${seasonLabel(sp[0])}.`);
    }));
    everyPlayer().filter(p => /^o$/i.test(String(p.ROTY || '').trim()) && !rotySeasons(p).length).forEach(p => {
      const yr = careerSpan(p.Season)?.[0];
      if (yr && covered.has(yr)) add('warn', 'All Players', cellOf(p, 'ROTY'), `${p.Player} is marked Rookie of the Year, but NBA History names someone else for ${seasonLabel(yr)}.`);
    });
  }
  // 13. Runner-Up Stars: a player can't be listed for more Finals losses than Finals App − Champions
  const ruSeen = {};
  DB.history.forEach(h => [h.RU1, h.RU2, h.RU3].forEach(x => { const m = String(x || '').match(/^(.*?)\s*\(\d+\)\s*$/); const p = m && resolvePlayer(m[1].trim(), h.Season); if (p) (ruSeen[p.Player] = ruSeen[p.Player] || { p, yrs: [] }).yrs.push(Number(h.Season)); }));
  Object.values(ruSeen).forEach(({ p, yrs }) => {
    const n = k => { const v = getNum(p[k]); return v === -Infinity ? 0 : Math.round(v); }, losses = n('Finals App') - n('Champions');
    if (yrs.length > losses) add('warn', isActive(p) ? 'Current Player' : 'All Players', cellOf(p, 'Finals App'), `${p.Player}: listed in Runner-Up Stars for ${yrs.length} Finals (${yrs.sort((a, b) => a - b).map(seasonLabel).join(', ')}), but Finals App − Champions = ${losses}.`);
  });
  // 14. Finals each player's numbers need must exist: named Champion Stars can't outnumber Champions, and his
  //     teams (red ones for titles) must have won or lost enough Finals during his career to cover the counts
  everyPlayer().forEach(p => {
    const span = careerSpan(p.Season); if (!span || !p.Player) return;
    const sheet = isActive(p) ? 'Current Player' : 'All Players', hd = isActive(p) ? DB.currentPlayers.headers : H;
    const end = Math.min(span[1], DB.latestSeason || span[1]), teams = playerTeams(p), red = titleTeams(p) || teams;
    const isMe = (raw, yr) => raw && raw !== '-' && resolvePlayer(String(raw).replace(/\s*\(\d+\)\s*$/, '').trim(), yr) === p;
    const won = Math.max(getNum(p.Champions), 0), lost = Math.max(getNum(p['Finals App']) - won, 0);
    const named = [], wins = [], losses = [];
    DB.history.forEach(h => { const y = Number(h.Season), f = finalsTeams(y), me = [h.Star1, h.Star2, h.Star3, champFmvp(h)].some(x => isMe(x, y));
      if (me) named.push(y);
      if (!(y >= span[0] && y <= end)) return;
      if (me || red.includes(f.champ)) wins.push(y);
      if ([h.RU1, h.RU2, h.RU3].some(x => isMe(x, y)) || teams.includes(f.ru)) losses.push(y); });
    const yrs = l => l.sort((a, b) => a - b).map(seasonLabel).join(', ');
    if (named.length > won) add('warn', sheet, cellOf(p, 'Champions', hd), `${p.Player}: named in Champion Stars for ${named.length} titles (${yrs(named)}), but Champions is ${won}.`);
    else if (won > wins.length) add('warn', sheet, cellOf(p, 'Champions', hd), `${p.Player}: ${won} titles, but his ${titleTeams(p) ? 'red ' : ''}teams won only ${wins.length} Finals during his career${wins.length ? ` (${yrs(wins)})` : ''}.`);
    if (lost > losses.length) add('warn', sheet, cellOf(p, 'Finals App', hd), `${p.Player}: ${lost} Finals loss${lost > 1 ? 'es' : ''} (Finals App − Champions), but his teams lost only ${losses.length} Finals during his career${losses.length ? ` (${yrs(losses)})` : ''}.`);
  });
  // 8. Gaps the user is still filling in
  const missingLeaders = DB.statLeaders.filter(r => !statRowEntered(r)).map(r => r.Season);
  if (missingLeaders.length) add('info', 'Season Stat Leader', '', `${missingLeaders.length} seasons have no leaders entered yet.`);
  const latest = DB.latestSeason;
  if (latest && !DB.statLeaders.some(r => Number(r.Season) === latest)) add('info', 'Season Stat Leader', '', `There's no row for ${seasonLabel(latest)} yet.`);
  return out;
}
let dataCheckResults = [];
function updateDataCheckDot() {
  dataCheckResults = runDataCheck();
  const errs = dataCheckResults.filter(r => r.level === 'error').length;
  // The dot only flags problems you haven't seen yet in Settings
  const fresh = newDataProblems().length;
  const dot = document.getElementById('dcDot');
  dot.hidden = !fresh;
  document.getElementById('settingsBtn').title = fresh ? `Settings | Data check found ${fresh} new problem${fresh > 1 ? 's' : ''}` : errs ? `Settings | ${errs} known data problems` : 'Settings and data check';
}
const dcKey = r => [r.sheet, r.cell, r.msg].join('|');
function newDataProblems() {
  const seen = new Set(readJSON('nba2k17-dc-seen') || []);
  return dataCheckResults.filter(r => r.level !== 'info' && !seen.has(dcKey(r)));
}
function markDataProblemsSeen() {
  writeJSON('nba2k17-dc-seen', dataCheckResults.filter(r => r.level !== 'info').map(dcKey));
  const dot = document.getElementById('dcDot'); if (dot) dot.hidden = true;
}
function themeChoice() { try { return localStorage.getItem('nba2k17-theme') || 'system'; } catch (e) { return 'system'; } }
function setTheme(v) {
  try { v === 'system' ? localStorage.removeItem('nba2k17-theme') : localStorage.setItem('nba2k17-theme', v); } catch (e) {}
  if (v === 'system') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', v);
  if (typeof syncThemeButton === 'function') syncThemeButton();
  renderSettings();
  if (document.getElementById('winChart')) renderWinChart();
}
// Settings: the main page, plus two sub pages (Legacy Formula, Badges). Changes on a sub page
// are a draft until Save; Discard (or leaving Settings) puts back what was saved.
const settingsState = { view: 'main', legacyDraft: null, dirty: false };
function openSettingsView(v) {
  settingsState.view = v; settingsState.dirty = false;
  if (v === 'legacy') settingsState.legacyDraft = legacyWeights();
  if (v === 'badges') badgeDraftStart();
  if (v === 'faces') { settingsState.faceDraft = { ...faceOverrides() }; settingsState.faceShow = 'close'; }
  if (v === 'styles') { settingsState.styleDraft = { ...styleGroupOverrides() }; settingsState.styleQ = ''; settingsState.styleShow = 'close'; settingsState.stylePos = ''; }
  if (v === 'mainteams') { settingsState.mainDraft = { ...mainTeamOverrides() }; settingsState.mainQ = ''; settingsState.mainShow = 'tied'; }
  renderSettings(); scrollTo(0, 0);
}
function settingsBack() { settingsDiscard(true); settingsState.view = 'main'; renderSettings(); scrollTo(0, 0); }
// Leaving Settings drops unsaved changes
function settingsLeave() { if (settingsState.view !== 'main' || settingsState.dirty) { settingsDiscard(true); settingsState.view = 'main'; } }
// Update the save bar in place (rebuilding it would swallow a tap on Save that also ends an edit)
function markSettingsDirty() {
  settingsState.dirty = true;
  const bar = document.getElementById('settingsSaveBar'); if (!bar) return;
  bar.classList.add('dirty'); bar.querySelector('span').textContent = 'Unsaved changes';
  bar.querySelectorAll('button').forEach(b => b.disabled = false);
}
function saveBarHtml() {
  return `<div class="save-bar${settingsState.dirty ? ' dirty' : ''}" id="settingsSaveBar" role="status">
    <span>${settingsState.dirty ? 'Unsaved changes' : 'All changes saved'}</span>
    <button type="button" class="icon-btn" onclick="settingsDiscard()" ${settingsState.dirty ? '' : 'disabled'}>Discard</button>
    <button type="button" class="btn-primary" onclick="settingsSave()" ${settingsState.dirty ? '' : 'disabled'}>Save</button></div>`;
}
function settingsSave() {
  if (settingsState.view === 'legacy') {
    try { localStorage.setItem('nba2k17-legacy-v2', JSON.stringify(settingsState.legacyDraft)); } catch (e) {}
    engineCache = {}; renderLegacy(); renderDraft();
  }
  if (settingsState.view === 'badges') badgeDraftSave();
  if (settingsState.view === 'mainteams') writeJSON(MAIN_TEAM_KEY, settingsState.mainDraft || {});
  if (settingsState.view === 'styles') { writeJSON(STYLE_GROUP_KEY, settingsState.styleDraft || {}); engineCache = {}; filterPlayers(); filterCurrent(); }
  if (settingsState.view === 'faces') { writeJSON(FACE_KEY, settingsState.faceDraft || {}); engineCache = {}; }
  settingsState.dirty = false; renderSettings();
}
function settingsDiscard(quiet) {
  if (settingsState.view === 'legacy') settingsState.legacyDraft = legacyWeights();
  if (settingsState.view === 'badges') badgeDraftDiscard();
  if (settingsState.view === 'mainteams') settingsState.mainDraft = { ...mainTeamOverrides() };
  if (settingsState.view === 'styles') settingsState.styleDraft = { ...styleGroupOverrides() };
  if (settingsState.view === 'faces') settingsState.faceDraft = { ...faceOverrides() };
  settingsState.dirty = false;
  if (!quiet) renderSettings();
}
function renderSettings() {
  const el = document.getElementById('settingsContent');
  const back = title => `<div class="settings-sub-head">${backButton('Settings', 'settingsBack()')}<h2>${title}</h2></div>`;
  if (settingsState.view === 'legacy') {
    const w = settingsState.legacyDraft || legacyWeights();
    el.innerHTML = back('Legacy Formula') + `<div class="chart-card"><div class="card-head"><div class="chart-title">${icon('trophy')} Legacy Formula</div><button class="card-link" onclick="legacyDraftReset()">Reset to defaults</button></div>
      <p class="muted" style="margin-bottom:12px">The points system behind the Legacy Ranking. A repeat of the same honor is worth its base points × a multiplier that starts at 1 and drops each time, down to the lowest multiplier. Changes take effect when you tap Save.</p>
      ${LEGACY_SCHEMA.map(g => `<div class="weight-group"><div class="weight-title">${g.group}</div><div class="weights">${g.items.map(([k, label]) => `<label class="weight"><span>${label}</span>
        <input type="number" id="w-${k}" min="0" step="${LEGACY_DEFAULTS[k] < 1 ? 0.05 : 1}" value="${w[k]}" onchange="legacyDraftSet('${k}', this.value)"></label>`).join('')}</div></div>`).join('')}</div>` + saveBarHtml();
    return;
  }
  if (settingsState.view === 'badges') { el.innerHTML = back('Badges') + badgeSettingsHtml() + saveBarHtml(); return; }
  if (settingsState.view === 'styles') { el.innerHTML = back('Play Styles') + stylesHtml() + saveBarHtml(); return; }
  if (settingsState.view === 'mainteams') { el.innerHTML = back('Main Teams') + mainTeamsHtml() + saveBarHtml(); return; }
  if (settingsState.view === 'faces') { el.innerHTML = back('Faces of the Franchise') + facesHtml() + saveBarHtml(); return; }
  const res = dataCheckResults;
  const freshKeys = new Set(newDataProblems().map(dcKey));
  const by = l => res.filter(r => r.level === l);
  const groups = [['error', 'Numbers that can\'t all be right'], ['warn', 'Worth a look'], ['info', 'Spelling and gaps']];
  const changedW = Object.keys(LEGACY_DEFAULTS).filter(k => legacyWeights()[k] !== LEGACY_DEFAULTS[k]).length;
  const link = (v, ic, title, sub) => `<button type="button" class="settings-link" onclick="openSettingsView('${v}')">${icon(ic)}<span><b>${title}</b><small>${sub}</small></span><span class="settings-arrow" aria-hidden="true">›</span></button>`;
  el.innerHTML = `
    <div class="settings-links">
      ${link('legacy', 'trophy', 'Legacy Formula', changedW ? `${changedW} value${changedW === 1 ? '' : 's'} changed from the defaults` : 'The points behind the Legacy Ranking')}
      ${link('badges', 'star', 'Badges', `${activeBadges().length} of ${BADGES.length} on | switch on or off, rename, change levels`)}
      ${link('faces', 'star', 'Faces of the Franchise', (() => { const n = Object.keys(faceOverrides()).length; return n ? `${n} chosen by you | the top legend of each team` : 'The top legend of each team'; })())}
      ${link('styles', 'people', 'Play Styles', (() => { const n = Object.keys(styleGroupOverrides()).length; return n ? `${n} chosen by you | guard, wing or big` : 'Guard, wing or big for each player'; })())}
      ${link('mainteams', 'jersey', 'Main Teams', (() => { const n = Object.keys(mainTeamOverrides()).length; return n ? `${n} chosen by you | the team colour of each player page` : 'The team colour of each player page'; })())}
    </div>
    <div class="chart-card"><div class="card-head"><div class="chart-title">${icon('list')} Data Check</div><button class="card-link" onclick="updateDataCheckDot();renderSettings()">Run again</button></div>
      <div class="dc-summary">${groups.map(([l, t]) => `<div class="dc-pill dc-${l}"><b>${by(l).length}</b><span>${t}</span></div>`).join('')}</div>
      ${groups.map(([l, t]) => by(l).length ? `<details class="dc-group" ${l === 'error' ? 'open' : ''}><summary>${t} (${by(l).length})</summary>
        <div class="table-wrap dc-table"><table><thead><tr><th>Sheet</th><th>Cell</th><th>Problem</th></tr></thead><tbody>
        ${by(l).map(r => `<tr><td>${r.sheet}</td><td class="nowrap">${r.cell || '—'}</td><td class="dc-msg">${freshKeys.has(dcKey(r)) ? '<span class="dc-new">New</span> ' : ''}${r.msg}</td></tr>`).join('')}</tbody></table></div></details>` : '').join('')}
      ${res.length ? '' : '<p class="muted">No problems found.</p>'}</div>
    <div class="chart-card"><div class="chart-title">${icon('star')} Appearance</div>
      <div class="seg theme-seg">${[['system', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => `<button class="${themeChoice() === v ? 'active' : ''}" onclick="setTheme('${v}')">${l}</button>`).join('')}</div></div>
    <div class="chart-card"><div class="chart-title">${icon('file')} Saved Workbook</div><p id="settingsSaved" class="muted"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn-primary" onclick="showLoadOverlay()">Load a new workbook</button>${readJSON(RECAP_KEY)?.groups?.length ? '<button class="icon-btn" onclick="showRecap()">Show last update recap</button>' : ''}<button class="icon-btn" onclick="forgetSavedWorkbook();renderSettings()">Forget saved file</button></div></div>`;
  getSavedWorkbook().then(saved => { const s2 = document.getElementById('settingsSaved'); if (s2) s2.textContent = saved ? `${saved.name}, saved ${new Date(saved.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} on this device.` : 'No workbook saved on this device.'; });
}
// Settings → Main Teams: each player's team colour, picked by the rule unless chosen here
function mainTeamsHtml() {
  const d = settingsState.mainDraft || {}, q = (settingsState.mainQ || '').toLowerCase(), show = settingsState.mainShow;
  const rows = everyPlayer().filter(p => new Set(playerTeams(p)).size > 1).map(p => ({ p, auto: autoMainTeam(p) }))
    .filter(r => !q || r.p.Player.toLowerCase().includes(q))
    .filter(r => show === 'all' || (show === 'tied' ? /Tied|Close call/.test(r.auto.why) : show === 'chosen' ? d[r.p.Player] : true))
    .sort((a, b) => a.p.Player.localeCompare(b.p.Player));
  return `<div class="chart-card" id="mainTeams"><div class="chart-title">${icon('jersey')} Main Teams</div>
    <p class="muted" style="margin-bottom:10px">Each player page takes the colour and logo of his main team. The rule picks it: a retired number first; otherwise the team where he scored most: a title as franchise player 4, co-star 2, second star 1, a Finals lost 1, MVP 3, Finals MVP 2, DPOY 1, ROTY 1, each stat title 0.5; if several teams retired his number, also 0.25 per season with each (years from the Retired # tab). Ties go to other titles there, then his first team. Choose a team here to change it. Players with one team are not listed.</p>
    <div class="toolbar mt-toolbar"><div class="search-wrap"><span class="icon"><svg class="ic"><use href="#i-search"/></svg></span><input type="text" id="mtSearch" placeholder="Search players..." value="${(settingsState.mainQ || '').replace(/"/g, '&quot;')}" oninput="settingsState.mainQ=this.value;refreshMainTeams()" aria-label="Search players"></div>
      <div class="seg">${[['tied', 'Close calls'], ['chosen', 'Chosen by you'], ['all', 'All']].map(([k, l]) => `<button class="${show === k ? 'active' : ''}" onclick="settingsState.mainShow='${k}';refreshMainTeams()">${l}</button>`).join('')}</div></div>
    <div class="mt-list">${rows.map(({ p, auto }) => { const pick = d[p.Player] || '';
      // Close calls (top two within 2 points, or tied) get a tag so they stand out in every view
      const close = /Close call|Tied/.test(auto.why), tag = close ? `<span class="mt-close" title="The rule's top two teams are within 2 points">${/Tied/.test(auto.why) ? 'Tied' : 'Close call'}</span>` : '';
      return `<div class="mt-row${close ? ' is-close' : ''}"><div class="mt-who"><span>${nameLink(p.Player)} ${tag}</span><small class="muted">${pick ? `Chosen by you | rule: ${shortTeam(auto.team)}` : `${shortTeam(auto.team)} | ${auto.why.replace('Close call | ', '')}`}</small></div>
        <select id="mt-${playerSlug(p.Player)}" aria-label="Main team for ${p.Player.replace(/"/g, '&quot;')}" onchange="setMainTeamDraft('${jsArg(p.Player)}',this.value)">
          <option value="">Rule: ${auto.team}</option>${[...new Set(playerTeams(p))].map(t => `<option value="${t}"${pick === t ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`; }).join('') || '<p class="muted">Nothing matches.</p>'}</div></div>`;
}
// Settings → Faces of the Franchise: the rule's pick for each team, or one chosen here
function facesHtml() {
  const d = settingsState.faceDraft || {}, show = settingsState.faceShow;
  const rows = DB.teams.filter(t => !t.defunct).map(t => ({ team: t.Team, list: franchiseLegendsAuto(t.Team) })).filter(r => r.list.length)
    .map(r => ({ ...r, close: r.list[1] && r.list[0].here - r.list[1].here <= 3 }))
    .filter(r => show === 'all' || (show === 'close' ? r.close : d[r.team])).sort((a, b) => a.team.localeCompare(b.team));
  return `<div class="chart-card" id="facesCard"><div class="chart-title">${icon('star')} Faces of the Franchise</div>
    <p class="muted" style="margin-bottom:10px">Each team's Face of the Franchise is the player who did most with that team: titles (4 as the franchise player, 2 co-star, 1 second star or role player), Finals lost 1, MVP 3, Finals MVP 2, DPOY 1, ROTY 1, stat title 0.5, number retired there 6, one-team career 2. Choose a player here to change it; the choice also leads that team's Franchise Legends and decides the Face of the Franchise badge.</p>
    <div class="toolbar mt-toolbar"><div class="seg">${[['close', 'Close calls'], ['chosen', 'Chosen by you'], ['all', 'All']].map(([k, l]) => `<button class="${show === k ? 'active' : ''}" onclick="settingsState.faceShow='${k}';refreshFaces()">${l}</button>`).join('')}</div></div>
    <div class="mt-list">${rows.map(({ team, list, close }) => { const pick = d[team] || '', a = list[0], b = list[1];
      return `<div class="mt-row${close ? ' is-close' : ''}"><div class="mt-who"><span>${teamLink(team)} ${close ? '<span class="mt-close">Close call</span>' : ''}</span>
        <small class="muted">${pick ? `Chosen by you | rule: ${a.p.Player}` : `${a.p.Player} ${Math.round(a.here * 10) / 10}${b ? ` vs ${b.p.Player} ${Math.round(b.here * 10) / 10}` : ''}`}</small></div>
        <select aria-label="Face of the Franchise for ${team}" onchange="setFaceDraft('${jsArg(team)}',this.value)">
          <option value="">Rule: ${a.p.Player}</option>${list.slice(0, 15).map(l => `<option value="${l.p.Player.replace(/"/g, '&quot;')}"${pick === l.p.Player ? ' selected' : ''}>${l.p.Player} (${Math.round(l.here * 10) / 10})</option>`).join('')}</select></div>`; }).join('') || '<p class="muted">Nothing here yet.</p>'}</div></div>`;
}
function refreshFaces() { const el = document.getElementById('facesCard'); if (el) el.outerHTML = facesHtml(); }
function setFaceDraft(team, player) {
  const d = settingsState.faceDraft || (settingsState.faceDraft = { ...faceOverrides() });
  if (player) d[team] = player; else delete d[team];
  markSettingsDirty(); refreshFaces();
}
// Settings → Play Styles: which group (guard, wing, big) a player's style is judged in
function stylesHtml() {
  const d = settingsState.styleDraft || {}, q = (settingsState.styleQ || '').toLowerCase(), show = settingsState.styleShow;
  const rows = everyPlayer().filter(hasAvg).map(p => ({ p, auto: autoStyleGroup(p), size: sizeIndex(p) }))
    .map(r => ({ ...r, close: r.p.Position === 'SG' && r.size !== null && Math.abs(r.size - 40) <= 5 }))
    .filter(r => !q || r.p.Player.toLowerCase().includes(q))
    .filter(r => !settingsState.stylePos || r.p.Position === settingsState.stylePos)
    .filter(r => show === 'all' || (show === 'close' ? r.close : d[r.p.Player]))
    .sort((a, b) => a.p.Player.localeCompare(b.p.Player));
  const nm = g => STYLE_GROUP_NAME[g] || '—';
  return `<div class="chart-card" id="stylesCard"><div class="chart-title">${icon('people')} Play Styles</div>
    <p class="muted" style="margin-bottom:10px">A player's style is judged against his group. The rule: PG guard; SG wing when his size (rebounds, blocks and offensive rebounds per 36, 0-100) is 40 or more, else guard; SF wing; PF and C big. Choose a group here to change it.</p>
    <div class="toolbar mt-toolbar"><div class="search-wrap"><span class="icon"><svg class="ic"><use href="#i-search"/></svg></span><input type="text" id="stSearch" placeholder="Search players..." value="${(settingsState.styleQ || '').replace(/"/g, '&quot;')}" oninput="settingsState.styleQ=this.value;refreshStyles()" aria-label="Search players"></div>
      <div class="seg">${[['close', 'Close calls'], ['chosen', 'Chosen by you'], ['all', 'All']].map(([k, l]) => `<button class="${show === k ? 'active' : ''}" onclick="settingsState.styleShow='${k}';refreshStyles()">${l}</button>`).join('')}</div>
      <div class="seg st-pos">${[['', 'All'], ...['PG', 'SG', 'SF', 'PF', 'C'].map(x => [x, x])].map(([k, l]) => `<button class="${(settingsState.stylePos || '') === k ? 'active' : ''}" onclick="settingsState.stylePos='${k}';refreshStyles()">${l}</button>`).join('')}</div></div>
    <div class="mt-list">${rows.map(({ p, auto, size, close }) => { const pick = d[p.Player] || '';
      return `<div class="mt-row${close ? ' is-close' : ''}"><div class="mt-who"><span>${nameLink(p.Player)} ${posBadge(p.Position)}${close ? ' <span class="mt-close">Close call</span>' : ''}</span>
        <small class="muted">${pick ? `Chosen by you | rule: ${nm(auto)}` : `${nm(auto)}${size !== null ? ` | size ${Math.round(size)}` : ''}`} | ${playerTypeName(p) || '—'}</small></div>
        <select aria-label="Group for ${p.Player.replace(/"/g, '&quot;')}" onchange="setStyleDraft('${jsArg(p.Player)}',this.value)">
          <option value="">Rule: ${nm(auto)}</option>${['G', 'W', 'B'].map(g => `<option value="${g}"${pick === g ? ' selected' : ''}>${nm(g)}</option>`).join('')}</select></div>`; }).join('') || '<p class="muted">Nothing matches.</p>'}</div></div>`;
}
function refreshStyles() {
  const el = document.getElementById('stylesCard'); if (!el) return;
  const pos = document.activeElement && document.activeElement.id === 'stSearch' ? document.activeElement.selectionStart : null;
  el.outerHTML = stylesHtml();
  if (pos !== null) { const i = document.getElementById('stSearch'); i.focus(); i.setSelectionRange(pos, pos); }
}
function setStyleDraft(player, g) {
  const d = settingsState.styleDraft || (settingsState.styleDraft = { ...styleGroupOverrides() });
  if (g) d[player] = g; else delete d[player];
  markSettingsDirty(); refreshStyles();
}
function refreshMainTeams() {
  const el = document.getElementById('mainTeams'); if (!el) return;
  const pos = document.activeElement && document.activeElement.id === 'mtSearch' ? document.activeElement.selectionStart : null;
  el.outerHTML = mainTeamsHtml();
  if (pos !== null) { const i = document.getElementById('mtSearch'); i.focus(); i.setSelectionRange(pos, pos); }
}
function setMainTeamDraft(player, team) {
  const d = settingsState.mainDraft || (settingsState.mainDraft = { ...mainTeamOverrides() });
  if (team) d[player] = team; else delete d[player];
  markSettingsDirty(); refreshMainTeams();
}
function legacyDraftSet(k, v) { settingsState.legacyDraft[k] = Math.max(0, Number(v) || 0); markSettingsDirty(); }
function legacyDraftReset() { settingsState.legacyDraft = { ...LEGACY_DEFAULTS }; settingsState.dirty = true; renderSettings(); }

// =====================================================================
// PHONE CARD LISTS
// On narrow screens the wide player tables are swapped for cards (CSS decides
// which one shows); both are rendered from the same sorted slice.
// =====================================================================
function playerCard(row, rank, mode, active) {
  const stat = (key, label) => { const v = fmtStatVal(row, key, mode); return v === '-' ? '' : `<span><b>${v}</b> ${label}</span>`; };
  const honors = [[row.Champions,'title'],[row.MVP,'MVP'],[row.FMVP,'Finals MVP'],[row['All Stars'],'All-Star'],[row.DPOY,'DPOY']]
    .filter(([v]) => getNum(v) > 0).map(([v, l]) => `${v} ${l}${v > 1 && !/MVP|DPOY/.test(l) ? 's' : ''}`);
  // Active players: career averages once the sheet has them, else seasons and honors
  const statsLine = active && !hasAvg(row)
    ? `<span><b>${row.Exp || '—'}</b> seasons</span><span><b>${row['All NBA Team'] || 0}</b> All-NBA</span><span><b>${row['Finals App'] || 0}</b> Finals</span>`
    : stat('PTS', mode === 'avg' || active ? 'PPG' : 'PTS') + stat('REB', mode === 'avg' || active ? 'RPG' : 'REB') + stat('AST', mode === 'avg' || active ? 'APG' : 'AST') + `<span><b>${numFmt(row.GP)}</b> GP</span>`;
  return `<div class="pcard" role="button" tabindex="0" onclick="openPlayerModal('${jsArg(row.Player)}')" onkeydown="if(event.key==='Enter')this.click()">
    ${rank != null ? `<div class="pc-rank">${rank}</div>` : ''}
    <div class="pc-body">
      <div class="pc-top"><span class="pc-name">${row.Player}</span>${posBadge(row.Position)}</div>
      <div class="pc-meta">${row.Season || ''}${active ? '' : ' | ' + [...new Set(['Team','Team2','Team3'].map(k => row[k]).filter(Boolean))].join(', ')}</div>
      <div class="pc-stats">${statsLine}</div>
      ${(() => { const l = legacyRow(row), b = badgeRow(row), r2 = (l ? `<span><b>#${l.rank}</b> legacy</span>` : '') + (b && b.n ? `<span><b>${b.n}</b> badges${b.leg ? ` | ${b.leg}★` : ''}</span>` : ''); return r2 ? `<div class="pc-stats pc-stats2">${r2}</div>` : ''; })()}
      ${honors.length ? `<div class="pc-honors">${honors.join(' | ')}</div>` : ''}
    </div>
  </div>`;
}
// Phone "Sort by" picker: same sort state the table headers use
// Phone sort menus: the column comes from the menu, the direction from the ↓/↑ button next to it
const mSortDir = { players: -1, top20: -1, pos: -1, cur: -1 };
function flipSortDir(key) {
  mSortDir[key] = -mSortDir[key];
  const btn = document.getElementById(key + 'SortDir');
  if (btn) btn.textContent = mSortDir[key] < 0 ? '↓ High first' : '↑ Low first';
  const sel = btn?.parentElement.querySelector('select.m-sort');
  mobileSort(key, sel ? sel.value : '');
}
function mobileSort(key, col) {
  if (!col) delete sortStates[key];
  else sortStates[key] = { col, dir: mSortDir[key] };
  // No column picked: the button reverses the list's own order (sheet order, rank or newest first)
  if (!col) {
    if (key === 'top20') sortStates.top20 = { col: 'Rank', dir: -mSortDir[key] };
    else if (key === 'pos') sortStates.pos = { col: 'Rank', dir: -mSortDir[key] };
    else if (key === 'cur') { if (mSortDir[key] > 0) sortStates.cur = { col: 'Season', dir: -1 }; }
    else if (mSortDir[key] > 0) sortStates[key] = { col: '_row', dir: -1 };
  }
  if (key === 'cur') { curState.page = 1; renderCurrent(); return; }
  ({ players: playersState, top20: top20State, pos: posState })[key].page = 1;
  TABLE_RENDERERS[key]();
}

// =====================================================================
// INSTALLED APP (PWA)
// Only where the page ships its manifest (GitHub Pages or a local server),
// not inside the claude.ai viewer, which can't run service workers.
// =====================================================================
const canInstall = !!document.querySelector('link[rel="manifest"]') && /^https?:$/.test(location.protocol);
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (canInstall && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(err => console.warn('Offline support unavailable:', err)));
}
// Ask the browser to keep the saved workbook even when the phone is short on space
try { navigator.storage?.persist?.().catch(() => {}); } catch (e) {}
// iPhone's file picker greys out .xlsm when the input lists extensions; the file is still checked on load
if (isIOS) fileInput.removeAttribute('accept');

let installEvent = null;
function installHintDismissed() { try { return localStorage.getItem('nba2k17-install-hint') === 'off'; } catch (e) { return false; } }
function dismissInstallHint() {
  document.getElementById('installHint').hidden = true;
  try { localStorage.setItem('nba2k17-install-hint', 'off'); } catch (e) {}
}
function showInstallHint() {
  if (!canInstall || isStandalone || installHintDismissed() || !matchMedia('(max-width: 900px)').matches) return;
  const how = document.getElementById('installHow'), btn = document.getElementById('installBtn');
  if (installEvent) { how.textContent = 'Install it for full-screen, offline use.'; btn.hidden = false; }
  else if (isIOS) how.textContent = 'Tap Share, then "Add to Home Screen".';
  else how.textContent = 'Use your browser menu, then "Install app" or "Add to Home screen".';
  document.getElementById('installHint').hidden = false;
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; showInstallHint(); });
document.getElementById('installBtn').addEventListener('click', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice.catch(() => {});
  installEvent = null;
  dismissInstallHint();
});
window.addEventListener('appinstalled', dismissInstallHint);
setTimeout(showInstallHint, 1500);
