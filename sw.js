/* Time Recorder service worker: opens offline after the first load. Data is never sent anywhere. */
const CACHE='time-recorder-v10';
const CORE=['./','index.html','manifest.json','icons/apple-touch-icon.png','icons/icon-192.png','icons/icon-512.png','vendor/pdf.min.js','vendor/pdf.worker.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
function idbGet(id){return new Promise(res=>{try{const r=indexedDB.open('timeRecorder-files',1);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('blobs'))r.result.createObjectStore('blobs');};
  r.onsuccess=()=>{try{const q=r.result.transaction('blobs','readonly').objectStore('blobs').get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null);}catch(e){res(null);}};
  r.onerror=()=>res(null);}catch(e){res(null);}});}
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;const url=new URL(req.url);
  if(url.origin===location.origin&&url.pathname.startsWith('/_blob/')){
    e.respondWith(idbGet(decodeURIComponent(url.pathname.slice(7))).then(b=>b?new Response(b,{headers:{'Content-Type':b.type||'application/octet-stream'}}):new Response('',{status:404})));return;}
  if(url.origin===location.origin&&url.pathname.startsWith('/download/'))return;
  if(req.mode==='navigate'){ /* network first so new versions arrive, cached copy when offline */
    e.respondWith(fetch(req.url,{cache:'no-store',credentials:'same-origin'}).then(r=>{if(r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put('index.html',cp));}return r;})
      .catch(()=>caches.match('index.html').then(r=>r||caches.match('./'))));return;}
  const cdn=/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com)$/.test(url.hostname);
  if(url.origin===location.origin||cdn){ /* cached copy straight away, refreshed in the background */
    e.respondWith(caches.open(CACHE).then(c=>c.match(req).then(hit=>{const net=fetch(req).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(req,r.clone());return r;}).catch(()=>hit);return hit||net;})));}
});
