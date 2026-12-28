// En el gym no hay PC ni a veces señal: la app abre siempre desde el celular y se actualiza por detrás.
const C = 'entreno-17', F = ['/', 'estilo.css', 'app.js', 'camara.js', 'tablero.js', 'onest.woff2', 'entreno.webmanifest', 'cumbre-192.png'];
const CAM = 'entreno-cam-1';  // lo que necesita la cámara pesa 30 MB: se baja al usarla y queda entre versiones. Si cambia un cam-*, sube este número
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== C && k !== 'entreno-llega' && k !== CAM) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.origin === location.origin && u.pathname === '/compartir') return e.respondWith((async () => {  // una ruta compartida desde otra app: queda en el celular y la página la lee al abrir
    try { const f = (await e.request.formData()).get('ruta'); if (f && f.size < 25e6) await (await caches.open('entreno-llega')).put('/llega', new Response(await f.text())); } catch {}
    return Response.redirect('/', 303);
  })());
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/cam-')) return e.respondWith(caches.open(CAM).then(async c => await c.match(u.pathname) || fetch(e.request).then(async r => { if (r.ok) await c.put(u.pathname, r.clone()); return r; })));
  const red = fetch(e.request).then(async r => { if (r.ok) await (await caches.open(C)).put(e.request, r.clone()); return r; });
  e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(g => g || red));
  e.waitUntil(red.catch(() => {}));
});
