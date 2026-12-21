// Offline support for the installed app.
// The page itself is fetched from the network first so updates show up on the next open;
// the cached copy is used only when offline. Libraries and fonts never change, so they
// come from the cache first.
const VERSION = 'v58.1';
const CACHE = '2k17-stats-' + VERSION;
const APP_SHELL = [
  './',
  './index.html',
  './css/app.css',
  './js/data.js', './js/helpers.js', './js/nav-players.js', './js/teams.js', './js/league.js',
  './js/player.js', './js/engine.js', './js/finals.js', './js/ring.js', './js/viz.js', './js/badges.js', './js/settings.js', './js/glossary.js', './js/cards.js', './js/main.js',
  './manifest.webmanifest?v=2',
];
// Images never change between releases, so they live in their own cache that a release keeps:
// fetched once, then served from the phone. Changing an image means raising ART_VERSION.
const ART_VERSION = 1;
const ART_CACHE = '2k17-art-' + ART_VERSION;
const ART = [
  // app icons
  './icons/icon-192.png?v=2',
  './icons/icon-512.png?v=2',
  './icons/apple-touch-icon.png?v=2',
  './icons/icon-maskable-192.png?v=2',
  './icons/icon-maskable-512.png?v=2',
  // the 30 NBA team logos
  ...['1610612737', '1610612738', '1610612739', '1610612740', '1610612741', '1610612742', '1610612743', '1610612744', '1610612745', '1610612746', '1610612747', '1610612748', '1610612749', '1610612750', '1610612751', '1610612752', '1610612753', '1610612754', '1610612755', '1610612756', '1610612757', '1610612758', '1610612759', '1610612760', '1610612761', '1610612762', '1610612763', '1610612764', '1610612765', '1610612766', '1610612755w'].map(id => `./assets/logos/${id}.png`),
  ...['mvp', 'fmvp', 'dpoy', 'roy', 'champ'].map(f => `./assets/trophies/${f}.webp`),
  ...['frame-bronze', 'frame-silver', 'frame-gold', 'frame-diamond', 'frame-legend', 'bg-award', 'bg-base', 'bg-rookie'].map(f => `./assets/cards/${f}.webp`),
  ...'atl bos byn cha chi cle dal den det gsw hou ind lac lal mem mia mil min nop nyk okc orl phi phx por sac sas tor uta was'.split(' ').flatMap(t => [`./assets/cards/team-${t}.webp`, `./assets/cards/champ-${t}.webp`]),
];
// Fetched on a best-effort basis: if the CDN is unreachable during install, the worker still
// installs and picks the library up the next time the page loads it
const OPTIONAL = ['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'];
// Fonts and the spreadsheet library never change either: their own cache, kept across releases,
// so the app never falls back to wider system fonts (which push the header off the screen)
const STATIC_CACHE = '2k17-static-1';
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;600;700;800;900&family=Barlow:wght@300;400;500;600&family=Inter:wght@500;600;700;800;900&display=swap';
const STATIC_HOSTS = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

const isArt = url => /\/(assets\/(logos|cards|trophies)|icons)\//.test(url.pathname);
self.addEventListener('install', event => {
  event.waitUntil(Promise.all([
    caches.open(CACHE).then(cache => cache.addAll(APP_SHELL)),
    caches.open(STATIC_CACHE).then(cache => Promise.all([...OPTIONAL, FONT_CSS].map(url => cache.match(url).then(hit => hit || cache.add(url).catch(() => {}))))),
    // only images this phone doesn't have yet
    caches.open(ART_CACHE).then(cache => Promise.all(ART.map(url => cache.match(url).then(hit => hit || cache.add(url).catch(() => {}))))),
  ]).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => (k.startsWith('2k17-stats-') && k !== CACHE) || (k.startsWith('2k17-art-') && k !== ART_CACHE) || (k.startsWith('2k17-static-') && k !== STATIC_CACHE)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (STATIC_HOSTS.includes(url.hostname)) {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(STATIC_CACHE).then(cache => cache.put(req, copy));
      return res;
    })));
    return;
  }

  if (url.origin === location.origin && isArt(url)) {
    event.respondWith(caches.open(ART_CACHE).then(cache => cache.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }))));
    return;
  }

  if (url.origin === location.origin) {
    // no-cache: always ask the server whether a file changed, so a release shows on the next
    // open instead of after the browser's 10-minute cache runs out
    const fresh = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache' }) : fetch(req, { cache: 'no-cache' });
    event.respondWith(fresh.then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('./index.html'))));
  }
});
