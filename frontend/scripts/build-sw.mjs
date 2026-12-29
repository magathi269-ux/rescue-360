import {readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const assets=await readdir('dist/assets');
const key=createHash('sha256').update(assets.join(',')).digest('hex').slice(0,12);
const files=['/','/index.html',...assets.map(a=>'/assets/'+a)];
const worker=`
const CACHE = 'rescue360-demo-${key}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('rescue360-demo-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const url = new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('/index.html')));return;}
 if(FILES.includes(url.pathname))event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)));
});
`;
await writeFile('dist/sw.js',worker);
