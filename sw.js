const C="mi-ruta-v33";
const CORE=["./","index.html","manifest.json","icon-192.png","carta.js"];
self.addEventListener("install",e=>{ self.skipWaiting(); e.waitUntil(caches.open(C).then(c=>c.addAll(CORE).catch(()=>{}))); });
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Abre de una con lo guardado en el celular (sin esperar internet) y por detrás busca la versión nueva.
// Si la encuentra, la guarda y le avisa a la app para que muestre "Hay una versión nueva".
async function refresh(req, key){
  try{
    const r=await fetch(req,{cache:"no-cache"}); if(!r||!r.ok) return null;
    const c=await caches.open(C), old=await c.match(key,{ignoreSearch:true});
    const txtNew=await r.clone().text(), txtOld=old?await old.clone().text():null;
    await c.put(key,r.clone());
    if(old && txtOld!==txtNew){ const cl=await self.clients.matchAll({type:"window"}); cl.forEach(w=>w.postMessage({type:"mrd-update"})); }
    return r;
  }catch(e){ return null; }
}
function withTimeout(p,ms){ return Promise.race([p,new Promise(res=>setTimeout(()=>res(null),ms))]); }
self.addEventListener("fetch",e=>{
  const req=e.request, u=new URL(req.url);
  if(req.method!=="GET"||u.origin!==location.origin) return;
  const isPage=req.mode==="navigate"||/\/(index\.html)?$/.test(u.pathname);
  const key=isPage?"index.html":req;
  e.respondWith((async()=>{
    const cached=await caches.match(key,{ignoreSearch:true});
    const upd=refresh(isPage?new Request("index.html"):req, key);
    if(cached){ e.waitUntil(upd); return cached; }
    const r=await withTimeout(upd,8000); if(r) return r;
    return (await caches.match(key,{ignoreSearch:true}))||fetch(req);
  })());
});
