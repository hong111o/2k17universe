// 2K17 NBA Stats Database · Glossary: what each number on the site means and how it is worked out.
// Built from the same definitions the site uses (advanced stats, Legacy points, play styles), so it never drifts.
const glossaryState = { tab: 'adv' };
function setGlossaryTab(t) { glossaryState.tab = t; renderGlossary(); }

const glRow = (term, what, how) => `<div class="gl-row"><div class="gl-term">${term}</div>${what ? `<div class="gl-what">${what}</div>` : ''}${how ? `<div class="gl-how">${how}</div>` : ''}</div>`;
const glCard = (title, ic, rows) => `<div class="chart-card"><div class="card-head"><div class="chart-title">${icon(ic)} ${title}</div></div><div class="gl-list">${rows.join('')}</div></div>`;

function glossaryLegacyRows() {
  const w = legacyWeights(), pct = v => Math.round(v * 100) + '%';
  const extra = { MVP: 'Back-to-back wins keep the same value', 'Finals MVP': 'Back-to-back wins keep the same value', 'Team selections': 'All team selections share one repeat count' };
  return LEGACY_SCHEMA.map(g => {
    const name = g.group.replace(/ \(.*\)$/, '');
    const pts = g.items.filter(([k]) => !/Step$|Floor$|Gap$/.test(k)).map(([k, l]) => `<div class="gl-pt"><span>${l}</span><b>${w[k]}</b></div>`).join('');
    const step = g.items.find(([k]) => /Step$/.test(k)), floor = g.items.find(([k]) => /Floor$/.test(k)), gap = g.items.find(([k]) => /Gap$/.test(k));
    const rule = step ? `Each repeat worth ${pct(w[step[0]])} less${floor ? `, lowest ${pct(w[floor[0]])}` : ''}` : '';
    return `<div class="gl-row"><div class="gl-term">${name}</div><div class="gl-pts">${pts}</div>${[rule, extra[name], gap ? `Co-stars: top two stars within ${w[gap[0]]} rating points` : ''].filter(Boolean).map(x => `<div class="gl-how">${x}</div>`).join('')}</div>`;
  });
}

function renderGlossary() {
  const el = document.getElementById('glossaryContent'); if (!el) return;
  const tabs = [['adv', 'Advanced Stats'], ['rank', 'Rankings'], ['legacy', 'Legacy'], ['hof', 'Hall of Fame'], ['styles', 'Play Styles'], ['active', 'Active Players'], ['other', 'Other']];
  const t = glossaryState.tab;
  let body = '';
  if (t === 'adv') body = glCard('Advanced Stats', 'chart', [...ADV_DEFS, ADV_OREB].map(d => glRow(d.label, '', d.how)));
  if (t === 'rank') body = glCard('Rankings', 'list', [
    glRow('#N tag on a total', 'Place among every player in the workbook, active players included', 'Only the top 20 get a tag'),
    glRow('#N tag on an average or advanced stat', 'Place among careers of 400+ games, active players included', 'Top 20 only | FG% needs 2,000 field goals, 3P% 250 threes, FT% 1,200 free throws'),
    glRow('Percentile', 'Share of players he is better than: 100 is the best, 50 the middle', '(players below him + half of ties) ÷ (players − 1)'),
    glRow('Legacy rank', 'Place by Legacy Score among all players', ''),
    glRow('Active rank', 'Place by Legacy Score among active players', ''),
    glRow('Career Stat Leaders: Totals', 'The NBA All-Time Record sheet', 'Double-doubles and triple-doubles also add active players from Current Player'),
    glRow('Career Stat Leaders: Per game', 'Every career of 400+ games, active players included', 'Same shooting minimums as the tags'),
  ]);
  if (t === 'legacy') body = glCard('Legacy Score', 'trophy', [
    glRow('Legacy Score', 'Points for honors and career production, added up', 'Repeats of the same honor count a little less each time'),
    ...glossaryLegacyRows(),
  ]);
  if (t === 'hof') body = glCard('Hall of Fame', 'medal', [
    glRow('In the Hall', `Legacy Score ${HOF_BAR}+, or an MVP, a Finals MVP, or 10+ All-Star selections`, 'Retired players only'),
    glRow('Class', 'The season after his last season', ''),
    glRow('Chance (active players)', `How close his pace puts him to the ${HOF_BAR} bar`, `Points per season so far, carried to a ${HOF_CAREER}-season career at 60% | 100% once he already qualifies, otherwise at most 95%`),
  ]);
  if (t === 'styles') body = [
    glCard('How styles work', 'people', [
      glRow('Group', 'Each player is compared with his own group', 'PG: Guard | SG: Guard, or Wing if he rebounds and blocks like a forward | SF: Wing | PF, C: Big'),
      glRow('Era', 'Every stat is first compared with his era', 'His number ÷ the average of his group whose career middle is within 10 years of his'),
      glRow('Main type', 'The type his numbers fit best within his group', 'Each type scores his percentiles in its stats'),
      glRow('Triple-Double Threat', 'The top type: fills all three columns', '85th percentile in triple-doubles per game against every position in his era | 5%+ of games'),
      glRow('All-Around Star', 'Outstanding in three different areas', '85th percentile in three of: Scoring | Playmaking | Rebounding | Defense | Versatility'),
      glRow('Shooting types', 'Sharpshooter | Stretch Big | 3-and-D', '1+ three-point attempt per game'),
      glRow('Minimums', 'Career averages some types also need', 'Scoring Machine 20+ PPG | Pure Point 7+ APG | Glass Cleaner 9+ RPG | Sharpshooter 35%+ 3P% | Stretch Big 33%+ 3P%'),
      glRow('Second type', 'The next best fit, listed on the Play Styles page when it is clearly part of his game too', 'Score of 70 or more'),
      glRow('Type name', 'His next best type in front of his main type', 'Slasher + Playmaker = Slashing Playmaker | Types that repeat or contradict it are skipped'),
    ]),
    ...[['G', 'Guards'], ['W', 'Wings'], ['B', 'Bigs']].map(([g, l]) => glCard(l, 'jersey', STYLES[g].map(([n]) => glRow(n, STYLE_DESC[n], '')))),
    glCard('Top skills', 'star', [glRow('Stars', 'His three best skills within his group', '90th percentile ★★★ | 75th ★★ | 60th ★'), glRow('Scoring', 'Points per game and per 36 minutes', ''),
      glRow('Efficiency', 'True shooting', 'Points ÷ (2 × (FGA + 0.44 × FTA)) | 2,000+ shots'),
      glRow('Playmaking', 'Assists per 36 minutes and per turnover', ''),
      glRow('Three-Point', 'How often he shoots threes and how well', 'Share of shots from three and 3P% (250+ threes made)'),
      glRow('Free Throws', 'FT%', '500+ free throws made'),
      glRow('Slashing', 'Free throws drawn per shot', 'Drawing Fouls for bigs'),
      glRow('Rebounding', 'Defensive rebounds per 36 minutes', 'All rebounds before 1973-74'),
      glRow('Offensive Rebounding', 'Offensive rebounds per 36 minutes', 'From 1973-74'),
      glRow('Steals | Shot Blocking', 'Per 36 minutes', 'From 1973-74'),
      glRow('Versatility', 'Triple-doubles per game', '')]),
  ].join('');
  if (t === 'active') body = glCard('Active Players', 'people', [
    glRow('Averages', 'Career per-game numbers from the Current Player sheet', ''),
    glRow('Shot attempts', 'Worked out from makes and percentage', 'FGA = FGM ÷ FG% | 3PA = 3PM ÷ 3P% | FTA = FTM ÷ FT%'),
    glRow('Points', 'Worked out from makes', '2 × FGM + 3PM + FTM'),
    glRow('Rebounds, assists, steals, blocks, turnovers, minutes', 'Estimated from the average', 'Per game × games played'),
    glRow('Double-doubles, triple-doubles', 'From the Current Player sheet', ''),
    glRow('Stats / Award box', 'The last season the sheet was brought up to date', ''),
  ]);
  if (t === 'other') body = [glCard('Pantheon', 'star', [
    glRow('Pantheon', 'All-time titles, one holder each', 'Players with 500+ games | A player holds one title: they are handed out from The GOAT down to One of a Kind'),
    glRow('Score', 'His number ÷ the best number × 100', 'The best player scores 100'),
    glRow('Stat titles', '(Quality + Quantity) ÷ 2', 'Quality: per-game numbers ÷ the average of every position in his era, as a share of the best | Quantity: career total as a share of the best'),
    glRow('The GOAT', 'Legacy Score', ''), glRow('The Champion', 'Championships', 'Finals MVPs break a tie'),
    glRow('Mr. MVP', 'MVPs', 'All-NBA 1st Teams break a tie'), glRow('The Scorer', 'Quality: PPG, points per 36 | Quantity: points', ''),
    glRow('Mr. June', 'Finals MVPs', 'Championships break a tie'), glRow('Point God', 'Quality: APG, assists per turnover | Quantity: assists', ''),
    glRow('Mr. Triple-Double', 'Quality: triple-doubles per game | Quantity: triple-doubles', ''), glRow('Mr. Double-Double', 'Quality: double-doubles per game | Quantity: double-doubles', ''),
    glRow('The Sniper', 'Quality: 3P%, threes made per game | Quantity: threes made', '3P% needs 250+ threes made'),
    glRow('King of the Glass', 'Quality: RPG, rebounds per 36 | Quantity: rebounds', ''), glRow('The Wall', 'Quality: steals and blocks per 36 | Quantity: steals + blocks', 'From 1973-74, when they were first recorded'),
    glRow('The Machine', 'Quality: true shooting | Quantity: points', 'Only players whose PPG quality is 70+'), glRow('One of a Kind', 'Sum of his three-star skills', 'More three-star skills always ranks higher'),
  ]), glCard('Other', 'star', [
    glRow('GP/Season', 'Average games played per season', 'Career games ÷ seasons played, counted as 82-game seasons'),
    glRow('Glory Score', 'A decade\'s honors in one number', 'MVP 2 | All-NBA 1st Team 3 | 2nd Team 2 | 3rd Team 1'),
    glRow('Similar Players', 'Careers with the closest statistical shape', 'Per-game stats, shot mix, shooting and role compared stat by stat | Stats a player\'s era did not record are skipped'),
    glRow('Closest Match', 'The most similar player, side by side', 'Match % from the same comparison'),
    glRow('Milestones Ahead', 'Active players near a new all-time top-20 spot', 'Shown when his per-game pace gets there within 164 games'),
    glRow('Badge levels', 'Bronze | Silver | Gold | Legendary', 'Grand badges have no level: a player has them or not'),
  ])].join('');
  el.innerHTML = `<div class="atr-tabs">${tabs.map(([k, l]) => `<button class="atr-tab${t === k ? ' active' : ''}" onclick="setGlossaryTab('${k}')">${l}</button>`).join('')}</div>${body}`;
}
