/* ProPOM Coleta — guarda os arquivos do app no aparelho para uso offline. Não guarda dados de participantes. */
var CACHE = 'propom-coleta-v6';
var ARQS = ['./', 'index.html', 'nucleo/estilo.css', 'nucleo/db.js', 'nucleo/app.js', '01-setup/setup.js', '02-cadastro/cadastro.js',
  '03-questionarios/questionarios.js', '04-bioimpedancia/avanutri.js', '04-bioimpedancia/vendor/pdf.min.js', '04-bioimpedancia/vendor/pdf.worker.min.js',
  '05-termografia/conversor-core.js', '05-termografia/roi.js', '06-bloco-marcia/marcia.js', '07-relatorio/relatorio.js', '08-exportacao/exportacao.js'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARQS); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n.indexOf('propom-') === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(function (r) { return r || fetch(e.request).then(function (resp) {
    var cp = resp.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, cp); }); return resp; }); }));
});
