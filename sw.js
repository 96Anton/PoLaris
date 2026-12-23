/* Gör PoLaris tillgänglig offline. Bara appens egna filer sparas här, aldrig användarens data.
   VERSION sätts av tools/release.mjs. Alla filer byts samtidigt, så gammal och ny kod blandas aldrig. */
const VERSION = '2.3.1-e6c72df9';
const PREFIX = 'polaris-',
  CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icon.svg',
  'css/app.css',
  'js/core.js',
  'js/guard.js',
  'js/icons.js',
  'js/look.js',
  'js/main.js',
  'js/model.js',
  'js/parse.js',
  'js/privacy.js',
  'js/sample.js',
  'js/tests.js',
  'js/ui.js',
  'js/v-capture.js',
  'js/v-cards.js',
  'js/v-comms.js',
  'js/v-forecast.js',
  'js/v-home.js',
  'js/v-insights.js',
  'js/v-integrations.js',
  'js/v-itsm.js',
  'js/v-people.js',
  'js/v-plan.js',
  'js/v-projects.js',
  'js/v-settings.js',
  'js/v-tips.js',
  'js/v-triage.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png'
];

self.addEventListener('install', e =>
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))))
);
/* Andra appar på samma adress har egna cachar. Rör bara våra (plapp- är det gamla namnet). */
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => (k.startsWith(PREFIX) || k.startsWith('plapp-')) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);
self.addEventListener('message', e => {
  if (e.data === 'aktivera') self.skipWaiting();
});

/* Text som delas till PoLaris från en annan app läggs efter # i adressen. Den delen skickas aldrig till någon server. */
const shared = async req => {
  const f = await req.formData();
  const parts = [f.get('title'), f.get('text'), f.get('url')].filter(Boolean);
  const text = parts.join(parts.some(x => x.includes('\n')) ? '\n' : ' '); // flera rader behåller sina radbrytningar
  return Response.redirect('./index.html#fanga=' + encodeURIComponent(text), 303);
};

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === 'POST' && url.pathname.endsWith('/dela')) return e.respondWith(shared(e.request));
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches
      .open(CACHE)
      .then(
        async c =>
          (await c.match(e.request, {ignoreSearch: true})) ||
          (e.request.mode === 'navigate' && (await c.match('index.html'))) ||
          fetch(e.request)
      )
  );
});
