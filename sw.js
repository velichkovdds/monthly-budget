const CACHE='my-budget-v7-bilingual';
const ASSETS=['./','./index.html','./style-v2.css','./app-v3.js','./i18n-v3.js','./google-drive-v3.js','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('my-budget-')&&k!==CACHE).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',event=>{const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin)return;
const path=u.pathname.split('/').pop();
if(r.mode==='navigate'){event.respondWith(fetch(r).catch(()=>caches.match('./index.html')));return}
if(ASSETS.some(asset=>asset==='./'+path)){event.respondWith(fetch(r).catch(()=>caches.match('./'+path)));}});
