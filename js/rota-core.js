(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.RotaCore=api;})(typeof self!=='undefined'?self:this,function(){
'use strict';
const rad=d=>d*Math.PI/180;
function haversineKm(a,b){if(!a||!b||!isFinite(a.lat)||!isFinite(b.lat))return null;const R=6371,dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));}
function parseCoords(text){if(!text)return null;const s=String(text);let m=s.match(/@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/)||s.match(/^\s*(-?\d{1,3}[.,]\d+)\s*[,;]\s*(-?\d{1,3}[.,]\d+)\s*$/);if(!m)return null;const lat=parseFloat(m[1].replace(',','.')),lng=parseFloat(m[2].replace(',','.'));return Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null;}
function routeKm(points,roadFactor){let total=0,legs=[];for(let i=1;i<points.length;i++){const d=haversineKm(points[i-1],points[i]);const km=d==null?null:d*(roadFactor||1.3);legs.push(km);if(km!=null)total+=km;}return{total,legs};}
function optimize(start,stops,opts){
 opts=opts||{};const road=opts.roadFactor||1.3;
 const geo=stops.filter(s=>isFinite(s.lat)&&isFinite(s.lng));
 const noGeo=stops.filter(s=>!(isFinite(s.lat)&&isFinite(s.lng)));
 if(!start||!isFinite(start.lat)||geo.length<2)return stops.slice();
 // Priority groups first (alta=0, normal=1, baixa=2), NN inside each, then 2-opt per group with fixed entry.
 const groups=[0,1,2].map(p=>geo.filter(s=>(s.priority??1)===p));
 let entry=start;const ordered=[];
 for(const group of groups){
   if(!group.length)continue;
   const rest=group.slice();const seq=[];let cur=entry;
   while(rest.length){let bi=0,bd=Infinity;rest.forEach((s,i)=>{const d=haversineKm(cur,s);if(d<bd){bd=d;bi=i;}});cur=rest.splice(bi,1)[0];seq.push(cur);}
   // 2-opt (bounded: full for <=160, windowed above to stay fluid up to 500)
   const dist=(a,b)=>haversineKm(a,b)*road;
   let improved=true,passes=0;
   while(improved&&passes<8){improved=false;passes++;
     for(let i=0;i<seq.length-1;i++){
       const prev=i===0?entry:seq[i-1];
       const jMax=seq.length>160?Math.min(seq.length,i+60):seq.length;
       for(let j=i+1;j<jMax;j++){
         const next=j+1<seq.length?seq[j+1]:null;
         const before=dist(prev,seq[i])+(next?dist(seq[j],next):0);
         const after=dist(prev,seq[j])+(next?dist(seq[i],next):0);
         if(after+1e-9<before){const seg=seq.slice(i,j+1).reverse();seq.splice(i,seg.length,...seg);improved=true;}
       }
     }
   }
   ordered.push(...seq);entry=seq[seq.length-1];
 }
 return ordered.concat(noGeo);
}
function summarize(start,stops,settings,now){
 settings=settings||{};const road=settings.roadFactor||1.3,speed=settings.speedKmh||28,stopMin=settings.stopMinutes??3;
 const pts=[];if(start&&isFinite(start.lat))pts.push(start);
 const geoStops=stops.filter(s=>isFinite(s.lat)&&isFinite(s.lng));
 pts.push(...geoStops);
 if(settings.returnToStart&&start&&isFinite(start.lat)&&geoStops.length)pts.push(start);
 const {total,legs}=routeKm(pts,road);
 let doneKm=0,remainingKm=0;
 // legs[i] leads into geoStops[i] (when start present); last leg may be return.
 geoStops.forEach((s,i)=>{const leg=legs[start&&isFinite(start.lat)?i:i-1];if(leg==null)return;if(s.status==='entregue'||s.status==='falhou')doneKm+=leg;else remainingKm+=leg;});
 if(settings.returnToStart&&legs.length>geoStops.length&&geoStops.every(s=>s.status!=='pendente'))doneKm+=legs[legs.length-1]||0;
 else if(settings.returnToStart&&legs.length>geoStops.length)remainingKm+=legs[legs.length-1]||0;
 const pending=stops.filter(s=>s.status==='pendente').length;
 const driveMin=remainingKm/speed*60;
 const remainMin=driveMin+pending*stopMin;
 const eta=new Date((now||Date.now())+remainMin*60000);
 return{totalKm:total,doneKm,remainingKm,pending,done:stops.length-pending,totalStops:stops.length,remainMin,eta,legs,
   packages:stops.reduce((a,s)=>a+(+s.packages||1),0),
   packagesDone:stops.filter(s=>s.status==='entregue').reduce((a,s)=>a+(+s.packages||1),0)};
}
function parseImport(text){
 const lines=String(text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);const out=[];
 for(const line of lines){
   if(/^(endere[cç]o|address|nome|cliente)\b/i.test(line)&&/[;,\t]/.test(line))continue;
   const parts=line.split(/\t|;/).map(p=>p.trim()).filter(Boolean);
   let name='',address=line,phone='',packages=1,code='';
   if(parts.length>=2){
     // Heuristic: longest part with a number/street word is the address.
     let ai=0,score=-1;parts.forEach((p,i)=>{const sc=(/\d/.test(p)?2:0)+(/rua|avenida|av\.|travessa|estrada|rodovia|alameda|pra[cç]a/i.test(p)?3:0)+Math.min(p.length/40,2);if(sc>score){score=sc;ai=i;}});
     address=parts[ai];
     parts.forEach((p,i)=>{if(i===ai)return;const digits=p.replace(/\D/g,'');
       if(/^\d{1,3}$/.test(p))packages=+p;
       else if(digits.length>=10&&digits.length<=13&&/^[\d\s()+-]+$/.test(p))phone=p;
       else if(/^[A-Za-z0-9-]{6,}$/.test(p)&&/\d/.test(p)&&!name)code=p;
       else if(!name)name=p;});
   }
   const coords=parseCoords(address);
   out.push({name,address,phone,packages,code,lat:coords?coords.lat:null,lng:coords?coords.lng:null});
 }
 return out;
}
function fmtKm(km){if(km==null||!isFinite(km))return'—';return km<1?Math.round(km*1000)+' m':km.toFixed(km<10?2:1).replace('.',',')+' km';}
function fmtMin(min){if(!isFinite(min))return'—';min=Math.round(min);if(min<60)return min+' min';return Math.floor(min/60)+'h'+String(min%60).padStart(2,'0');}
return{haversineKm,parseCoords,routeKm,optimize,summarize,parseImport,fmtKm,fmtMin};
});
