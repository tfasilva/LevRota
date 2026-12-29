const CACHE='levrota-20261229-card-proxima-borda';
const ARQUIVOS=['./','index.html','css/app.css?v=20261229-levrota-card-proxima-borda','js/firebase-config.js?v=20261229-levrota-card-proxima-borda','js/firebase-acesso.js?v=20261229-levrota-card-proxima-borda','js/rota-core.js?v=20261229-levrota-card-proxima-borda','js/mapa.js?v=20261229-levrota-card-proxima-borda','js/app.js?v=20261229-levrota-card-proxima-borda','manifest.webmanifest','icon.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ARQUIVOS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
// Rede primeiro, sem cache HTTP: versao nova nunca mistura HTML novo com
// JS/CSS antigos (mapa bugado do print). Cache so como reserva offline.
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=='GET'||url.origin!==self.location.origin)return;
 e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{
  if(r.ok){const copia=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copia));}
  return r;
 }).catch(()=>caches.match(e.request,{ignoreSearch:e.request.mode==='navigate'})));
});
