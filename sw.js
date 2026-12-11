const edition='b8416a1573b0f8e2';
const entries=[{"path":"index.html","digest":"705a2f104d9cd21fec9518d15b08a0480b485e7f304372ba21e0639344af572b"},{"path":"map/index.html","digest":"e7cfe81a737444d67ae1bf03acb177639d57df4d5ebc8638c39a7e5943770ea9"},{"path":"banna/index.html","digest":"330a00fc3214cb801be97b697202b189086089e9d5a7db55882725066cd85cbe"},{"path":"beihai/index.html","digest":"03de49976d601de31fceb0bbd4cac6ae4d4d1aafe1f6e7d87d550fb9a47be751"},{"path":"map/media/banna-93bf0ff783.webp","digest":"93bf0ff78366716212463bb2a5c26ea93784f02fd0f59f38bd59c9284ed1661f"},{"path":"map/media/beihai-359a05422f.webp","digest":"359a05422f940956f09e06f50add19aac5c8ed6a45d81172730817a7ce1874be"},{"path":"sanjiang/index.html","digest":"4f6b44430c9fa00cb7745c9aae001ed9019f3718ea20d855394f3feed4a79b39"},{"path":"sanjiang/cover.webp","digest":"c6831b8df9f277c907232a6aaae5c5d7de8e7debc60ad37c902a633e8f500a64"}];
const scope=self.registration.scope;
const prefix='family-roadbook-'+new URL(scope).pathname;
const metaKey=scope+'__offline_version';
const storeName=prefix+edition;
const slots=new Map(entries.map(e=>[new URL(e.path,scope).pathname,e.path]));
slots.set(new URL(scope).pathname,'index.html');
for(const dir of ['banna','beihai','map','sanjiang'])slots.set(new URL(dir+'/',scope).pathname,dir+'/index.html');

self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
async function activeCache(){
  const meta=await caches.open(prefix+'state');
  const name=await meta.match(metaKey);
  return name?await caches.open(await name.text()):null;
}
async function save(port){
  const previous=await activeCache();
  if(previous && (await previous.keys()).length===entries.length && (await (await caches.open(prefix+'state')).match(metaKey)).headers.get('x-edition')===edition){port.postMessage({ready:true});return;}
  const next=await caches.open(storeName);
  for(const [i,e] of entries.entries()){
    const key=new URL(e.path,scope).href;
    const response=await fetch(key+'?edition='+e.digest.slice(0,10),{cache:'reload'});
    if(!response.ok)throw new Error('file');
    const bytes=await response.clone().arrayBuffer();
    const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
    if(hash!==e.digest)throw new Error('version');
    await next.put(key,response);
    port.postMessage({progress:i+1,total:entries.length});
  }
  await (await caches.open(prefix+'state')).put(metaKey,new Response(storeName,{headers:{'x-edition':edition}}));
  port.postMessage({ready:true});
  for(const cacheName of await caches.keys())if(cacheName.startsWith(prefix)&&cacheName!==storeName&&cacheName!==prefix+'state')await caches.delete(cacheName);
}
self.addEventListener('message',e=>{
  const port=e.ports[0];if(!port)return;
  if(e.data==='status')e.waitUntil((async()=>{const res=await (await caches.open(prefix+'state')).match(metaKey);port.postMessage({saved:!!res && res.headers.get('x-edition')===edition});})());
  if(e.data==='save')e.waitUntil(save(port).catch(()=>port.postMessage({error:true})));
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||!slots.has(url.pathname))return;
  event.respondWith((async()=>{
    const saved=await activeCache();
    const fallback=saved&&await saved.match(new URL(slots.get(url.pathname),scope).href);
    if(!fallback)return fetch(event.request);
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),3200);
    try{const res=await fetch(event.request,{signal:controller.signal});return res.ok?res:fallback;}
    catch{return fallback;}
    finally{clearTimeout(timer);}
  })());
});
