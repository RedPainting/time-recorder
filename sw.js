/* Time Recorder service worker: opens offline after the first load. Data is never sent anywhere. */
const CACHE='time-recorder-v48';
const OCR_CACHE='time-recorder-ocr-v5'; /* the on-phone receipt reader (ocr/v5/, about 11 MB): saved the first time Scan is used, kept across app updates */
const CORE=['./','index.html','manifest.json','icons/apple-touch-icon.png','icons/icon-192.png','icons/icon-512.png'];
const SCOPE=new URL(self.registration.scope).pathname; /* e.g. /time-recorder/ */
const WAIT=3000; /* weak signal: after 3 seconds open the saved copy, the new version still arrives in the background */
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==OCR_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
function idbGet(id){return new Promise(res=>{try{const r=indexedDB.open('timeRecorder-files',1);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('blobs'))r.result.createObjectStore('blobs');};
  r.onsuccess=()=>{try{const q=r.result.transaction('blobs','readonly').objectStore('blobs').get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null);}catch(e){res(null);}};
  r.onerror=()=>res(null);}catch(e){res(null);}});}
/* the main app page (not /classic/ or any other page): only this one is kept as the offline copy */
function isApp(url){return url.origin===location.origin&&(url.pathname===SCOPE||url.pathname===SCOPE+'index.html');}
function appPage(e,req){
  const net=fetch(req.url,{cache:'no-store',credentials:'same-origin'}).then(r=>{if(r.ok){const cp=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put('index.html',cp)));}return r;});
  e.waitUntil(net.catch(()=>{}));
  const saved=()=>caches.match('index.html').then(r=>r||caches.match('./'));
  return new Promise(resolve=>{let done=false;const give=r=>{if(!done&&r){done=true;resolve(r);}};
    const t=setTimeout(()=>saved().then(give),WAIT);
    net.then(r=>{clearTimeout(t);if(r.ok)give(r);else saved().then(c=>give(c||r));},
      ()=>{clearTimeout(t);saved().then(c=>give(c||Response.error()));});});}
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;const url=new URL(req.url);
  if(url.origin===location.origin&&url.pathname.startsWith('/_blob/')){
    e.respondWith(idbGet(decodeURIComponent(url.pathname.slice(7))).then(b=>b?new Response(b,{headers:{'Content-Type':b.type||'application/octet-stream'}}):new Response('',{status:404})));return;}
  if(url.origin===location.origin&&(url.pathname.startsWith('/download/')||url.pathname.startsWith(SCOPE+'download/')))return;
  if(url.origin===location.origin&&url.pathname.startsWith(SCOPE+'ocr/v5/')){ /* never changes: saved copy first */
    e.respondWith(caches.open(OCR_CACHE).then(c=>c.match(req,{ignoreSearch:true}).then(hit=>hit||fetch(req).then(r=>{if(r&&r.ok)c.put(req,r.clone());return r;}))));return;}
  if(req.mode==='navigate'){
    if(isApp(url)){e.respondWith(appPage(e,req));return;}
    return; /* other pages (e.g. /classic/) go straight to the network and are never saved as the app's offline copy */}
  const cdn=/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com)$/.test(url.hostname);
  if(url.origin===location.origin||cdn){ /* cached copy straight away, refreshed in the background */
    if(url.origin===location.origin&&url.pathname.startsWith(SCOPE+'classic/'))return;
    e.respondWith(caches.open(CACHE).then(c=>c.match(req).then(hit=>{const net=fetch(req).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(req,r.clone());return r;}).catch(()=>hit);return hit||net;})));}
});
