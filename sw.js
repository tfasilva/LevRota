const CACHE='levrota-20261227-controle-usuarios';
const ARQUIVOS=['./','index.html','css/app.css?v=20261227-levrota-controle-usuarios','js/rota-core.js?v=20261227-levrota-controle-usuarios','js/mapa.js?v=20261227-levrota-controle-usuarios','js/app.js?v=20261227-levrota-controle-usuarios','manifest.webmanifest','icon.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ARQUIVOS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||e.request.url.includes('tile.openstreetmap.org'))return;
 e.respondWith(fetch(e.request).then(r=>{const copia=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copia));return r;}).catch(()=>caches.match(e.request)));});
