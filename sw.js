// SERVICE WORKER: deixa o app instalável e abrindo rápido, mesmo com internet ruim.
// Estratégia: os arquivos do próprio app ficam guardados no celular; a cada abertura o app usa a cópia
// guardada e, ao mesmo tempo, busca a versão nova no GitHub Pages (que vale na próxima abertura).
// Dados (Firebase) e fontes NÃO passam por aqui: o Firebase tem o próprio cache.
// Ao publicar uma versão nova, aumente o número abaixo para os celulares baixarem tudo de novo.
const VERSAO = 'laboratorio-em-v9';
const ARQUIVOS = [
  './',
  './index.html',
  './css/style.css',
  './manifest.webmanifest',
  './js/app.js',
  './js/config/app-config.js',
  './js/config/firebase-config.js',
  './js/core/aulas.js',
  './js/core/busca.js',
  './js/core/comigo.js', './js/core/ensaio.js',
  './js/core/csv.js',
  './js/core/dates.js',
  './js/core/image.js',
  './js/core/pedidos.js',
  './js/core/relatorio.js',
  './js/core/stock.js',
  './js/core/turmas.js',
  './js/data/comigo.js',
  './js/data/fila.js',
  './js/data/firebase-store.js',
  './js/data/local-store.js',
  './js/data/seed.js',
  './js/data/store.js',
  './js/pages/ajuda.js',
  './js/pages/aulas.js',
  './js/pages/contagem.js',
  './js/pages/experimentos.js',
  './js/pages/historico.js',
  './js/pages/inbox.js',
  './js/pages/inicio.js',
  './js/pages/itens.js',
  './js/pages/painel.js',
  './js/pages/professores.js',
  './js/pages/qr.js',
  './js/pages/registrar.js',
  './js/pages/relatorio.js',
  './js/pages/reposicao.js',
  './js/pages/roteiro.js',
  './js/pages/turma.js',
  './js/pages/turmas.js',
  './js/ui/busca-geral.js',
  './js/ui/dialogos.js',
  './js/ui/dom.js',
  './js/ui/graficos.js',
  './js/ui/icones.js', './js/ui/figuras.js',
  './js/ui/leitor-qr.js',
  './js/ui/registros.js',
  './icons/icone-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Firebase, fontes, CDN: direto pela rede
  e.respondWith(caches.open(VERSAO).then(async (cache) => {
    const guardado = await cache.match(e.request, { ignoreSearch: true });
    const daRede = fetch(e.request).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => guardado);
    return guardado || daRede;
  }));
});
