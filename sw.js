const edition='2fbadde694b9a6e2';
const entries=[{"path":"banna/index.html","digest":"cc13e554b8cb37b9183e56100185f4adfed6c5438f7c41608f9f9c77e871ed2c"},{"path":"beihai/index.html","digest":"7b29efc7d57034c174e3910448b6a484228c8add7a552dcc87d165f69cf0ab9a"},{"path":"index.html","digest":"ecfc2ccf968ec62cabe35e4441251b4ff0df7b7bc11fba20284bdae3769b926a"},{"path":"map/index.html","digest":"c365d4530e955149a40facded77e4efcece538e93a63961430a84b3054ebe6e1"},{"path":"map/media/banna-93bf0ff783.webp","digest":"93bf0ff78366716212463bb2a5c26ea93784f02fd0f59f38bd59c9284ed1661f"},{"path":"map/media/banna-region.webp","digest":"904853f410b2e65d7b5e78d19b7210b13141d2b521c1683cfd08a290189ee984"},{"path":"map/media/beihai-359a05422f.webp","digest":"359a05422f940956f09e06f50add19aac5c8ed6a45d81172730817a7ce1874be"},{"path":"map/media/beihai-region.webp","digest":"1e6c5fe6a939897f1ec91ab49b093c279a589405537d8a8dff8a17c5ee7e39ff"},{"path":"map/media/relief-9a3cba6d94.webp","digest":"9a3cba6d9439fcdc989b88e46a78371fedd6849c769dc9f740ea5ae99f7826c4"}];
const scope=self.registration.scope;
const prefix='family-roadbook-'+new URL(scope).pathname;
const metaKey=scope+'__offline_version';
const storeName=prefix+edition;
const slots=new Map(entries.map(e=>[new URL(e.path,scope).pathname,e.path]));
slots.set(new URL(scope).pathname,'index.html');
for(const dir of ['banna','beihai','map'])slots.set(new URL(dir+'/',scope).pathname,dir+'/index.html');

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
