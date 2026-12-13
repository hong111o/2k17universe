// =====================================================================
// PACKS AND COINS (v55): the cards you own, coins, packs and opening them
// Saved on this device only (localStorage), like the workbook.
// =====================================================================
const CG_SAVE_KEY = 'nba2k17-cards';
const CG_START_COINS = 1000, CG_DAILY = 300;
// Quick-sell value of one copy, by tier
const CG_SELL = { bronze: 25, silver: 60, gold: 150, diamond: 400, legend: 1000 };
// Each pack: cards, price, the chance of each tier per card, and a better last card
const CG_PACKS = [
  { id: 'starter', name: 'Starter Pack', cards: 8, price: 0, odds: { bronze: 60, silver: 26, gold: 10, diamond: 3.5, legend: 0.5 }, last: 'gold', once: true },
  { id: 'standard', name: 'Standard Pack', cards: 5, price: 500, odds: { bronze: 60, silver: 26, gold: 10, diamond: 3.5, legend: 0.5 } },
  { id: 'premium', name: 'Premium Pack', cards: 5, price: 1500, odds: { bronze: 25, silver: 40, gold: 24, diamond: 9, legend: 2 }, last: 'gold' },
  { id: 'legend', name: 'Legend Pack', cards: 3, price: 5000, odds: { gold: 55, diamond: 37, legend: 8 }, last: 'diamond' },
];
const TIER_RANK = { bronze: 0, silver: 1, gold: 2, diamond: 3, legend: 4 };
const tierName = t => (CARD_TIERS.find(x => x[0] === t) || [t, t])[1];

let cgSave = null;
function cgLoad() {
  if (cgSave) return cgSave;
  let s = null;
  try { s = JSON.parse(localStorage.getItem(CG_SAVE_KEY) || 'null'); } catch (e) {}
  if (!s || typeof s !== 'object') s = {};
  cgSave = { coins: Number.isFinite(s.coins) ? s.coins : CG_START_COINS, owned: s.owned && typeof s.owned === 'object' ? s.owned : {},
    daily: s.daily || '', starter: !!s.starter, opened: s.opened || 0 };
  return cgSave;
}
function cgStore() { try { localStorage.setItem(CG_SAVE_KEY, JSON.stringify(cgSave)); } catch (e) {} }
const ownedCount = id => cgLoad().owned[id] || 0;
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dailyReady = () => cgLoad().daily !== todayKey();
// Only cards that still exist in this workbook count
const ownedCards = () => allCards().filter(c => ownedCount(c.id) > 0);
const dupCopies = () => allCards().reduce((a, c) => a + Math.max(0, ownedCount(c.id) - 1), 0);
const dupValue = () => allCards().reduce((a, c) => a + Math.max(0, ownedCount(c.id) - 1) * CG_SELL[c.tier], 0);

function cgCoinsHtml() { return `<span class="cg-coin" aria-hidden="true"></span><b>${cgLoad().coins.toLocaleString()}</b>`; }
function cgUpdateCoins() { const el = document.getElementById('cgCoins'); if (el) el.innerHTML = cgCoinsHtml(); }
function cgAddCoins(n) { cgLoad().coins += n; cgStore(); cgUpdateCoins(); }

// ---- drawing cards ----
const cgByTier = () => cached('cgByTier', () => { const m = {}; allCards().forEach(c => (m[c.tier] = m[c.tier] || []).push(c)); return m; });
function rollTier(odds, min) {
  const tiers = Object.keys(odds).filter(t => !min || TIER_RANK[t] >= TIER_RANK[min]);
  const total = tiers.reduce((a, t) => a + odds[t], 0);
  let r = Math.random() * total;
  for (const t of tiers) { r -= odds[t]; if (r < 0) return t; }
  return tiers[tiers.length - 1];
}
function drawCard(tier) {
  const pools = cgByTier();
  // a tier with no cards in this workbook falls to the next lower one
  for (let r = TIER_RANK[tier]; r >= 0; r--) {
    const pool = pools[Object.keys(TIER_RANK).find(k => TIER_RANK[k] === r)];
    if (pool && pool.length) return pool[Math.floor(Math.random() * pool.length)];
  }
  return allCards()[0];
}
function openPack(id) {
  const pack = CG_PACKS.find(p => p.id === id), s = cgLoad();
  if (!pack || (pack.once && s.starter) || s.coins < pack.price || !allCards().length) return;
  const pulls = [];
  for (let i = 0; i < pack.cards; i++) pulls.push(drawCard(rollTier(pack.odds, i === pack.cards - 1 ? pack.last : null)));
  // best card last, as in a real pack
  pulls.sort((a, b) => a.ovr - b.ovr);
  const result = pulls.map(c => { const isNew = !s.owned[c.id]; s.owned[c.id] = (s.owned[c.id] || 0) + 1; return { c, isNew }; });
  s.coins -= pack.price; if (pack.once) s.starter = true; s.opened++;
  cgStore(); cgUpdateCoins();
  cgOpening = { pack, result, shown: 0 };
  renderPackOpen();
}

// ---- opening a pack: one card at a time ----
let cgOpening = null;
function renderPackOpen() {
  const v = document.getElementById('cgPack'), o = cgOpening; if (!v || !o) return;
  v.hidden = false;
  if (o.shown < o.result.length) {
    const { c, isNew } = o.result[o.shown];
    v.innerHTML = `<div class="cgp-panel">
      <div class="cgv-head"><span class="cgv-tier">${o.pack.name} · ${o.shown + 1} / ${o.result.length}</span></div>
      <button class="cgp-card" onclick="nextPackCard()" aria-label="Next card">
        <div class="cgp-reveal gt-${c.tier}">${cardFace(c, true)}${isNew ? '<span class="cgp-new">New</span>' : ''}</div>
      </button>
      <div class="cgp-tier gt-${c.tier}">${tierName(c.tier)} · ${cardKindName(c.kind)}</div>
      <div class="cgv-actions"><button class="cgv-btn" onclick="nextPackCard()">${o.shown + 1 < o.result.length ? 'Next' : 'Done'}</button>${o.shown + 1 < o.result.length ? '<button class="cgv-btn" onclick="skipPack()">Skip</button>' : ''}</div>
    </div>`;
  } else {
    v.innerHTML = `<div class="cgp-panel cgp-sum">
      <div class="cgv-head"><span class="cgv-tier">${o.pack.name}</span></div>
      <div class="cgp-grid">${o.result.map(({ c, isNew }) => `<div class="cgp-cell">${cardFace(c)}${isNew ? '<span class="cgp-new">New</span>' : ''}</div>`).join('')}</div>
      <div class="cgv-actions"><button class="cgv-btn" onclick="closePack()">Done</button></div>
    </div>`;
  }
  fitCardNames(v);
}
function nextPackCard() { if (!cgOpening) return; cgOpening.shown++; renderPackOpen(); }
function skipPack() { if (!cgOpening) return; cgOpening.shown = cgOpening.result.length; renderPackOpen(); }
function closePack() { cgOpening = null; const v = document.getElementById('cgPack'); if (v) { v.hidden = true; v.innerHTML = ''; } renderCardGame(); }

// ---- coins: the daily bonus and selling duplicates ----
function claimDaily() { if (!dailyReady()) return; cgLoad().daily = todayKey(); cgAddCoins(CG_DAILY); renderPacks(); }
function sellCopy(id) {
  const c = allCards().find(x => x.id === id), s = cgLoad();
  if (!c || (s.owned[id] || 0) < 2) return;
  s.owned[id]--; cgAddCoins(CG_SELL[c.tier]); renderCardView();
}
function sellDuplicates() {
  const s = cgLoad(); let coins = 0;
  allCards().forEach(c => { const n = s.owned[c.id] || 0; if (n > 1) { coins += (n - 1) * CG_SELL[c.tier]; s.owned[c.id] = 1; } });
  if (coins) cgAddCoins(coins);
  renderCardGame();
}

// ---- the Packs tab ----
function renderPacks() {
  const el = document.getElementById('cgMain'), s = cgLoad(), total = allCards().length, have = ownedCards().length;
  const packs = CG_PACKS.filter(p => !(p.once && s.starter));
  const dups = dupCopies();
  el.innerHTML = `<div class="cg-packs">
    <div class="cgk-row">
      <div class="cgk-stat"><b>${have.toLocaleString()} / ${total.toLocaleString()}</b><i>Collected</i></div>
      <button class="cgk-daily${dailyReady() ? '' : ' done'}" onclick="claimDaily()"${dailyReady() ? '' : ' disabled'}><span class="cg-coin" aria-hidden="true"></span>${dailyReady() ? `Daily +${CG_DAILY}` : 'Daily claimed'}</button>
    </div>
    <div class="cgk-list">${packs.map(p => {
      const can = s.coins >= p.price;
      return `<div class="cgk-pack cgk-${p.id}">
        <div class="cgk-art"><span>${p.name.replace(" Pack", "")}</span></div>
        <div class="cgk-info"><b>${p.name}</b><span>${p.cards} cards${p.last ? ` · 1 ${tierName(p.last)}+` : ''}</span></div>
        <button class="cgk-buy" onclick="openPack('${p.id}')"${can ? '' : ' disabled'}>${p.price ? `<span class="cg-coin" aria-hidden="true"></span>${p.price.toLocaleString()}` : 'Free'}</button>
      </div>`; }).join('')}</div>
    ${dups ? `<div class="cgk-pack cgk-dups"><div class="cgk-info"><b>Duplicates</b><span>${dups} ${dups === 1 ? 'card' : 'cards'}</span></div><button class="cgk-buy" onclick="sellDuplicates()">Sell <span class="cg-coin" aria-hidden="true"></span>${dupValue().toLocaleString()}</button></div>` : ''}
  </div>`;
}
