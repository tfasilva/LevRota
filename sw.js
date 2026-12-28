const CACHE='levrota-20261228-partida-pesquisavel';
const ARQUIVOS=['./','index.html','css/app.css?v=20261228-levrota-partida-pesquisavel','js/firebase-config.js?v=20261228-levrota-partida-pesquisavel','js/firebase-acesso.js?v=20261228-levrota-partida-pesquisavel','js/rota-core.js?v=20261228-levrota-partida-pesquisavel','js/mapa.js?v=20261228-levrota-partida-pesquisavel','js/app.js?v=20261228-levrota-partida-pesquisavel','manifest.webmanifest','icon.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ARQUIVOS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||e.request.url.includes('tile.openstreetmap.org'))return;
 e.respondWith(fetch(e.request).then(r=>{const copia=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copia));return r;}).catch(()=>caches.match(e.request)));});
