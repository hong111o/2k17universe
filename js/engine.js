// 2K17 NBA Stats Database · Calculations: draft codes, advanced stats, percentiles, legacy score, Draft page and franchise legends.
// Loaded in order by index.html; all files share one global scope.

// =====================================================================
// PLAYER ENGINE
// Everything below is derived from the workbook: draft codes, advanced
// stats, percentiles, legacy score, similar players and titles per team.
// Results are cached per workbook load (engineCache is reset in parseWorkbook).
// =====================================================================
let engineCache = {};
const cached = (key, fn) => (key in engineCache ? engineCache[key] : (engineCache[key] = fn()));
const POS_NAMES = { PG: 'Point Guard', SG: 'Shooting Guard', SF: 'Small Forward', PF: 'Power Forward', C: 'Center' };
const careerPlayers = () => DB.allPlayers.filter(p => p.Player);
const everyPlayer = () => cached('everyPlayer', () => [...DB.allPlayers, ...DB.currentPlayers].filter(p => p.Player));
const isActive = p => DB.currentPlayers.includes(p);
// The player's own record. Top 20 / position sheet rows are copies, and a page left open across a workbook
// reload holds the old record; results are stored under the player's name, so they must come from his own record.
const ownRecord = p => { if (!p || !p.Player || cached('everySet', () => new Set(everyPlayer())).has(p)) return p; return resolvePlayer(p.Player) || p; };
// Active players have career averages (no totals until they retire)
const hasAvg = p => perGame(p, 'PTS') !== null;
// Career leaders and ranks (averages, rates, percentages) also count active players with 400+ games
const avgPool = () => cached('avgPool', () => [...careerPlayers(), ...DB.currentPlayers.filter(x => x.Player && hasAvg(x))]);
// Rookie of the Year: NBA History's ROTY column gives the season; All Players only marks "o"
const rotyByPlayer = () => cached('rotyByPlayer', () => {
  const m = {};
  DB.history.forEach(h => h.ROTY && h.ROTY !== '-' && coNames(h.ROTY).forEach(n => { const p = resolvePlayer(n, h.Season); if (p) (m[p.Player] = m[p.Player] || []).push(Number(h.Season)); }));
  return m;
});
const rotySeasons = p => (p && rotyByPlayer()[p.Player]) || [];
const isRoty = p => !!p && (/^o$/i.test(String(p.ROTY || '').trim()) || rotySeasons(p).length > 0);

// "03Rnd1Pick1" -> {year: 2003, round: 1, pick: 1}; also handles Territorial, Undrafted,
// ABA picks and the typos in the sheet ("58Rnd1Pcik1", "67Rick1Pick14", "79RndPick1")
function draftInfo(p) {
  p = ownRecord(p);
  return cached('draft|' + p.Player, () => {
    const code = String(p.Draft || '').trim();
    const m = code.match(/^(\d{2})/);
    if (!m) return null;
    const span = careerSpan(p.Season);
    const start = span ? span[0] : 2000;
    let year = Math.floor((start - 1) / 100) * 100 + Number(m[1]);
    if (year > start) year -= 100;
    const info = { year, code, round: null, pick: null, kind: 'pick', league: /ABA/i.test(code) ? 'ABA' : 'NBA' };
    if (/territorial/i.test(code)) info.kind = 'territorial';
    else if (/undrafted/i.test(code)) info.kind = 'undrafted';
    else {
      const rd = code.match(/R[a-z]*(\d)(?=\s*P|\s*\(|$)/i);
      const pk = code.match(/P[a-z]*(\d+)\s*$/i);
      info.round = rd ? Number(rd[1]) : (pk ? 1 : null);
      info.pick = pk ? Number(pk[1]) : null;
    }
    return info;
  });
}
function draftLabel(d) {
  if (!d) return '—';
  if (d.kind === 'territorial') return `${d.year} | Territorial pick`;
  if (d.kind === 'undrafted') return `${d.year} | Undrafted`;
  return `${d.year}${d.league === 'ABA' ? ' ABA' : ''} | Round ${d.round ?? '?'}${d.pick ? ' | Pick ' + d.pick : ''}`;
}

// Career advanced stats from the workbook's totals and per-game columns.
// Formulas: TS% = PTS / (2 x (FGA + 0.44 x FTA)); eFG% = (FGM + 0.5 x 3PM) / FGA;
// per 36 = per-game x 36 / MPG; AST/TO = APG / TOV; 3PA rate = 3PA / FGA;
// FT rate = FTA / FGA; double-double rate = DD2 / GP.
// Three to a row: per 36, overall, efficiency, rates
const ADV_DEFS = [
  { key: 'pts36',  label: 'Pts per 36',   fmt: v => v.toFixed(1), how: 'Points per game scaled to 36 minutes' },
  { key: 'reb36',  label: 'Reb per 36', fmt: v => v.toFixed(1), how: 'Rebounds per game scaled to 36 minutes' },
  { key: 'ast36',  label: 'Ast per 36',  fmt: v => v.toFixed(1), how: 'Assists per game scaled to 36 minutes' },
  { key: 'usg',    label: 'Usage per 36', fmt: v => v.toFixed(1), how: 'Plays used per 36 minutes: FGA + 0.44 × FTA + turnovers. Not shown for careers before 1977-78 (turnovers not recorded)' },
  { key: 'gmsc',   label: 'Game Score',      fmt: v => v.toFixed(1), how: 'Per game: points + 0.4 FGM − 0.7 FGA − 0.4 missed FT + 0.7 off. reb + 0.3 def. reb + steals + 0.7 assists + 0.7 blocks − turnovers − 0.4 fouls (fouls not in the workbook: 2.5 a game assumed). Not shown for careers that started before 1973-74, when steals, blocks and turnovers were not yet counted.' },
  { key: 'eff',    label: 'Efficiency',      fmt: v => v.toFixed(1), how: 'Per game: points + rebounds + assists + steals + blocks − missed field goals − missed free throws − turnovers. Not shown for careers that started before 1973-74.' },
  { key: 'ts',     label: 'True Shooting', fmt: v => (v * 100).toFixed(1) + '%', how: 'Points ÷ (2 × (FGA + 0.44 × FTA)): scoring efficiency counting 3s and free throws' },
  { key: 'efg',    label: 'Effective FG',  fmt: v => (v * 100).toFixed(1) + '%', how: '(FGM + 0.5 × 3PM) ÷ FGA: field goals with 3s worth 1.5' },
  { key: 'stocks', label: 'Stocks', fmt: v => v.toFixed(1), how: 'Stocks: steals plus blocks per game' },
  { key: 'astr',   label: 'Assist Ratio', fmt: v => (v * 100).toFixed(1) + '%', how: 'Share of his plays ending in an assist: AST ÷ (FGA + 0.44 × FTA + AST + TO). Not shown for careers before 1977-78 (turnovers not recorded)' },
  { key: 'astTo',  label: 'Ast / TO', fmt: v => v.toFixed(2), how: 'Assists per game ÷ turnovers per game' },
  { key: 'tovp',   label: 'Turnover %', low: true, fmt: v => (v * 100).toFixed(1) + '%', how: 'Share of his plays ending in a turnover: TO ÷ (FGA + 0.44 × FTA + TO). Lower is better' },
  { key: 'ftr',    label: 'FT Rate', fmt: v => (v * 100).toFixed(1) + '%', how: 'Free-throw attempts per shot: FTA ÷ FGA' },
  { key: 'par3',   label: '3PA Rate', fmt: v => (v * 100).toFixed(1) + '%', how: 'Share of shots taken from three: 3PA ÷ FGA' },
  { key: 'dd2r',   label: 'Dbl-Dbl Rate', fmt: v => (v * 100).toFixed(1) + '%', how: 'Share of games with a double-double: DD2 ÷ GP' },
];
// Active players: only what career averages allow
// Active players: no double-double count, so Off. Reb % takes that box
const ADV_ACTIVE = ADV_DEFS.map(d => d.key === 'dd2r' ? 'orebp' : d.key);
const ADV_OREB = { key: 'orebp', label: 'Off. Reb %', fmt: v => (v * 100).toFixed(1) + '%', how: 'Share of his rebounds on offense: OREB ÷ REB' };
// All-time rank of a career number among careers of 400+ games (3P% also needs 250+ attempts);
// only the top 20 get a tag. Game Score / Efficiency already leave out careers before 1973-74.
const RANK_MIN_GP = 400, RANK_TOP = 20;
// Shooting % need enough makes, the NBA's own rule for career leaders: 2,000 field goals, 250 threes, 1,200 free throws
const PCT_MIN = { 'FG%': ['FGM', 2000], '3P%': ['3PM', 250], 'FT%': ['FTM', 1200] };
function qualifies(x, key) { if (getNum(x.GP) < RANK_MIN_GP) return false; const m = PCT_MIN[key]; return !m || getNum(x[m[0]]) >= m[1]; }
function careerRank(p, key, get) {
  const list = cached('crank|' + key, () => avgPool().filter(x => qualifies(x, key))
    .map(x => ({ x, v: get(x) })).filter(o => o.v !== null && o.v !== undefined && isFinite(o.v)).sort((a, b) => b.v - a.v));
  const me = list.find(o => o.x === p); if (!me) return null;
  const rk = list.filter(o => o.v > me.v).length + 1; return rk <= RANK_TOP ? rk : null;
}
// Average games per season, counted as 82-game seasons: real NBA seasons before the game era were
// sometimes shorter (60–80 games in the early years, 50 in 1999, 66 in 2012); every other season has 82
const SEASON_GAMES = { 1947: 60, 1948: 48, 1949: 60, 1950: 68, 1951: 68, 1952: 66, 1953: 71, 1954: 72, 1955: 72, 1956: 72, 1957: 72, 1958: 72, 1959: 72,
  1960: 75, 1961: 79, 1962: 80, 1963: 80, 1964: 80, 1965: 80, 1966: 80, 1967: 81, 1999: 50, 2012: 66 };
// Every season in a career string like "1985-93,94-98,01-03" or "2062-"
function careerYears(season) {
  const out = []; let prev = null;
  for (const seg of String(season || '').split(',')) {
    const m = seg.trim().match(/^(\d{2,4})\s*-\s*(\d{2,4})?$/); if (!m) continue;
    let a = +m[1]; if (m[1].length < 4) { if (prev === null) continue; a += Math.floor(prev / 100) * 100; if (a < prev) a += 100; }
    let b = m[2] === undefined ? (DB.latestSeason || a) : +m[2]; if (m[2] !== undefined && m[2].length < 4) { b += Math.floor(a / 100) * 100; if (b < a) b += 100; }
    for (let y = a; y <= b; y++) out.push(y); prev = b;
  }
  return out;
}
function gpSeasonNum(p) {
  const gp = getNum(p.GP), ex = getNum(p.Exp); if (!(gp > 0 && ex > 0)) return null;
  const yrs = careerYears(p.Season), len = yrs.length ? yrs.reduce((t, y) => t + (SEASON_GAMES[y] || 82), 0) / yrs.length : 82;
  return Math.min(82, gp / ex * 82 / len);
}
function gpSeason(p) { const v = gpSeasonNum(p); return v === null ? '—' : v.toFixed(1); }
// Rank tag in the box's top-right corner ("#1", plus "all-time" where there is room); none outside the top 20
const rankTag = rk => rk ? `<div class="srank${rk <= 3 ? ' podium' : ''}" title="#${rk} all-time">#${rk}<span class="rk-w"> all-time</span></div>` : '';
function advStats(p) {
  p = ownRecord(p);
  return cached('adv|' + p.Player, () => {
    // Active players have averages, not totals: rebounds, assists, steals, blocks, turnovers and minutes are average x games
    const n = k => { const v = getNum(p[k]); if (v !== -Infinity) return v;
      if (!['REB', 'AST', 'STL', 'BLK', 'TO', 'MIN'].includes(k)) return null; const a = perGame(p, k), gp = getNum(p.GP); return a !== null && gp > 0 ? a * gp : null; };
    const pg = k => perGame(p, k);
    const div = (a, b) => (a === null || b === null || !b) ? null : a / b;
    const mpg = pg('MIN');
    const per36 = k => { const v = pg(k); return v === null || !mpg ? null : v * 36 / mpg; };
    const fga = n('FGA'), fta = n('FTA'), pts = n('PTS');
    const stl = pg('STL'), blk = pg('BLK');
    return {
      ts: fga && fta !== null && pts !== null ? pts / (2 * (fga + 0.44 * fta)) : null,
      efg: fga && n('FGM') !== null ? (n('FGM') + 0.5 * (n('3PM') || 0)) / fga : null,
      pts36: per36('PTS'), reb36: per36('REB'), ast36: per36('AST'),
      stocks: stl !== null && blk !== null ? stl + blk : null,
      astTo: div(pg('AST'), pg('TO')),
      par3: n('3PA') !== null && fga ? n('3PA') / fga : null,
      ftr: fta !== null && fga ? fta / fga : null,
      dd2r: div(n('DD2'), n('GP')),
      orebp: (() => { const o = n('Avg OREB'), r = pg('REB'), sp = careerSpan(p.Season); return o === null || !r || (sp && sp[0] < 1974) ? null : o / r; })(),
      // Usage and turnover share need turnovers, recorded from 1977-78 on
      ...(() => { const sp = careerSpan(p.Season), to = n('TO'), min = n('MIN');
        if (!sp || sp[0] < 1978 || to === null || fga === null || fta === null) return { usg: null, tovp: null, astr: null };
        const plays = fga + 0.44 * fta + to;
        const ast = n('AST');
        return { usg: min ? plays / min * 36 : null, tovp: plays ? to / plays : null, astr: ast !== null && plays + ast ? ast / (plays + ast) : null }; })(),
      // Where his points came from: 2s, 3s, free throws (no 3-point line before 1979-80)
      mix: (() => { const fgm = n('FGM'), ftm = n('FTM'), tpm = n('3PM') || 0; if (fgm === null || ftm === null) return null;
        const p2 = (fgm - tpm) * 2, p3 = tpm * 3, tot = p2 + p3 + ftm; return tot > 0 ? { two: p2 / tot, three: p3 / tot, ft: ftm / tot } : null; })(),
      ...(() => { // Game Score and Efficiency per game; careers from before 1973-74 lack steals, blocks and turnovers
        const gp = n('GP'), sp = careerSpan(p.Season), old = !sp || sp[0] < 1974;
        const pt = n('PTS'), fgm = n('FGM'), fta2 = n('FTA'), ftm = n('FTM'), reb = n('REB'), ast = n('AST'), st = n('STL'), bk = n('BLK'), to = n('TO'), orp = n('Avg OREB');
        if (!gp || old || [pt, fgm, fga, fta2, ftm, reb, ast, st, bk, to].some(v => v === null)) return { gmsc: null, eff: null };
        const g = v => v / gp, oreb = orp !== null ? orp : g(reb) * 0.28, dreb = g(reb) - oreb;
        return {
          gmsc: g(pt) + 0.4 * g(fgm) - 0.7 * g(fga) - 0.4 * g(fta2 - ftm) + 0.7 * oreb + 0.3 * dreb + g(st) + 0.7 * g(ast) + 0.7 * g(bk) - 0.4 * 2.5 - g(to),
          eff: g(pt + reb + ast + st + bk - (fga - fgm) - (fta2 - ftm) - to),
        };
      })(),
    };
  });
}

// Percentile bars: share of players below this value (ties count half)
const PCT_METRICS = [
  { key: 'PTS', label: 'Scoring', get: p => perGame(p, 'PTS'), fmt: v => v.toFixed(1) + ' PPG' },
  { key: 'REB', label: 'Rebounding', get: p => perGame(p, 'REB'), fmt: v => v.toFixed(1) + ' RPG' },
  { key: 'AST', label: 'Playmaking', get: p => perGame(p, 'AST'), fmt: v => v.toFixed(1) + ' APG' },
  { key: 'STL', label: 'Steals', get: p => perGame(p, 'STL'), fmt: v => v.toFixed(1) + ' SPG' },
  { key: 'BLK', label: 'Blocks', get: p => perGame(p, 'BLK'), fmt: v => v.toFixed(1) + ' BPG' },
  { key: 'ts', label: 'Efficiency', get: p => advStats(p).ts, fmt: v => (v * 100).toFixed(1) + '% TS' },
  { key: '3P', label: '3-point shooting', get: p => { const v = getNum(p['3P%']); return v === -Infinity ? null : v; }, fmt: v => v.toFixed(1) + '% 3P' },
  { key: 'FT', label: 'Free throws', get: p => { const v = getNum(p['FT%']); return v === -Infinity ? null : v; }, fmt: v => v.toFixed(1) + '% FT' },
  { key: 'astTo', label: 'Ball security', get: p => advStats(p).astTo, fmt: v => v.toFixed(2) + ' AST/TO' },
  { key: 'GP', label: 'Durability', get: p => { const v = getNum(p.GP); return v === -Infinity ? null : v; }, fmt: v => Math.round(v).toLocaleString() + ' games' },
];
function percentile(metric, p, pool) {
  const v = metric.get(p);
  if (v === null || v === undefined || isNaN(v)) return null;
  // An active player is not in the retired pool: count him in so the scale still runs 0-100
  const vals = (pool.includes(p) ? pool : [...pool, p]).map(metric.get).filter(x => x !== null && x !== undefined && !isNaN(x));
  if (vals.length < 2) return null;
  const below = vals.filter(x => x < v).length, same = vals.filter(x => x === v).length;
  return Math.round(100 * (below + (same - 1) / 2) / (vals.length - 1));
}

// Legacy score: a points system for honors and production (source: a points system
// posted on a Chinese basketball platform, adapted to what the workbook records).
// Repeat awards earn less each time (decay step down to a floor); MVP and Finals MVP
// keep the previous value when won in back-to-back seasons. Every value is editable in
// Settings and stored per browser.
const LEGACY_SCHEMA = [
  { group: 'MVP', items: [['mvp', 'Base points', 250], ['mvpStep', 'Drop per repeat', 0.1], ['mvpFloor', 'Lowest multiplier', 0.7]] },
  { group: 'Finals MVP', items: [['fmvp', 'Base points', 100], ['fmvpStep', 'Drop per repeat', 0.1], ['fmvpFloor', 'Lowest multiplier', 0.7]] },
  { group: 'Defensive Player of the Year', items: [['dpoy', 'Base points', 50], ['dpoyStep', 'Drop per repeat', 0.2], ['dpoyFloor', 'Lowest multiplier', 0.4]] },
  { group: 'Other awards', items: [['roy', 'Rookie of the Year', 20], ['smoy', '6th Man of the Year', 25], ['mip', 'Most Improved Player', 25], ['otherStep', 'Drop per repeat', 0.1], ['otherFloor', 'Lowest multiplier', 0.2]] },
  { group: 'All-Star', items: [['allStar', 'Base points', 25], ['allStarStep', 'Drop per repeat', 0.1], ['allStarFloor', 'Lowest multiplier', 0.2]] },
  { group: 'Team selections (one shared count)', items: [['allNba1', 'All-NBA 1st Team', 100], ['allNba2', 'All-NBA 2nd Team', 50], ['allNba3', 'All-NBA 3rd Team', 25],
      ['allDef1', 'All-Defensive 1st Team', 15], ['allDef2', 'All-Defensive 2nd Team', 10], ['rookie1', 'All-Rookie 1st Team', 10], ['rookie2', 'All-Rookie 2nd Team', 5],
      ['teamStep', 'Drop per selection', 0.2], ['teamFloor', 'Lowest multiplier', 0.2]] },
  { group: 'Stat titles (Season Stat Leader)', items: [['ptsTitle', 'Scoring title', 100], ['rebTitle', 'Rebounding title', 40], ['astTitle', 'Assists title', 40],
      ['stlTitle', 'Steals title', 18], ['blkTitle', 'Blocks title', 18], ['titleStep', 'Drop per repeat', 0.2], ['titleFloor', 'Lowest multiplier', 0.2]] },
  { group: 'Championship roles (NBA History champion stars)', items: [['roleSingle', 'Only star listed (single core)', 120], ['roleFranchise', 'Top star (franchise player)', 100],
      ['roleCoStar', 'Co-stars (top two within the rating gap)', 80], ['roleSecond', 'Second star', 70], ['roleCore', 'Third star (core)', 60],
      ['roleRotation', 'Title as a non-listed player (rotation)', 25], ['coStarGap', 'Co-star rating gap', 2]] },
  { group: 'Finals runner-up roles (NBA History runner-up stars)', items: [['ruSingle', 'Only star listed (single core)', 60], ['ruFranchise', 'Top star (franchise player)', 50],
      ['ruCoStar', 'Co-stars (top two within the rating gap)', 40], ['ruSecond', 'Second star', 35], ['ruCore', 'Third star (core)', 30],
      ['ruRotation', 'Finals loss as a non-listed player (rotation)', 12]] },
  { group: 'Career production', items: [['pts1000', 'Per 1,000 career points', 8], ['other1000', 'Per 1,000 rebounds, assists or steals + blocks', 4]] },
];
const LEGACY_DEFAULTS = Object.fromEntries(LEGACY_SCHEMA.flatMap(g => g.items.map(([k, , v]) => [k, v])));
function legacyWeights() {
  try { return { ...LEGACY_DEFAULTS, ...JSON.parse(localStorage.getItem('nba2k17-legacy-v2') || '{}') }; }
  catch (e) { return { ...LEGACY_DEFAULTS }; }
}
function otherAwardCount(p) {
  const m = String(p['Other Award'] || '').match(/\((\d+)\)/);
  return m ? Number(m[1]) : 0;
}
const awardCount = (p, re) => { const m = String(p['Other Award'] || '').match(re); return m ? Number(m[1]) : 0; };
// Sum of base x multiplier for each repeat. Multiplier starts at 1 and drops by step per
// repeat down to floor; with streak, a back-to-back season keeps the previous multiplier.
// Awards with no known season (older than NBA History) count first, as non-consecutive.
function decayedPoints(base, count, step, floor, seasons, streak) {
  const yrs = [...Array(Math.max(0, count - (seasons || []).length)).fill(null), ...[...(seasons || [])].sort((a, b) => a - b)].slice(0, count);
  let total = 0, prevC = null, prevY = null;
  yrs.forEach((y, k) => {
    let c = Math.max(floor, 1 - step * k);
    if (streak && y !== null && prevY !== null && y === prevY + 1) c = prevC;
    total += base * c; prevC = c; prevY = y;
  });
  return total;
}
// Seasons, roles and stat titles per player, read once from NBA History and Season Stat Leader
function legacyContext() {
  return cached('legacyContext', () => {
    const w = legacyWeights(), ctx = { mvp: {}, fmvp: {}, roles: {}, ruRoles: {}, titles: {}, firstHistory: Infinity };
    const push = (map, p, v) => (map[p.Player] = map[p.Player] || []).push(v);
    DB.history.forEach(h => {
      const yr = Number(h.Season);
      if (isNaN(yr)) return;
      ctx.firstHistory = Math.min(ctx.firstHistory, yr);
      [['MVP', 'mvp'], ['FMVP', 'fmvp']].forEach(([k, m]) => { const p = h[k] && h[k] !== '-' ? resolvePlayer(h[k], yr) : null; if (p) push(ctx[m], p, yr); });
      // Champion and runner-up stars get roles the same way: one listed star is a single core,
      // top two within the rating gap are co-stars, otherwise franchise / second / core
      const assign = (list, map, keys) => {
        const stars = list.filter(x => x && x !== '-').map(x => {
          const r = String(x).match(/\((\d+)\)\s*$/);
          return { p: resolvePlayer(String(x).replace(/\s*\(\d+\)\s*$/, '').trim(), yr), rating: r ? Number(r[1]) : null };
        });
        if (!stars.length) return;
        const coStars = stars.length > 1 && stars[0].rating !== null && stars[1].rating !== null && stars[0].rating - stars[1].rating <= w.coStarGap;
        stars.forEach((st, i) => {
          if (!st.p) return;
          const k = stars.length === 1 ? 0 : coStars && i < 2 ? 2 : i === 0 ? 1 : i === 1 ? 3 : 4;
          push(map, st.p, { yr, key: keys[k], label: ['single core', 'franchise player', 'co-star', 'second star', 'core'][k] });
        });
      };
      assign([h.Star1, h.Star2, h.Star3], ctx.roles, ['roleSingle', 'roleFranchise', 'roleCoStar', 'roleSecond', 'roleCore']);
      assign([h.RU1, h.RU2, h.RU3], ctx.ruRoles, ['ruSingle', 'ruFranchise', 'ruCoStar', 'ruSecond', 'ruCore']);
    });
    [['PtsLeader', 'ptsTitle'], ['RebLeader', 'rebTitle'], ['AstLeader', 'astTitle'], ['StlLeader', 'stlTitle'], ['BlkLeader', 'blkTitle']].forEach(([k, key]) =>
      DB.statLeaders.forEach(r => { const p = r[k] ? resolvePlayer(r[k], r.Season) : null; if (p) { const t = (ctx.titles[p.Player] = ctx.titles[p.Player] || {}); t[key] = (t[key] || 0) + 1; } }));
    return ctx;
  });
}
const championRole = (p, yr) => (legacyContext().roles[p.Player] || []).find(r => r.yr === yr);
function legacy(p) {
  p = ownRecord(p);
  return cached('legacy|' + p.Player, () => {
    const w = legacyWeights(), ctx = legacyContext();
    const n = k => { const v = getNum(p[k]); return v === -Infinity ? 0 : Math.round(v); };
    // Active players have no totals yet: estimate them as career average x games played
    const tot = k => { const v = getNum(p[k]); if (v !== -Infinity) return Math.round(v); const pg = perGame(p, k), gp = getNum(p.GP); return pg !== null && gp > 0 ? Math.round(pg * gp) : 0; };
    const roty = isRoty(p);
    const rookieTeam = String(p.RookieTeam ?? p['Rookie Team'] ?? '').trim();
    const teamPicks = [...Array(n('1st Team')).fill(w.allNba1), ...Array(n('2nd Team')).fill(w.allNba2), ...Array(n('3rd Team')).fill(w.allNba3),
      ...Array(n('1st D Team')).fill(w.allDef1), ...Array(n('2nd D Team')).fill(w.allDef2), ...(rookieTeam === '1st' ? [w.rookie1] : rookieTeam === '2nd' ? [w.rookie2] : [])];
    // Titles: listed champion stars get their role; titles older than NBA History are
    // estimated from career level; any other title counts as a rotation player's
    const roles = ctx.roles[p.Player] || [];
    const unlisted = Math.max(0, n('Champions') - roles.length);
    const ruRoles = ctx.ruRoles[p.Player] || [];
    const unlistedLosses = Math.max(0, n('Finals App') - n('Champions') - ruRoles.length);
    const span = careerSpan(p.Season);
    const preHistoryRole = n('MVP') > 0 ? w.roleFranchise : (n('1st Team') > 0 || n('All Stars') >= 5) ? w.roleCore : w.roleRotation;
    const unlistedEach = span && span[0] < ctx.firstHistory ? preHistoryRole : w.roleRotation;
    const t = ctx.titles[p.Player] || {};
    const parts = {
      mvp: decayedPoints(w.mvp, n('MVP'), w.mvpStep, w.mvpFloor, ctx.mvp[p.Player], true),
      fmvp: decayedPoints(w.fmvp, n('FMVP'), w.fmvpStep, w.fmvpFloor, ctx.fmvp[p.Player], true),
      titles: roles.reduce((a, r) => a + w[r.key], 0) + unlisted * unlistedEach,
      // Finals losses: listed runner-up stars by role, every other loss as a rotation player
      finals: ruRoles.reduce((a, r) => a + w[r.key], 0) + unlistedLosses * w.ruRotation,
      teams: teamPicks.sort((a, b) => b - a).reduce((a, v, k) => a + v * Math.max(w.teamFloor, 1 - w.teamStep * k), 0),
      allStar: decayedPoints(w.allStar, n('All Stars'), w.allStarStep, w.allStarFloor),
      dpoy: decayedPoints(w.dpoy, n('DPOY'), w.dpoyStep, w.dpoyFloor),
      statTitles: ['ptsTitle', 'rebTitle', 'astTitle', 'stlTitle', 'blkTitle'].reduce((a, k) => a + decayedPoints(w[k], t[k] || 0, w.titleStep, w.titleFloor), 0),
      other: (roty ? w.roy : 0) + decayedPoints(w.smoy, awardCount(p, /6th Man\s*\((\d+)\)/i), w.otherStep, w.otherFloor) + decayedPoints(w.mip, awardCount(p, /MIP\s*\((\d+)\)/i), w.otherStep, w.otherFloor),
      production: (tot('PTS') * w.pts1000 + (tot('REB') + tot('AST') + tot('STL') + tot('BLK')) * w.other1000) / 1000,
    };
    // Awards-vs-stats slider: 50/50 keeps the formula as set; each side scales 0x to 2x
    const r = legacyRatio() / 100;
    Object.keys(parts).forEach(k => { parts[k] *= k === 'production' ? 2 * r : 2 * (1 - r); });
    const total = Object.values(parts).reduce((a, b) => a + b, 0);
    return { total, parts };
  });
}
const LEGACY_PARTS = [['mvp', 'MVP'], ['fmvp', 'Finals MVP'], ['titles', 'Title roles'], ['finals', 'Conference titles'], ['teams', 'All-NBA / Def / Rookie'], ['allStar', 'All-Star'], ['dpoy', 'DPOY'], ['statTitles', 'Stat titles'], ['other', 'ROY / 6MOY / MIP'], ['production', 'Production']];
function legacyRatio() {
  try { const v = localStorage.getItem('nba2k17-legacy-ratio'); return v === null || isNaN(Number(v)) ? 50 : Math.min(100, Math.max(0, Number(v))); } catch (e) { return 50; }
}
let ratioFrame = 0;
function setLegacyRatio(v) {
  v = Math.min(100, Math.max(0, Number(v) || 0));
  try { localStorage.setItem('nba2k17-legacy-ratio', String(v)); } catch (e) {}
  syncRatioBar();
  cancelAnimationFrame(ratioFrame);
  ratioFrame = requestAnimationFrame(() => { engineCache = {}; renderLegacy(); });
}
function syncRatioBar() {
  const r = legacyRatio(), input = document.getElementById('legacyRatio'), out = document.getElementById('legacyRatioOut');
  if (input && Number(input.value) !== r) input.value = r;
  if (out) out.textContent = r === 50 ? 'Awards 50% | Stats 50% (formula as set)' : `Awards ${100 - r}% | Stats ${r}%`;
}
function legacyRanking() {
  return cached('legacyRanking', () => withRanks(everyPlayer().map(p => ({ p, score: legacy(p).total })).sort((a, b) => b.score - a.score), r => Math.round(r.score)));
}
// ---------------------------------------------------------------------
// DECADE TEAMS AND ERAS (Decade NBA Team sheet): the best five of each decade start,
// eight more on the bench; the era is named after the decade's best player.
// ---------------------------------------------------------------------
const decadeStart = d => { const m = String(d.decade || '').match(/(\d{4})/); return m ? Number(m[1]) : null; };
// The era's name as written between the quote marks ("The ”LeBron” Era" → LeBron); any quote style
const eraName = d => { const s = String(d.era || ''); const m = s.match(/[\"'“”‘’]\s*([^\"'“”‘’]+?)\s*[\"'“”‘’]/); return m ? m[1].trim() : s.replace(/^the\s+|\s+era$/gi, '').trim(); };
// The decade's era player: the starter whose first or last name is the era name
function eraPlayer(d) {
  const nm = eraName(d).toLowerCase(); if (!nm) return null;
  const starters = (d.starter || []).map(n => resolvePlayer(n)).filter(Boolean);
  return starters.find(p => p.Player.toLowerCase().split(/\s+/).includes(nm)) || starters.find(p => p.Player.toLowerCase().includes(nm)) || null;
}
// Every Decade Team spot a player holds: [{ decade, start, role: 'starter' | 'bench', era }]
function playerDecades(p) {
  p = ownRecord(p);
  return cached('decades|' + p.Player, () => (DB.decades || []).flatMap(d => {
    const has = list => (list || []).some(n => resolvePlayer(n) === p);
    const role = has(d.starter) ? 'starter' : has(d.subs) ? 'bench' : null;
    return role ? [{ decade: d.decade.replace(/\s*era$/i, ''), start: decadeStart(d), role, era: eraPlayer(d) === p }] : [];
  }).sort((a, b) => a.start - b.start));
}
// The era a season belongs to (2077–78 is in the 2070s)
function seasonEra(yr) {
  const start = Math.floor(Number(yr) / 10) * 10;
  const d = (DB.decades || []).find(x => decadeStart(x) === start);
  return d && eraName(d) ? { name: eraName(d), label: String(d.era).replace(/[\"'“”‘’]/g, '').replace(/\s+/g, ' ').trim(), player: eraPlayer(d), decade: start + 's' } : null;
}
const legacyRankOf = p => legacyRanking().find(r => r.p === p)?.rank;
// Legacy score and rank for any list row (Top 20 and position sheets hold copies of the player)
const legacyRow = row => { const p = everyPlayer().includes(row) ? row : resolvePlayer(row.Player); return p ? { p, score: legacy(p).total, rank: legacyRankOf(p) } : null; };
// Badges held by a sheet row's player (count and Legendary count), for player lists
const badgeRow = row => { const p = everyPlayer().includes(row) ? row : resolvePlayer(row.Player); if (!p || typeof playerBadges !== 'function') return null; const l = playerBadges(p); return { n: l.length, leg: l.filter(x => x.lv === 4).length }; };
const badgeCell = row => { const b = badgeRow(row); return b && b.n ? `<span title="${b.leg} Legendary">${b.n}${b.leg ? ` <small class="bd-leg">${b.leg}★</small>` : ''}</span>` : '<span class="muted">—</span>'; };
const badgeSortVal = row => { const b = badgeRow(row); return b ? b.leg * 1000 + b.n : -1; };
const legacyCell = row => { const l = legacyRow(row); return l ? `<span title="${Math.round(l.score).toLocaleString()} legacy points">#${l.rank}</span>` : '<span class="muted">—</span>'; };

// Playing-style twins: per-game production plus shot diet and efficiency, never achievements.
// Stats not recorded in a player's first seasons are left out of that comparison.
const SIM_NEAR = { PG: ['PG', 'SG'], SG: ['PG', 'SG', 'SF'], SF: ['SG', 'SF', 'PF'], PF: ['SF', 'PF', 'C'], C: ['PF', 'C'] };
const simTot = (p, k) => { const v = getNum(p[k]); return v === -Infinity ? null : v; };
const simStyle = p => {
  const fga = simTot(p, 'FGA'), fta = simTot(p, 'FTA'), pts = simTot(p, 'PTS'), tpa = simTot(p, '3PA');
  return { tpr: fga && tpa !== null ? tpa / fga : null, ftr: fga && fta !== null ? fta / fga : null,
    ts: pts && (fga || fta) ? pts / (2 * ((fga || 0) + 0.44 * (fta || 0))) * 100 : null };
};
const simPct = (p, k) => { const v = getNum(p[k]); return v === -Infinity ? null : v; };
const simPerGP = (p, k) => { const v = simTot(p, k), gp = simTot(p, 'GP'); return v === null || !gp ? null : v / gp; };
const SIM_KEYS = [
  { w: 1, from: 0, f: p => perGame(p, 'PTS') }, { w: 1, from: 1951, f: p => perGame(p, 'REB') },
  { w: 1, from: 0, f: p => perGame(p, 'AST') }, { w: 0.6, from: 1974, f: p => perGame(p, 'STL') },
  { w: 0.6, from: 1974, f: p => perGame(p, 'BLK') }, { w: 1.2, from: 1980, f: p => simStyle(p).tpr },
  { w: 1, from: 0, f: p => simStyle(p).ftr }, { w: 1, from: 0, f: p => simStyle(p).ts },
  // Finer style: share of boards on offense, ball security, triple/double-double habit, shooting touch, role
  { w: 0.6, from: 1974, f: p => { const o = simPct(p, 'Avg OREB'), r = perGame(p, 'REB'); return o === null || !r ? null : o / r; } },
  { w: 0.6, from: 1978, f: p => { const a = perGame(p, 'AST'), t = perGame(p, 'TO'); return a === null || !t ? null : a / t; } },
  { w: 0.6, from: 0, f: p => simPerGP(p, 'TD3') }, { w: 0.6, from: 0, f: p => simPerGP(p, 'DD2') },
  { w: 0.6, from: 1980, f: p => (simStyle(p).tpr || 0) >= 0.05 ? simPct(p, '3P%') : null },
  { w: 0.6, from: 0, f: p => simPct(p, 'FT%') }, { w: 0.4, from: 1952, f: p => perGame(p, 'MIN') },
];
function simVector(p) {
  const start = careerSpan(p.Season)?.[0] || 0;
  return SIM_KEYS.map(k => { if (start < k.from) return null; const v = k.f(p); return v === null || v === -Infinity || isNaN(v) ? null : v; });
}
function similarPlayers(p, count) {
  const pool = careerPlayers();
  if (!pool.includes(p) && !hasAvg(p)) return [];
  const stats = cached('simStats', () => SIM_KEYS.map((k, i) => {
    const vals = pool.map(x => simVector(x)[i]).filter(v => v !== null);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    return { mean, sd: Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length) || 1 };
  }));
  const z = x => cached('simZ|' + x.Player, () => simVector(x).map((v, i) => v === null ? null : (v - stats[i].mean) / stats[i].sd));
  const me = z(p), near = SIM_NEAR[p.Position] || [p.Position];
  return pool.filter(o => o !== p && near.includes(o.Position)).map(o => {
    const them = z(o); let sum = 0, wt = 0, n = 0;
    SIM_KEYS.forEach((k, i) => { if (me[i] !== null && them[i] !== null) { sum += k.w * (me[i] - them[i]) ** 2; wt += k.w; n++; } });
    // Too few shared stats (old eras) can't make a twin
    const msd = n >= 4 ? sum / wt : Infinity;
    return { p: o, match: Math.round(100 * Math.exp(-msd)) };
  }).filter(r => r.match > 0).sort((a, b) => b.match - a.match).slice(0, count || 5);
}

// Titles a player won with a given team: seasons where they are a listed champion
// star or Finals MVP and that team won; players with one team get all their titles
// Titles won with a team: NBA History gives exact counts; red team cells in the
// workbook mark every title team (also before 1979–80 and for non-star players)
function titleTeams(p) { return p._titleStints ? playerTeams(p).filter((t, i) => p._titleStints[i]) : null; }
// Finals years for a player: seasons he is named in NBA History, plus the rest when his teams
// (red title teams for wins) leave exactly as many Finals in his career as are still missing
function finalsYears(p) {
  p = ownRecord(p);
  return cached('finalsYears|' + p.Player, () => {
    const span = careerSpan(p.Season), out = { won: [], lost: [] }; if (!span) return out;
    const end = Math.min(span[1], DB.latestSeason || span[1]), teams = playerTeams(p), red = titleTeams(p) || teams;
    const isMe = (raw, yr) => raw && raw !== '-' && resolvePlayer(String(raw).replace(/\s*\(\d+\)\s*$/, '').trim(), yr) === p;
    const won = Math.max(getNum(p.Champions), 0), lost = Math.max(getNum(p['Finals App']) - won, 0);
    const nW = [], nL = [], cW = [], cL = [];
    DB.history.forEach(h => { const y = Number(h.Season); if (!(y >= span[0] && y <= end)) return; const f = finalsTeams(y);
      if ([h.Star1, h.Star2, h.Star3, champFmvp(h)].some(x => isMe(x, y))) nW.push(y); else if (red.includes(f.champ)) cW.push(y);
      if ([h.RU1, h.RU2, h.RU3].some(x => isMe(x, y))) nL.push(y); else if (teams.includes(f.ru)) cL.push(y); });
    out.won = cW.length && cW.length === won - nW.length ? [...nW, ...cW] : nW;
    out.lost = cL.length && cL.length === lost - nL.length ? [...nL, ...cL] : nL;
    return out;
  });
}
function titlesWithTeam(p, team) {
  const teams = playerTeams(p), total = Math.max(getNum(p.Champions), 0);
  if (teams.length === 1 && teams[0] === team) return total;
  const hist = titlesWithTeamHistory(p, team), red = titleTeams(p);
  if (red && red.includes(team)) return new Set(red).size === 1 ? Math.max(hist, total) : Math.max(hist, 1);
  return hist;
}
function titlesWithTeamHistory(p, team) {
  p = ownRecord(p);
  return cached('titlesWith|' + p.Player + '|' + team, () => DB.history.filter(h => {
    const champ = fullTeamName(extractChampTeam(h.Finals || ''));
    if (champ !== team) return false;
    return [h.Star1, h.Star2, h.Star3, champFmvp(h)].some(x => x && x !== '-' && resolvePlayer(String(x).replace(/\s*\(\d+\)\s*$/, '').trim(), h.Season) === p);
  }).length);
}
// Teams in the order recorded on the player's row (full names; repeats kept as separate stints)
function playerTeams(p) {
  const out = [];
  for (let i = 1; i <= 11; i++) { const v = p[i === 1 ? 'Team' : 'Team' + i]; if (v) out.push(fullTeamName(v)); }
  return out;
}
// Seasons he could have spent with each team (end years). Retired-number years are exact.
// Otherwise the row's team order is used with the seasons the workbook pins to a team (award logos,
// stat titles, Finals, an active player's current team, the first span of retired years):
// a pin on a later team ends the teams before it, a pin on an earlier team starts the ones after.
// When the pins disagree with the row's order, the order is not trusted and the whole career counts.
function teamWindows(p) {
  p = ownRecord(p);
  return cached('teamWindows|' + p.Player, () => {
    const teams = playerTeams(p), span = careerSpan(p.Season); if (!span || !teams.length) return [];
    const end = Math.min(span[1], DB.latestSeason || span[1]), pins = [], exact = {};
    const pin = (y, t) => { y = Number(y); if (y >= span[0] && y <= end && teams.includes(t)) pins.push([y, t]); };
    const me = (raw, yr) => raw && raw !== '-' && resolvePlayer(String(raw).replace(/\s*\(\d+\)\s*$/, '').trim(), yr) === p;
    (DB.retiredList || []).forEach(r => { if (!r.years || r.type !== 'Player' || resolveRetired(r) !== p) return;
      const t = teamByCode(r.code)?.Team; if (!teams.includes(t)) return;
      const rs = String(r.years).split(/\s*,\s*/).map(part => part.match(/(\d{4})\D+(\d{4})/)).filter(Boolean).map(m => [Number(m[1]) + 1, Number(m[2])]);
      if (!rs.length) return; exact[t] = rs; pin(rs[0][0], t); pin(rs[0][1], t); });
    (DB.history || []).forEach(h => ['MVP', 'FMVP', 'DPOY', 'ROTY'].forEach(k => { if (h[k + 'Team'] && me(h[k], h.Season)) pin(h.Season, h[k + 'Team']); }));
    (DB.statLeaders || []).forEach(r => ['Pts', 'Reb', 'Ast', 'Stl', 'Blk', 'Min'].forEach(k => { if (r[k + 'Team'] && me(r[k + 'Leader'], r.Season)) pin(r.Season, fullTeamName(r[k + 'Team'])); }));
    const fy = finalsYears(p); fy.won.forEach(y => pin(y, finalsTeams(y).champ)); fy.lost.forEach(y => pin(y, finalsTeams(y).ru));
    if (DB.currentPlayers.some(c => ownRecord(c) === p)) pin(end, teams[teams.length - 1]);
    const idx = t => teams.map((x, k) => x === t ? k : -1).filter(k => k >= 0);
    const ordered = !pins.some(([y1, t1]) => pins.some(([y2, t2]) => { const a = idx(t1), b2 = idx(t2); return a.length === 1 && b2.length === 1 && a[0] < b2[0] && y2 < y1; }));
    return teams.map((t, i) => {
      if (exact[t]) return { team: t, ranges: exact[t] };
      let lo = span[0], hi = end;
      if (ordered) pins.forEach(([y, pt]) => { const ks = idx(pt); if (Math.max(...ks) < i) lo = Math.max(lo, y); if (Math.min(...ks) > i) hi = Math.min(hi, y); });
      return { team: t, ranges: [lo <= hi ? [lo, hi] : [span[0], end]] };
    });
  });
}
// Could he have played for this team in these seasons (end years, inclusive)?
const playedHereIn = (p, team, from, to) => teamWindows(p).some(w => w.team === team && w.ranges.some(([lo, hi]) => lo <= to && hi >= from));
function retiredFor(p) {
  return retiredNums(p).map(r => { const [num, ...rest] = String(r).trim().split(/\s+/); return { num, team: fullTeamName(rest.join(' ')) }; }).filter(r => r.team);
}
function playerSlug(name) { return String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

// =====================================================================
// DRAFT
// =====================================================================
let draftYear = null;
function draftRows() {
  return cached('draftRows', () => everyPlayer().map(p => ({ p, d: draftInfo(p) })).filter(r => r.d)
    .sort((a, b) => b.d.year - a.d.year || (a.d.round ?? 9) - (b.d.round ?? 9) || (a.d.pick ?? 99) - (b.d.pick ?? 99)));
}
const pickLabel = d => d.kind === 'territorial' ? 'Territorial' : d.kind === 'undrafted' ? 'Undrafted' : `${d.league === 'ABA' ? 'ABA ' : ''}R${d.round ?? '?'}${d.pick ? ' | #' + d.pick : ''}`;
function draftCareer(p) {
  const n = k => { const v = getNum(p[k]); return v === -Infinity ? 0 : v; };
  return [[n('Champions'), 'title'], [n('MVP'), 'MVP'], [n('All Stars'), 'All-Star']].filter(([v]) => v > 0).map(([v, l]) => `${v} ${l}${v > 1 && l !== 'MVP' ? 's' : ''}`).join(' | ') || '—';
}
const DRAFT_PAGE = 10, draftState = { tab: 'class', page: 0 };
function setDraftYear(y) { draftYear = Number(y); renderDraft(); }
function setDraftTab(t) { draftState.tab = t; draftState.page = 0; renderDraft(); }
function setDraftPage(d) {
  draftState.page += d; renderDraft();
  const t = document.querySelector('#draftContent .dr-tabs'); if (t && t.getBoundingClientRect().top < 0) scrollTo({ top: scrollY + t.getBoundingClientRect().top - 140 });
}
// Every draft class ranked by the total Legacy of its players, with its MVPs, Hall of Famers and All-Stars
function draftClassRanks() {
  return cached('draftClassRanks', () => {
    const by = {};
    for (const r of draftRows()) (by[r.d.year] ||= []).push(r);
    const n = (p, k) => { const v = getNum(p[k]); return v === -Infinity ? 0 : v; };
    const list = Object.entries(by).map(([y, rs]) => {
      const ps = rs.map(r => r.p).sort((a, b) => legacy(b).total - legacy(a).total);
      return { year: Number(y), ps, score: ps.reduce((t, p) => t + legacy(p).total, 0),
        mvp: ps.reduce((t, p) => t + n(p, 'MVP'), 0), hof: ps.filter(p => { const h = hofStatus(p); return h.in || h.lock; }).length,
        as: ps.reduce((t, p) => t + n(p, 'All Stars'), 0), titles: ps.reduce((t, p) => t + n(p, 'Champions'), 0) };
    }).sort((a, b) => b.score - a.score);
    return withRanks(list, c => Math.round(c.score));
  });
}
const classHonors = c => [[c.hof, 'Hall of Famer', 'Hall of Famers'], [c.mvp, 'MVP', 'MVPs'], [c.as, 'All-Star', 'All-Stars'], [c.titles, 'Title', 'Titles']]
  .filter(([v]) => v > 0).map(([v, one, many]) => `${v} ${v === 1 ? one : many}`).join(' | ') || '—';
function renderDraft() {
  const rows = draftRows();
  const years = [...new Set(rows.map(r => r.d.year))].sort((a, b) => b - a);
  if (!years.length) { document.getElementById('draftContent').innerHTML = '<p class="muted">No draft information found.</p>'; return; }
  if (!years.includes(draftYear)) draftYear = years[0];
  const classRows = rows.filter(r => r.d.year === draftYear);
  const firsts = rows.filter(r => r.d.pick === 1 && r.d.round === 1 && r.d.league === 'NBA');
  const steals = rows.filter(r => r.d.kind === 'undrafted' || r.d.round > 1 || r.d.pick >= 10).sort((a, b) => legacy(b.p).total - legacy(a.p).total).slice(0, 100);
  const bestByClass = years.map(y => rows.filter(r => r.d.year === y).sort((a, b) => legacy(b.p).total - legacy(a.p).total)[0]);
  const ranks = draftClassRanks(), cur = ranks.find(c => c.year === draftYear);
  const tr = r => `<tr><td class="num">${r.d.year}</td><td>${pickLabel(r.d)}</td><td class="stick-1">${nameLink(r.p.Player)}</td><td>${posBadge(r.p.Position)}</td>
    <td class="num">${Math.round(legacy(r.p).total).toLocaleString()}</td><td>${draftCareer(r.p)}</td></tr>`;
  const table = list => `<div class="table-wrap"><table><thead><tr><th class="num">Year</th><th>Pick</th><th class="stick-1">Player</th><th>Pos</th><th class="num">Legacy</th><th>Career honors</th></tr></thead><tbody>${list.map(tr).join('')}</tbody></table></div>`;
  const surname = n => n.split(' ').filter(w => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w)).slice(-1)[0];
  const row = (rank, main, val, sub, extra = '') => `<div class="rb-row${extra}"><span class="rb-rank">${rank}</span><span class="rb-main">${main}</span><span class="rb-val">${val}</span><span class="rb-sub">${sub}</span></div>`;
  const lg = p => Math.round(legacy(p).total).toLocaleString();
  // Each tab: [label, list, how one item is drawn, years in the rank column?]
  const TABS = {
    class: ['Draft Class'],
    ranks: ['Class Rankings', ranks, c => `<div class="rb-row dc-row" role="button" tabindex="0" onclick="draftState.tab='class';setDraftYear(${c.year})" onkeydown="if(event.key==='Enter')this.click()"><span class="rb-rank">${c.rank}</span><span class="rb-main">${c.year}<span class="dc-names">${c.ps.slice(0, 3).map(p => surname(p.Player)).join(', ')}</span></span><span class="rb-val">${Math.round(c.score).toLocaleString()}</span><span class="rb-sub">${classHonors(c)}</span></div>`],
    firsts: ['#1 Picks', firsts, r => row(r.d.year, nameLink(r.p.Player), lg(r.p), draftCareer(r.p)), true],
    steals: ['Steals', withRanks(steals, r => legacy(r.p).total), r => row(r.rank, nameLink(r.p.Player), lg(r.p), `${draftLabel(r.d)} | ${draftCareer(r.p)}`)],
    best: ['Best of Each Class', bestByClass, r => row(r.d.year, nameLink(r.p.Player), lg(r.p), `${pickLabel(r.d)} | ${draftCareer(r.p)}`), true],
    all: ['All Picks', rows],
  };
  if (!TABS[draftState.tab]) draftState.tab = 'class';
  const [label, list, draw, yrs] = TABS[draftState.tab];
  const pages = list ? Math.max(1, Math.ceil(list.length / DRAFT_PAGE)) : 1;
  draftState.page = Math.min(Math.max(0, draftState.page), pages - 1);
  const slice = list ? list.slice(draftState.page * DRAFT_PAGE, (draftState.page + 1) * DRAFT_PAGE) : [];
  const pager = pages > 1 ? `<div class="dr-pager"><button class="icon-btn" onclick="setDraftPage(-1)" ${draftState.page ? '' : 'disabled'} aria-label="Previous page">←<span class="nav-word"> Prev</span></button>
    <span>${draftState.page + 1} / ${pages}</span>
    <button class="icon-btn" onclick="setDraftPage(1)" ${draftState.page < pages - 1 ? '' : 'disabled'} aria-label="Next page"><span class="nav-word">Next </span>→</button></div>` : '';
  const body = draftState.tab === 'class' ? `<div class="chart-card"><div class="card-head card-head-wrap"><div class="chart-title">${icon('calendar')} Draft Class</div>
      <div class="season-nav"><button class="icon-btn" onclick="setDraftYear(${years[Math.min(years.indexOf(draftYear) + 1, years.length - 1)]})" ${years.indexOf(draftYear) === years.length - 1 ? 'disabled' : ''} aria-label="Older draft">←<span class="nav-word"> Older</span></button>
        <select onchange="setDraftYear(this.value)" aria-label="Draft year">${years.map(y => `<option value="${y}"${y === draftYear ? ' selected' : ''}>${y} draft</option>`).join('')}</select>
        <button class="icon-btn" onclick="setDraftYear(${years[Math.max(years.indexOf(draftYear) - 1, 0)]})" ${years.indexOf(draftYear) === 0 ? 'disabled' : ''} aria-label="Newer draft"><span class="nav-word">Newer </span>→</button></div></div>
      ${cur ? `<div class="dc-line"><b>#${cur.rank}</b> of ${ranks.length} classes<span>${classHonors(cur)}</span></div>` : ''}
      <div class="draft-class">${classRows.map(r => `<div class="draft-pick" role="button" tabindex="0" onclick="openPlayerModal('${jsArg(r.p.Player)}')" onkeydown="if(event.key==='Enter')this.click()">
        <div class="dp-slot">${r.d.pick ? '#' + r.d.pick : r.d.kind === 'territorial' ? 'T' : r.d.kind === 'undrafted' ? 'UD' : 'R' + r.d.round}</div>
        <div><div class="dp-name">${r.p.Player} ${posBadge(r.p.Position)}</div><div class="dp-sub">${pickLabel(r.d)} | ${draftCareer(r.p)}</div></div>
        <div class="dp-legacy"><b>${Math.round(legacy(r.p).total).toLocaleString()}</b><span>legacy</span></div></div>`).join('')}</div></div>`
    : draftState.tab === 'all' ? `<div class="chart-card"><div class="chart-title">${icon('list')} All Picks</div>${table(slice)}${pager}</div>`
    : `<div class="chart-card rb-card dr-list${yrs ? ' rb-years' : ''}"><div class="chart-title">${label}</div><div class="dr-cols">${slice.map(draw).join('')}</div>${pager}</div>`;
  document.getElementById('draftContent').innerHTML = `
    <div class="stats-cards">
      <div class="stat-card"><div class="label">Draft classes</div><div class="value">${years.length}</div><div class="sub">${years[years.length - 1]} to ${years[0]}</div></div>
      <div class="stat-card"><div class="label">Number 1 picks</div><div class="value">${firsts.length}</div><div class="sub">in your database</div></div>
      <div class="stat-card"><div class="label">Biggest steal</div><div class="value value-name">${steals[0] ? nameLink(steals[0].p.Player) : '—'}</div><div class="sub">${steals[0] ? draftLabel(steals[0].d) : ''}</div></div>
      <div class="stat-card"><div class="label">Best class</div><div class="value">${ranks[0].year}</div><div class="sub">${classHonors(ranks[0]).split(' | ').slice(0, 2).join(' | ')}</div></div>
    </div>
    <div class="seg stat-tabs dr-tabs">${Object.entries(TABS).map(([k, [l]]) => `<button class="${draftState.tab === k ? 'active' : ''}" onclick="setDraftTab('${k}')">${l}</button>`).join('')}</div>
    ${body}`;
}

// =====================================================================
// LEGACY RANKING
// =====================================================================
function renderLegacy() {
  syncRatioBar();
  const q = normName(document.getElementById('legacySearch').value);
  const f = document.getElementById('legacyFilter').value, pos = document.getElementById('legacyPos').value;
  const rows = legacyRanking().filter(r => (!q || normName(r.p.Player).includes(q)) && (!pos || r.p.Position === pos) && (!f || (f === 'active') === isActive(r.p)) && playerMatchesFilters(r.p, 'legacy'));
  document.getElementById('legacySub').textContent = `All-time ranking from honors and career production | ${everyPlayer().length} players`;
  const fmt = v => Math.round(v).toLocaleString();
  document.getElementById('legacyContent').innerHTML = `
    <div class="legacy-edit"><button class="card-link" onclick="showSection('settings')">Change the formula in Settings</button></div>
    <div class="table-wrap"><table><thead><tr><th class="stick-1 rank-col">#</th><th class="stick-2">Player</th><th>Pos</th><th class="num">Score</th>
      ${LEGACY_PARTS.map(([, l]) => `<th class="num">${l}</th>`).join('')}<th class="num">Your Top 20</th></tr></thead><tbody>
      ${rows.map(r => { const L = legacy(r.p), t20 = DB.top20.find(x => x.Player === r.p.Player);
        return `<tr><td class="rank-cell stick-1 rank-col ${rankCls(r.rank)}">${r.rank}</td><td class="stick-2">${nameLink(r.p.Player)}${isActive(r.p) ? ' <span class="muted">active</span>' : ''}</td><td>${posBadge(r.p.Position)}</td>
          <td class="num"><b>${fmt(L.total)}</b></td>${LEGACY_PARTS.map(([k]) => `<td class="num">${L.parts[k] ? fmt(L.parts[k]) : '<span class="muted">0</span>'}</td>`).join('')}
          <td class="num">${t20 ? '#' + t20.Rank + (t20.Rank === r.rank ? '' : ` <span class="muted">(${t20.Rank > r.rank ? '▲' : '▼'}${Math.abs(t20.Rank - r.rank)})</span>`) : '<span class="muted">—</span>'}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}

// =====================================================================
// FRANCHISE LEGENDS (team page)
// Ranked only by what a player did with this team: titles here by role, Finals lost here,
// awards and stat titles won here (the main-team points), titles here as a role player,
// a number retired here and a one-team career. Career totals elsewhere don't count;
// legacy score only breaks ties.
// =====================================================================
function honorsHere(p, team) {
  const out = { MVP: 0, FMVP: 0, DPOY: 0, ROTY: 0, stat: 0 };
  DB.history.forEach(h => { const yr = Number(h.Season); ['MVP', 'FMVP', 'DPOY', 'ROTY'].forEach(k => {
    if (h[k] && h[k] !== '-' && h[k + 'Team'] && fullTeamName(h[k + 'Team']) === team && coNames(h[k]).some(nm => resolvePlayer(nm, yr) === p)) out[k]++; }); });
  ['Pts', 'Reb', 'Ast', 'Stl', 'Blk'].forEach(k => DB.statLeaders.forEach(r => { if (r[k + 'Leader'] && teamByCode(r[k + 'Team'])?.Team === team && resolvePlayer(r[k + 'Leader'], r.Season) === p) out.stat++; }));
  return out;
}
// Face of the Franchise chosen in Settings: { team: player }
const FACE_KEY = 'nba2k17-face';
const faceOverrides = () => readJSON(FACE_KEY) || {};
// The ranked list, with a face chosen in Settings moved to the top (marked chosen)
function franchiseLegends(team) {
  const list = franchiseLegendsAuto(team), pick = faceOverrides()[team], i = pick ? list.findIndex(l => l.p.Player === pick) : -1;
  return i > 0 ? [{ ...list[i], chosen: true }, ...list.slice(0, i), ...list.slice(i + 1)] : i === 0 ? [{ ...list[0], chosen: true }, ...list.slice(1)] : list;
}
function franchiseLegendsAuto(team) {
  return cached('legends|' + team, () => everyPlayer().filter(p => playerTeams(p).includes(team)).map(p => {
    const titles = titlesWithTeam(p, team), ret = retiredFor(p).filter(r => r.team === team), oneTeam = new Set(playerTeams(p)).size === 1;
    const starTitles = (legacyContext().roles[p.Player] || []).filter(r => finalsTeams(r.yr).champ === team).length;
    const here = mainTeamScore(p, team) + Math.max(0, titles - starTitles) + (ret.length ? 6 : 0) + (oneTeam ? 2 : 0);
    return { p, titles, ret, oneTeam, here, honors: honorsHere(p, team), score: here * 10000 + legacy(p).total };
  }).sort((a, b) => b.score - a.score));
}
// "2 titles · 3 MVP · 1 Finals MVP" won with this team
function honorsHereText(l) {
  const h = l.honors, parts = [[l.titles, l.titles === 1 ? 'title' : 'titles'], [h.MVP, 'MVP'], [h.FMVP, 'Finals MVP'], [h.DPOY, 'DPOY'], [h.ROTY, 'ROTY'], [h.stat, h.stat === 1 ? 'stat title' : 'stat titles']]
    .filter(([v]) => v > 0).map(([v, t]) => `${v} ${t}`);
  return parts.length ? parts.join(' | ') : 'No titles or awards here';
}
function legendsHtml(team) {
  const list = franchiseLegends(team);
  if (!list.length) return '';
  const row = (l, i) => `<div class="rb-row"><span class="rb-rank">${i + 1}</span><span class="rb-main">${nameLink(l.p.Player)}
      <span class="journey-tags">${l.ret.map(r => `<em class="tag-ret">#${r.num} retired</em>`).join('')}${l.titles ? `<em class="tag-gold">${icon('trophy')} ${l.titles} here</em>` : ''}${l.oneTeam ? '<em class="tag-plain">One-team career</em>' : ''}${isActive(l.p) ? '<em class="tag-plain">Active</em>' : ''}</span></span>
      <span class="rb-val" title="Points with this team">${Math.round(l.here * 10) / 10}</span><span class="rb-sub">Here: ${honorsHereText(l)}</span></div>`;
  return `<div class="modal-section"><div class="modal-section-title">${icon('star')} Franchise Legends</div>
    <div class="leader-list">${list.slice(0, 8).map(row).join('')}</div>
    <p class="muted" style="font-size:12px;margin:6px 0 0">Ranked by what each player did here: titles (4 as the franchise player, 2 co-star, 1 second star or role player), Finals lost 1, MVP 3, Finals MVP 2, DPOY 1, ROTY 1, stat title 0.5, number retired here 6, one-team career 2.</p>
    ${list.length > 8 ? `<details class="more-legends"><summary>All ${list.length} players who played here</summary>${list.slice(8).map((l, i) => row(l, i + 8)).join('')}</details>` : ''}</div>`;
}

// =====================================================================
// HALL OF FAME
// Retired players are in with a Legacy score of 700 or more, or automatically with an MVP,
// a Finals MVP or 10+ All-Star selections. Class = the season after their last one.
// Active players: already qualified = 100%; otherwise a chance from their projected Legacy:
// current score + (score per season so far × seasons left to 16) × 0.6 for the decline,
// chance = (projected ÷ 700)³, at most 95%.
// =====================================================================
const HOF_BAR = 700, HOF_CAREER = 16;
function hofSeasons(p) { const sp = careerSpan(p.Season); return Number(p.Exp) || (sp ? Math.max(1, Math.min(sp[1], DB.latestSeason || sp[1]) - sp[0] + 1) : 1); }
function hofStatus(p) {
  p = ownRecord(p);
  return cached('hof|' + p.Player, () => {
    const n = k => { const v = getNum(p[k]); return v === -Infinity ? 0 : v; }, score = legacy(p).total;
    const why = score >= HOF_BAR ? 'Legacy' : n('MVP') ? 'MVP' : n('FMVP') ? 'Finals MVP' : n('All Stars') >= 10 ? '10+ All-Stars' : null;
    if (!isActive(p)) { const sp = careerSpan(p.Season); return why ? { in: true, why, cls: sp && sp[1] !== Infinity ? sp[1] + 1 : null, score } : { in: false, score }; }
    if (why) return { active: true, lock: true, chance: 100, why, score };
    const s = hofSeasons(p), proj = score + score / s * Math.max(0, HOF_CAREER - s) * 0.6;
    return { active: true, chance: Math.min(95, Math.round(100 * Math.pow(Math.min(1, proj / HOF_BAR), 3))), proj, score };
  });
}
const hofState = { tab: 'in', q: '', cls: null };
function setHofTab(t) { hofState.tab = t; renderHof(); }
function setHofClass(y) { hofState.cls = Number(y); renderHof(); }
// One plaque: the player's main-team colour, faded logo, honors, and either the class or the chance
function hofPlaque(p, showClass) {
  const h = hofStatus(p), team = mainTeam(p).team, c = team && TEAM_COLORS[team], n = k => { const v = getNum(p[k]); return v === -Infinity ? 0 : v; };
  const sp = careerSpan(p.Season), yrs = sp ? `${sp[0] - 1}–${isActive(p) || sp[1] === Infinity ? 'now' : sp[1]}` : '';
  const honors = [[n('Champions'), n('Champions') === 1 ? 'Title' : 'Titles'], [n('MVP'), 'MVP'], [n('FMVP'), 'FMVP'], [n('All Stars'), 'All-Star']].filter(([v]) => v > 0).slice(0, 3);
  return `<button type="button" class="hof-plaque" style="${c ? `--tc:${c}` : ''}" onclick="openPlayer(resolvePlayer('${jsArg(p.Player)}'))">
    ${team ? `<span class="hp-logo${TEAM_LOGO_WHITE.has(team) ? ' tm-logo-white' : ''}" aria-hidden="true">${teamLogo(team, '', true)}</span>` : ''}
    <span class="hp-kicker">${p.Position || ''}${yrs ? ` | ${yrs}` : ''}</span>
    <span class="hp-name">${p.Player}</span>
    <span class="hp-honors">${honors.length ? honors.map(([v, l]) => `<span><b>${v}</b> ${l}</span>`).join('') : '<span>&nbsp;</span>'}</span>
    ${h.active ? `<span class="hp-chance"><span class="hp-bar"><i style="width:${h.chance}%"></i></span><b>${h.chance}%</b></span>`
      : `<span class="hp-foot">${showClass && h.cls ? `Class of ${h.cls} | ` : ''}#${legacyRankOf(p) || '—'} Legacy${h.why && h.why !== 'Legacy' ? ` | in by ${h.why}` : ''}</span>`}</button>`;
}
function renderHof() {
  const el = document.getElementById('hofContent'); if (!el) return;
  const all = legacyRanking(), q = normName(hofState.q || '');
  const match = r => !q || normName(r.p.Player).includes(q);
  const inn = all.filter(r => hofStatus(r.p).in), act = all.filter(r => isActive(r.p));
  const classes = {}; inn.forEach(r => { const c = hofStatus(r.p).cls || 0; (classes[c] = classes[c] || []).push(r); });
  const yrs = Object.keys(classes).map(Number).sort((a, b) => b - a);
  if (!yrs.includes(hofState.cls)) hofState.cls = yrs[0];
  const i = yrs.indexOf(hofState.cls), y = hofState.cls;
  const grid = list => list.length ? `<div class="hof-grid">${list}</div>` : '<p class="muted hof-empty">No player matches.</p>';
  // Inducted: one class at a time, with older / newer and a picker; a search looks through every class
  const nav = `<div class="season-nav hof-nav">
      <button class="icon-btn" onclick="setHofClass(${yrs[i + 1]})" ${i >= yrs.length - 1 ? 'disabled' : ''}>← Older</button>
      <select aria-label="Class" onchange="setHofClass(this.value)">${yrs.map(c => `<option value="${c}"${c === y ? ' selected' : ''}>${c ? `Class of ${c}` : 'Class unknown'}</option>`).join('')}</select>
      <button class="icon-btn" onclick="setHofClass(${yrs[i - 1]})" ${i <= 0 ? 'disabled' : ''}>Newer →</button></div>`;
  const body = hofState.tab === 'in'
    ? (q ? grid(inn.filter(match).map(r => hofPlaque(r.p, true)).join('')) : `<h3 class="hof-cls-h">${y ? `Class of ${y}` : 'Class unknown'}</h3>${grid(classes[y].map(r => hofPlaque(r.p)).join(''))}`)
    : grid(act.filter(match).sort((a, b) => hofStatus(b.p).chance - hofStatus(a.p).chance || b.score - a.score).map(r => hofPlaque(r.p)).join(''));
  const pos = document.activeElement && document.activeElement.id === 'hofSearch';
  el.innerHTML = `<div class="hof-hero"><div class="hh-main"><span class="hh-k">${icon('medal')} Hall of Fame</span><b>${inn.length}</b><span class="hh-s">players inducted</span></div>
      <div class="seg hof-tabs">${[['in', 'Inducted'], ['act', 'Active Players']].map(([k, l]) => `<button class="${hofState.tab === k ? 'active' : ''}" onclick="setHofTab('${k}')">${l}</button>`).join('')}</div></div>
    <div class="hof-tools">${hofState.tab === 'in' && !q ? nav : '<span></span>'}
      <div class="search-wrap"><span class="icon"><svg class="ic"><use href="#i-search"/></svg></span><input type="text" id="hofSearch" placeholder="Search players..." value="${(hofState.q || '').replace(/"/g, '&quot;')}" oninput="hofState.q=this.value;renderHof()"></div></div>
    ${body}
    <p class="muted hof-how">${hofState.tab === 'in' ? `Inducted: a Legacy score of ${HOF_BAR}+, or an MVP, a Finals MVP or 10+ All-Star selections. Class = the season after the last one.`
      : `Chance: points per season so far, carried to a ${HOF_CAREER}-season career at 60%, compared with the ${HOF_BAR} bar. 100% = already qualifies.`}</p>`;
  if (pos) { const s = document.getElementById('hofSearch'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
}

// Playing style: plain scouting terms (never a badge name). Each signal is a percentile among
// retired players of the same group: guards (PG, SG), wings (SF), bigs (PF, C). Usage and
// assist ratio fall back to per-36 points and assists where turnovers or attempts are missing.
// Style group (Guard / Wing / Big). A group chosen in Settings → Play Styles wins; otherwise
// PG guard, SG guard or wing by the size index (40+ = wing), SF wing, PF and C big.
// (A small PF is usually a stretch big, not a wing, so a PF moves to the wings only by choice.)
const STYLE_GROUP = { PG: 'G', SG: 'G', SF: 'W', PF: 'B', C: 'B' };
const STYLE_GROUP_KEY = 'nba2k17-style-group', STYLE_GROUP_NAME = { G: 'Guard', W: 'Wing', B: 'Big' };
const styleGroupOverrides = () => readJSON(STYLE_GROUP_KEY) || {};
// Size index 0-100: average percentile among all retired players of rebounds per 36, blocks per 36 and offensive rebound share
const SIZE_SIG = {
  reb: p => advStats(p).reb36, oreb: p => advStats(p).orebp,
  blk: p => { const b = perGame(p, 'BLK'), m = perGame(p, 'MIN'), sp = careerSpan(p.Season); return b === null || !m || (sp && sp[0] < 1974) ? null : b * 36 / m; },
};
function sizeIndex(p) {
  p = ownRecord(p);
  return cached('size|' + p.Player, () => {
    const ok = v => v !== null && v !== undefined && !isNaN(v);
    const a = Object.keys(SIZE_SIG).map(k => { const v = SIZE_SIG[k](p); if (!ok(v)) return null;
      const vals = cached('sizeVals|' + k, () => careerPlayers().map(SIZE_SIG[k]).filter(ok));
      return vals.length ? vals.filter(x => x < v).length / vals.length * 100 : null; }).filter(v => v !== null);
    return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  });
}
function autoStyleGroup(p) {
  const g = STYLE_GROUP[p.Position], s = sizeIndex(p);
  if (s === null) return g || null;
  if (p.Position === 'SG') return s >= 40 ? 'W' : 'G';
  return g || null;
}
function styleGroup(p) { const o = styleGroupOverrides()[p.Player]; return STYLE_GROUP_NAME[o] ? o : autoStyleGroup(p); }
const STYLE_SIG = {
  usg: p => advStats(p).usg, pts: p => advStats(p).pts36, ppg: p => perGame(p, 'PTS'), astr: p => advStats(p).astr, ast: p => advStats(p).ast36,
  three: p => advStats(p).par3, ftr: p => advStats(p).ftr, reb: p => advStats(p).reb36, oreb: p => advStats(p).orebp,
  blk: p => { const b = perGame(p, 'BLK'), m = perGame(p, 'MIN'), sp = careerSpan(p.Season); return b === null || !m || (sp && sp[0] < 1974) ? null : b * 36 / m; },
  stl: p => { const v = perGame(p, 'STL'), m = perGame(p, 'MIN'), sp = careerSpan(p.Season); return v === null || !m || (sp && sp[0] < 1974) ? null : v * 36 / m; },
  // 3P% counts only with 250+ threes made (the NBA's own minimum for career leaders)
  tpp: p => { const v = getNum(p['3P%']), m = getNum(p['3PM']); return v === -Infinity || !(m >= 250) ? null : v; },
  td: p => { const t = getNum(p.TD3), g = getNum(p.GP); return t === -Infinity || !(g > 0) ? null : t / g; },
  dd: p => { const t = getNum(p.DD2), g = getNum(p.GP); return t === -Infinity || !(g > 0) ? null : t / g; },
  // Skills only: true shooting (2,000+ shots), FT% (500+ made), rebounds per 36 split into offense and defense (from 1973-74)
  ts: p => getNum(p.FGA) >= 2000 ? advStats(p).ts : null,
  ftp: p => { const v = getNum(p['FT%']), m = getNum(p.FTM); return v === -Infinity || !(m >= 500) ? null : v; },
  oreb36: p => { const o = getNum(p['Avg OREB']), m = perGame(p, 'MIN'), sp = careerSpan(p.Season); return o === -Infinity || !m || (sp && sp[0] < 1974) ? null : o * 36 / m; },
  dreb36: p => { const o = getNum(p['Avg OREB']), r = perGame(p, 'REB'), m = perGame(p, 'MIN'), sp = careerSpan(p.Season); return o === -Infinity || r === null || !m || (sp && sp[0] < 1974) ? null : (r - o) * 36 / m; },
};
// Era: the middle season of a career (an active career runs to the latest season)
const careerMid = p => { const sp = careerSpan(p.Season); if (!sp || !sp[0]) return null; const e = sp[1] === Infinity || isActive(p) ? (DB.latestSeason || sp[0]) : sp[1]; return (sp[0] + e) / 2; };
// A stat against its era: his number ÷ the average of his group (guards, wings or bigs) among players whose career
// middle is within 10 years of his (the 15 nearest when fewer had it), so a 1985 three-point shooter and a 2020 one
// are judged by their own times (g '*' compares every position)
function eraRatio(k, p, g) {
  const sig = STYLE_SIG[k] || TITLE_SIG[k], v = sig(p), mid = careerMid(p); if (v === null || v === undefined || isNaN(v) || mid === null) return null;
  const all = cached('eraVals|' + k + g, () => everyPlayer().filter(x => hasAvg(x) && (g === '*' || styleGroup(x) === g)).map(x => ({ m: careerMid(x), v: sig(x) })).filter(x => x.m !== null && x.v !== null && x.v !== undefined && !isNaN(x.v)));
  const mean = cached('eraMean|' + k + g + '|' + Math.round(mid), () => { const c = Math.round(mid), d = all.map(x => ({ v: x.v, d: Math.abs(x.m - c) })).sort((x, y) => x.d - y.d); let l = d.filter(x => x.d <= 10); if (l.length < 15) l = d.slice(0, 15); return l.length ? l.reduce((t, x) => t + x.v, 0) / l.length : null; });
  return mean > 1e-9 ? v / mean : null;
}
function styleSignals(p) {
  p = ownRecord(p);
  return cached('style|' + p.Player, () => {
    const g = hasAvg(p) ? styleGroup(p) : null; if (!g) return null;
    const pool = cached('stylePool|' + g, () => careerPlayers().filter(x => styleGroup(x) === g));
    // Percentile of his era-adjusted number among retired players of his group, from every era
    const pct = k => { const v = eraRatio(k, p, g); if (v === null) return null;
      const vals = cached('styleVals|' + g + k, () => pool.map(x => eraRatio(k, x, g)).filter(x => x !== null));
      return vals.length < 10 ? null : (vals.filter(x => x < v).length + vals.filter(x => x === v).length / 2) / vals.length * 100; };
    const o = {}; Object.keys(STYLE_SIG).forEach(k => o[k] = pct(k));
    // A triple-double is the same 10/10/10 at every position, so it is judged against every retired player of his era
    o.tdAll = (() => { const v = eraRatio('td', p, '*'); if (v === null) return null;
      const vals = cached('styleVals|*td', () => careerPlayers().map(x => eraRatio('td', x, '*')).filter(x => x !== null));
      return vals.length < 10 ? null : (vals.filter(x => x < v).length + vals.filter(x => x === v).length / 2) / vals.length * 100; })();
    const both = (a, b) => a !== null && b !== null ? (a + b) / 2 : a ?? b;
    // Types and the Scoring skill both count points only, so a Scoring Machine always has scoring stars
    o.ptsk = both(o.pts, o.ppg); o.scr = o.ptsk; o.pass = both(o.astr, o.ast); o.def = o.stl !== null && o.blk !== null ? (o.stl + o.blk) / 2 : null;
    o.shoot = o.three !== null ? both(o.three, o.tpp) : null;
    o.glass = o.reb !== null ? (o.oreb !== null ? (o.reb * 2 + o.oreb) / 3 : o.reb) : null;
    o.drebk = o.dreb36 ?? o.reb; o.vers = o.td;
    o.shootk = o.three !== null && o.tpp !== null ? both(o.three, o.tpp) : null;
    return { g, o };
  });
}
// Triple-Double Threat: open to every group, for players who fill all three columns
const TDT = ['Triple-Double Threat', o => [o.tdAll, o.pass, o.glass], (o, p) => o.tdAll >= 85 && STYLE_SIG.td(p) >= 0.05];
// All-Around Star: picked in styleRanking (never by its own signals) from five areas, each his best skill in it:
// Scoring (points, efficiency, threes, free throws, slashing) | Playmaking | Rebounding | Defense (steals, blocks) | Versatility
const AROUND_AREAS = [['ptsk', 'ts', 'shootk', 'ftp', 'ftr'], ['pass'], ['drebk', 'oreb36'], ['stl', 'blk'], ['vers']];
const AAS = ['All-Around Star', () => [null]];
// Each type: its signals (averaged) and the conditions it needs. A type can belong to more than one group;
// a player is only ever measured against his own group.
const STYLES = {
  G: [['Scoring Machine', o => [o.scr], o => o.scr >= 60 && o.pass < 50], ['Pure Point', o => [o.pass], o => o.scr < 50],
      ['Playmaker', o => [o.scr, o.pass], o => o.scr >= 50 && o.pass >= 50], ['Sharpshooter', o => [o.three]],
      ['Slasher', o => [o.ftr], o => o.three === null || o.three < 50], ['Perimeter Stopper', o => [o.stl], o => o.scr < 55], TDT, AAS],
  W: [['Scoring Machine', o => [o.scr], o => o.scr >= 60 && (o.def === null || o.def < 60)], ['Sharpshooter', o => [o.three]], ['Slasher', o => [o.ftr], o => o.three === null || o.three < 50],
      ['Playmaker', o => [o.pass]], ['Two-Way Star', o => [o.def, o.scr], o => o.def >= 60 && o.scr >= 55],
      ['3-and-D', o => [o.three, o.def], o => o.scr < 55], TDT, AAS],
  B: [['Post Scorer', o => [o.scr], o => (o.three === null || o.three < 50) && o.scr >= 55], ['Stretch Big', o => [o.three]],
      ['Glass Cleaner', o => [o.glass]], ['Rim Protector', o => [o.blk], o => o.scr < 55], ['Point Center', o => [o.pass]],
      ['Two-Way Big', o => [o.scr, o.blk], o => o.scr >= 60 && o.blk >= 60], TDT, AAS],
};
const STYLE_DESC = {
  'Scoring Machine': 'Carries the scoring load', 'Pure Point': 'Sets up others first', 'Playmaker': 'Creates for himself and others',
  'Sharpshooter': 'Shot diet built on threes', 'Slasher': 'Attacks the rim and draws fouls', 'Perimeter Stopper': 'Steals and defense over scoring',
  'Two-Way Star': 'Defends and scores', '3-and-D': 'Spaces the floor and defends',
  'Post Scorer': 'Scores inside', 'Stretch Big': 'Spaces the floor with threes', 'Glass Cleaner': 'Owns the glass',
  'Rim Protector': 'Blocks shots and guards the rim', 'Point Center': 'Passes like a guard', 'Two-Way Big': 'Scores inside and protects the rim',
  'Triple-Double Threat': 'Fills all three columns', 'All-Around Star': 'Outstanding in three different areas',
};
// One name, 2K style: his next best type as a word in front of his main type ("Slashing Playmaker")
const STYLE_ADJ = { 'Scoring Machine': 'Scoring', 'Pure Point': 'Pass-First', 'Playmaker': 'Playmaking', 'Sharpshooter': 'Sharpshooting', 'Slasher': 'Slashing',
  'Perimeter Stopper': 'Defensive', 'Two-Way Star': 'Two-Way', '3-and-D': '3-and-D', 'Post Scorer': 'Post', 'Stretch Big': 'Stretch', 'Glass Cleaner': 'Glass-Cleaning',
  'Rim Protector': 'Rim-Protecting', 'Point Center': 'Passing', 'Two-Way Big': 'Two-Way', 'Triple-Double Threat': 'Triple-Double', 'All-Around Star': 'All-Around' };
const STYLE_NOUN = { '3-and-D': '3-and-D Wing' };
// Second types that would contradict or repeat the main type ("Scoring Pure Point", "Two-Way 3-and-D Wing") are skipped
const STYLE_CLASH = [['Scoring Machine', 'Pure Point'], ['Scoring Machine', 'Perimeter Stopper'], ['Pure Point', 'Perimeter Stopper'],
  ['Playmaker', 'Pure Point'], ['Playmaker', 'Scoring Machine'], ['Two-Way Star', '3-and-D'], ['Two-Way Big', 'Rim Protector'], ['Two-Way Big', 'Post Scorer'], ['Triple-Double Threat', 'All-Around Star']];
const styleClash = (a, b) => STYLE_CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
function playerTypeName(p) {
  // The name always takes his next best type, so nearly everyone gets a two-part name
  const r = styleRanking(p), main = r[0] && r[0].name; if (!main) return '';
  const second = (r.slice(1).find(x => !styleClash(main, x.name)) || {}).name;
  return (second ? STYLE_ADJ[second] + ' ' : '') + (STYLE_NOUN[main] || main);
}
// Top skills, 2K style: his three best signals within his group, with stars (90th percentile 3, 75th 2, 60th 1)
const SKILLS = [['Scoring', 'ptsk'], ['Efficiency', 'ts'], ['Playmaking', 'pass'], ['Three-Point', 'shootk'], ['Free Throws', 'ftp'], ['Slashing', 'ftr'],
  ['Rebounding', 'drebk'], ['Offensive Rebounding', 'oreb36'], ['Steals', 'stl'], ['Shot Blocking', 'blk'], ['Versatility', 'vers']];
function playerSkills(p) {
  const s = styleSignals(p); if (!s) return [];
  const all = SKILLS.map(([label, k]) => ({ k, label: k === 'ftr' && s.g === 'B' ? 'Drawing Fouls' : label, v: s.o[k] })).filter(x => x.v !== null && x.v !== undefined && x.v >= 60)
    .sort((a, b) => b.v - a.v);
  return all.slice(0, 3).map(x => ({ label: x.label, stars: x.v >= 90 ? 3 : x.v >= 75 ? 2 : 1 }));
}
// Every type that fits him, best first
// Shooting types need a real three-point diet: 1+ attempt per game
const SHOOT_TYPES = ['Sharpshooter', 'Stretch Big', '3-and-D'];
// Types whose name promises a real number also need it in his career averages
const pct3 = p => { const v = getNum(p['3P%']); return v === -Infinity ? null : v > 1 ? v / 100 : v; };
const TYPE_FLOOR = { 'Scoring Machine': p => perGame(p, 'PTS') >= 20, 'Glass Cleaner': p => perGame(p, 'REB') >= 9,
  'Pure Point': p => perGame(p, 'AST') >= 7, 'Sharpshooter': p => pct3(p) >= 0.35, 'Stretch Big': p => pct3(p) >= 0.33 };
const threesPerGame = p => { const a = getNum(p['3PA']), g = getNum(p.GP); return a > 0 && g > 0 ? a / g : 0; };
function styleRanking(p) {
  p = ownRecord(p); const s = styleSignals(p); if (!s) return [];
  const r = STYLES[s.g].map(([name, sig, need]) => { const v = sig(s.o); if (v.some(x => x === null || x === undefined)) return null;
    if (need && !need(s.o, p)) return null; if (SHOOT_TYPES.includes(name) && threesPerGame(p) < 1) return null; if (TYPE_FLOOR[name] && !TYPE_FLOOR[name](p)) return null; return { name, score: v.reduce((a, b) => a + b, 0) / v.length }; })
    .filter(Boolean).sort((a, b) => b.score - a.score);
  // Triple-Double Threat is the top level: it leads his list, and All-Around Star is left out
  const tdt = r.find(x => x.name === 'Triple-Double Threat');
  if (tdt) return [tdt, ...r.filter(x => x !== tdt)];
  // Top 15% of his group in three of five areas makes him an All-Around Star
  const top = AROUND_AREAS.map(ks => Math.max(...ks.map(k => s.o[k] ?? -1))).filter(v => v >= 85).sort((a, b) => b - a);
  return top.length >= 3 ? [{ name: 'All-Around Star', score: (top[0] + top[1] + top[2]) / 3 }, ...r] : r;
}
// Pantheon titles: one holder each, all-time. Half quality (per-game numbers against every position in his era),
// half quantity (career totals), each as a share of the best in the database; 500+ games
const careerTotal = (p, k) => { const v = getNum(p[k]); if (v !== -Infinity && v > 0) return v; const pg = perGame(p, k), g = getNum(p.GP); return pg !== null && g > 0 ? pg * g : null; };
const TITLE_SIG = {
  apg: p => perGame(p, 'AST'), rpg: p => perGame(p, 'REB'), tpmg: p => perGame(p, '3PM'), ddr: p => STYLE_SIG.dd(p),
  astto: p => { const sp = careerSpan(p.Season); return sp && sp[0] >= 1978 ? advStats(p).astTo : null; },
};
const TITLE_TOTAL = {
  pts: p => careerTotal(p, 'PTS'), ast: p => careerTotal(p, 'AST'), reb: p => careerTotal(p, 'REB'), tpm: p => careerTotal(p, '3PM'),
  td: p => { const v = getNum(p.TD3); return v === -Infinity ? null : v; }, dd: p => { const v = getNum(p.DD2); return v === -Infinity ? null : v; },
  stocks: p => { const sp = careerSpan(p.Season); if (sp && sp[0] < 1974) return null; const s = careerTotal(p, 'STL'), b = careerTotal(p, 'BLK'); return s === null || b === null ? null : s + b; },
};
// In the order they are handed out: each goes to the best player who has no title yet
const TITLES = [
  ['The GOAT', 'pool'], ['The Champion', 'pool'], ['Mr. MVP', 'pool'], ['The Scorer', ['ppg', 'pts'], 'pts'], ['Mr. June', 'pool'],
  ['Point God', ['apg', 'astto'], 'ast'], ['Mr. Triple-Double', ['td'], 'td'], ['Mr. Double-Double', ['ddr'], 'dd'],
  ['The Sniper', ['tpp', 'tpmg'], 'tpm'], ['King of the Glass', ['rpg', 'reb'], 'reb'],
  ['The Wall', ['stl', 'blk'], 'stocks'], ['The Machine', ['ts'], 'pts'], ['One of a Kind', 'pool'],
];
const TITLE_MEANING = {
  'The GOAT': 'The greatest player of all time', 'The Champion': 'The greatest winner of all time', 'Mr. MVP': 'The most valuable player of all time', 'Mr. June': 'The best Finals player of all time',
  'Mr. Double-Double': 'The double-double king', 'The Scorer': 'The best scorer of all time',
  'Point God': 'The best passer of all time', 'Mr. Triple-Double': 'The triple-double king', 'The Sniper': 'The best three-point shooter of all time',
  'King of the Glass': 'The best rebounder of all time', 'The Wall': 'The best defender of all time', 'The Machine': 'The most efficient scorer of all time',
  'One of a Kind': 'The rarest skill set ever',
};
function titleBoard() {
  return cached('titles', () => {
    const pool = everyPlayer().filter(x => hasAvg(x) && getNum(x.GP) >= 500);
    const shares = {};
    const share = (key, f, x) => { if (!shares[key]) { const m = new Map(); pool.forEach(y => { const v = f(y); if (v !== null && v !== undefined && !isNaN(v)) m.set(y.Player, v); });
      const mx = Math.max(...m.values()); shares[key] = new Map([...m].map(([n, v]) => [n, mx > 0 ? v / mx * 100 : 0])); } return shares[key].get(x.Player) ?? null; };
    const quality = (k, x) => share('q|' + k, y => eraRatio(k, y, '*'), x), quantity = (k, x) => share('t|' + k, TITLE_TOTAL[k], x);
    const mean = a => a.some(v => v === null) ? null : a.reduce((t, v) => t + v, 0) / a.length;
    const score = {
      'The GOAT': x => legacy(x).total,
      'The Champion': x => { const c = getNum(x.Champions); return c > 0 ? c + Math.max(0, getNum(x.FMVP)) / 100 : null; },
      'Mr. MVP': x => { const c = getNum(x.MVP); return c > 0 ? c + Math.max(0, getNum(x['1st Team'])) / 100 : null; },
      'Mr. June': x => { const c = getNum(x.FMVP); return c > 0 ? c + Math.max(0, getNum(x.Champions)) / 100 : null; },
      // Every three-star skill counts 90 or more, so the sum ranks by how many first and how strong second
      'One of a Kind': x => { const s = styleSignals(x); const t = s ? SKILLS.map(([, k]) => s.o[k]).filter(v => v >= 90) : []; return t.length ? t.reduce((a, b) => a + b, 0) : null; },
    };
    const taken = new Set();
    // Each title: its holder and the next four in line (who may hold another title)
    return TITLES.map(([name, q, t]) => {
      const f = score[name] || (x => { if (name === 'The Machine' && !(quality('ppg', x) >= 70)) return null;
        const a = mean(q.map(k => quality(k, x))), b = quantity(t, x); return a === null || b === null ? null : (a + b) / 2; });
      const ranked = pool.map(x => ({ x, v: f(x) })).filter(r => r.v !== null && r.v !== undefined && !isNaN(r.v)).sort((a, b) => b.v - a.v);
      // Score 0-100: his number as a share of the best one
      const top = ranked.length ? ranked[0].v : 0; ranked.forEach(r => r.score = top > 0 ? r.v / top * 100 : 0);
      const h = ranked.find(r => !taken.has(r.x.Player)) || null;
      if (h) taken.add(h.x.Player);
      return { name, holder: h && h.x, score: h && h.score, contenders: ranked.filter(r => r !== h).slice(0, 4).map(r => ({ p: r.x, score: r.score })) };
    });
  });
}
// The two numbers each Pantheon title shows
const TITLE_STATS = {
  'The GOAT': p => [`${Math.round(legacy(p).total).toLocaleString('en-US')} Legacy`, `${Math.max(0, getNum(p.MVP))} MVP`],
  'The Champion': p => [`${Math.max(0, getNum(p.Champions))} titles`, `${Math.max(0, getNum(p['Finals App']))} Finals`],
  'Mr. MVP': p => [`${Math.max(0, getNum(p.MVP))} MVP`, `${Math.max(0, getNum(p['1st Team']))} All-NBA 1st`],
  'Mr. June': p => [`${Math.max(0, getNum(p.FMVP))} FMVP`, `${Math.max(0, getNum(p.Champions))} titles`],
  'Mr. Double-Double': p => [`${Math.max(0, getNum(p.DD2))} DD`, `${((STYLE_SIG.dd(p) || 0) * 100).toFixed(1)}% of games`],
  'The Scorer': p => [`${perGame(p, 'PTS')?.toFixed(1)} PPG`, `${Math.round(careerTotal(p, 'PTS')).toLocaleString('en-US')} PTS`],
  'Point God': p => [`${perGame(p, 'AST')?.toFixed(1)} APG`, `${Math.round(careerTotal(p, 'AST')).toLocaleString('en-US')} AST`],
  'Mr. Triple-Double': p => [`${Math.max(0, getNum(p.TD3))} TD`, `${((STYLE_SIG.td(p) || 0) * 100).toFixed(1)}% of games`],
  'The Sniper': p => [`${((pct3(p) || 0) * 100).toFixed(1)} 3P%`, `${Math.round(careerTotal(p, '3PM') || 0).toLocaleString('en-US')} 3PM`],
  'King of the Glass': p => [`${perGame(p, 'REB')?.toFixed(1)} RPG`, `${Math.round(careerTotal(p, 'REB')).toLocaleString('en-US')} REB`],
  'The Wall': p => [`${perGame(p, 'STL')?.toFixed(1)} SPG`, `${perGame(p, 'BLK')?.toFixed(1)} BPG`],
  'The Machine': p => [`${((advStats(p).ts || 0) * 100).toFixed(1)} TS%`, `${perGame(p, 'PTS')?.toFixed(1)} PPG`],
  'One of a Kind': p => { const s = styleSignals(p), n = s ? SKILLS.filter(([, k]) => s.o[k] >= 90).length : 0; return [`${n} skills at ★★★`]; },
};
const titleHolders = () => cached('titleHolders', () => Object.fromEntries(titleBoard().filter(t => t.holder).map(t => [t.holder.Player, t.name])));
const playerTitle = p => titleHolders()[ownRecord(p).Player] || null;
function playerStyle(p) {
  const ranked = styleRanking(p);
  if (!ranked.length) return [];
  // A second style only when it is clearly part of his game too
  const next = ranked.slice(1).find(x => !styleClash(ranked[0].name, x.name));
  return [ranked[0].name, ...(next && next.score >= 70 ? [next.name] : [])];
}
