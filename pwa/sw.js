// PIH Academic · service worker mínimo.
// Solo guarda la propia página de la app (mismo origen, GET). No toca OpenAlex, Gemini ni ninguna otra web:
// los datos del usuario viven en su navegador, no aquí.
const V = "pih-app-v2";
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || !u.pathname.startsWith("/app/")) return;
  // Abre al instante con la copia guardada y, en segundo plano, descarga la versión más nueva (se usa la próxima vez que abras PIH).
  // La primera vez, o si no hay copia, va a la red. Sin conexión, siempre la copia guardada.
  const k = u.pathname;
  e.respondWith(caches.open(V).then(ca => ca.match(k).then(hit => {
    const red = fetch(r).then(res => { if (res.ok) ca.put(k, res.clone()); return res; });
    if (hit) { e.waitUntil(red.catch(() => {})); return hit; }
    return red.catch(() => ca.match("/app/").then(x => x || Response.error()));
  })));
});
