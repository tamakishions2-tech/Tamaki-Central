/* Deixa o app abrir sem internet (os capítulos prontos já ficam no aparelho). Sempre tenta a versão nova primeiro. */
const CASA = "leitor-livros-5", ARQ = ["./", "index.html", "livro.js", "documentos.js", "lame.js", "polir.js", "musica.js", "lexend.woff2", "manifest.json", "icon-192.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CASA).then(c => c.addAll(ARQ))); });
self.addEventListener("activate", e => e.waitUntil(clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request, {cache: "no-cache"}).then(r => { if (r.ok) { const k = r.clone(); caches.open(CASA).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, {ignoreSearch: true})));
});
