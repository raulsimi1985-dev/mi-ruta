const C="mi-ruta-v117", TC="mi-ruta-calles", LC="mi-ruta-libs";
const LIBS=["https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js"];
const CORE=["./","index.html","manifest.json","icon-192.png","carta.js"];
// la versión nueva solo reemplaza a la vieja cuando bajó completa: si se cae la señal a la mitad, sigue la que tenía
self.addEventListener("install",e=>{ e.waitUntil(Promise.all([caches.open(C).then(c=>c.addAll(CORE.map(x=>new Request(x,{cache:"reload"})))), caches.open(LC).then(c=>c.addAll(LIBS).catch(()=>{}))]).then(()=>self.skipWaiting())); });
async function sinCarto(){ try{ const c=await caches.open(TC); for(const k of await c.keys()){ if(k.url.includes("cartocdn.com")){ await c.delete(k); continue; } const r=await c.match(k); if(!r||r.type==="opaque"||!r.ok) await c.delete(k); } }catch(e){} }   // se borran también los pedazos guardados con error (dejaban el mapa gris)
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k!==TC&&k!==LC).map(k=>caches.delete(k)))).then(sinCarto).then(()=>self.clients.claim())));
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
// calles del mapa: se guardan en el celular (abre rápido y sirve sin datos)
const TILE_RE=/(^|\.)tile\.openstreetmap\.org$/;
let tileN=0;
async function tile(req){
  const c=await caches.open(TC); const hit=await c.match(req.url); if(hit) return hit;
  // se pide con CORS para que el celular no cuente cada pedacito como si pesara 7 MB
  let r=null; try{ r=await fetch(new Request(req.url,{mode:"cors",credentials:"omit"})); }catch(e){ r=null; }
  if(!r||!r.ok) r=await fetch(req);
  // solo se guardan las que llegaron bien (una con error no se guarda, para no dejar el mapa gris para siempre)
  if(r && r.ok){ c.put(req.url,r.clone()); if(++tileN%200===0) trim(c); } return r;
}
async function trim(c){ try{ const ks=await c.keys(); if(ks.length>12000) for(const k of ks.slice(0,ks.length-11000)) await c.delete(k); }catch(e){} }
// herramienta del lector de QR: se guarda en el celular para que lea sin internet
async function lib(req){
  const c=await caches.open(LC); const hit=await c.match(req.url); if(hit) return hit;
  const r=await fetch(req); if(r&&(r.ok||r.type==="opaque")) c.put(req.url,r.clone()); return r;
}
self.addEventListener("fetch",e=>{
  const req=e.request, u=new URL(req.url);
  if(req.method==="GET" && TILE_RE.test(u.hostname)){ e.respondWith(tile(req).catch(()=>Response.error())); return; }
  if(req.method==="GET" && LIBS.includes(req.url)){ e.respondWith(lib(req).catch(()=>Response.error())); return; }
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

// Al tocar un aviso de "cliente cerca", abrir la app
self.addEventListener("notificationclick",e=>{ e.notification.close(); e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(cs=>{ for(const c of cs){ if("focus" in c) return c.focus(); } return self.clients.openWindow("./"); })); });
