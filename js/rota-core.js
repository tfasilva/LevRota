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
 // Matriz de distâncias uma vez só (km de rua estimados): busca rápida mesmo com 100+ paradas.
 const N=geo.length;
 const D=Array.from({length:N},()=>new Float64Array(N));
 for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){const d=haversineKm(geo[i],geo[j])*road;D[i][j]=d;D[j][i]=d;}
 const distPt=(p,i)=>haversineKm(p,geo[i])*road;
 // RNG com semente fixa: mesmo resultado a cada toque, sem depender de sorte.
 let seed=123456789;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
 const exactLimit=opts.exactLimit??12;
 const deadline=Date.now()+(opts.timeBudgetMs??(N<30?250:1200));

 // Custo de uma sequência de índices: entrada -> paradas -> saída (se houver).
 function cost(seq,entryD,exitD){
   if(!seq.length)return 0;let c=entryD[seq[0]];
   for(let i=1;i<seq.length;i++)c+=D[seq[i-1]][seq[i]];
   if(exitD)c+=exitD[seq[seq.length-1]];
   return c;
 }
 // Exato (Held-Karp) para grupo pequeno: melhor ordem garantida.
 function exactSolve(idxs,entryD,exitD){
   const n=idxs.length,size=1<<n;
   const dp=new Float64Array(size*n).fill(Infinity),par=new Int32Array(size*n).fill(-1);
   for(let i=0;i<n;i++)dp[(1<<i)*n+i]=entryD[idxs[i]];
   for(let mask=1;mask<size;mask++)for(let last=0;last<n;last++){
     if(!(mask&(1<<last)))continue;const cur=dp[mask*n+last];if(!isFinite(cur))continue;
     for(let nx=0;nx<n;nx++){if(mask&(1<<nx))continue;
       const nm=mask|(1<<nx),v=cur+D[idxs[last]][idxs[nx]];
       if(v<dp[nm*n+nx]){dp[nm*n+nx]=v;par[nm*n+nx]=last;}}
   }
   const full=size-1;let best=Infinity,bl=0;
   for(let last=0;last<n;last++){const v=dp[full*n+last]+(exitD?exitD[idxs[last]]:0);
     if(v<best){best=v;bl=last;}}
   const seq=[];let mask=full,last=bl;
   while(last>=0){seq.push(idxs[last]);const p=par[mask*n+last];mask^=(1<<last);last=p;}
   return seq.reverse();
 }
 function nnSolve(idxs,entryD,firstIdx){
   const rest=new Set(idxs);const seq=[];
   let cur=firstIdx!=null&&rest.has(firstIdx)?firstIdx:null;
   if(cur==null){let bd=Infinity;for(const i of rest)if(entryD[i]<bd){bd=entryD[i];cur=i;}}
   while(rest.size){seq.push(cur);rest.delete(cur);let bd=Infinity,nx=null;
     for(const i of rest)if(D[cur][i]<bd){bd=D[cur][i];nx=i;}cur=nx;}
   return seq;
 }
 function cheapestInsertion(idxs,entryD,exitD){
   const rest=new Set(idxs);let first=null,bd=Infinity;
   for(const i of rest)if(entryD[i]<bd){bd=entryD[i];first=i;}
   const seq=[first];rest.delete(first);
   while(rest.size){let bi=null,bpos=0,bc=Infinity;
     for(const i of rest)for(let pos=0;pos<=seq.length;pos++){
       const prev=pos===0?null:seq[pos-1],next=pos<seq.length?seq[pos]:null;
       const add=(prev==null?entryD[i]:D[prev][i])+(next==null?(exitD?exitD[i]:0):D[i][next])
         -(prev==null?(next==null?0:entryD[next]):(next==null?(exitD?exitD[prev]:0):D[prev][next]));
       if(add<bc){bc=add;bi=i;bpos=pos;}}
     seq.splice(bpos,0,bi);rest.delete(bi);}
   return seq;
 }
 // Busca local até não melhorar: 2-opt + relocar 1 parada + trocar pares.
 function localSearch(seqIn,entryD,exitD){
   const seq=seqIn.slice();const n=seq.length;if(n<2)return seq;
   const before=(pos)=>pos===0?null:seq[pos-1];
   const after=(pos)=>pos>=n-1?null:seq[pos+1];
   const legIn=(pos,idx)=>pos===0?entryD[idx]:D[seq[pos-1]][idx];
   const legOut=(pos,idx)=>pos>=n-1?(exitD?exitD[idx]:0):D[idx][seq[pos+1]];
   let improved=true,guard=0;
   while(improved&&guard++<60){improved=false;
     // 2-opt
     for(let i=0;i<n-1;i++)for(let j=i+1;j<n;j++){
       const a=seq[i],b=seq[j];
       const oldC=legIn(i,a)+legOut(j,b),newC=legIn(i,b)+legOut(j,a);
       if(newC+1e-9<oldC){let l=i,r=j;while(l<r){const t=seq[l];seq[l]=seq[r];seq[r]=t;l++;r--;}improved=true;}
     }
     // relocar uma parada / trocar pares: custo completo do candidato (sem fórmula de delta)
     const janela=n>350?20:(n>220?40:n);
     let atual=cost(seq,entryD,exitD);
     for(let i=0;i<n;i++)for(let pos=Math.max(0,i-janela);pos<Math.min(n,i+janela+1);pos++){
       if(pos===i)continue;
       const cand=seq.slice();const idx=cand.splice(i,1)[0];cand.splice(pos,0,idx);
       const c=cost(cand,entryD,exitD);
       if(c+1e-9<atual){seq.splice(0,n,...cand);atual=c;improved=true;}
     }
     for(let i=0;i<n-1;i++)for(let j=i+1;j<Math.min(n,i+janela+1);j++){
       const cand=seq.slice();const t=cand[i];cand[i]=cand[j];cand[j]=t;
       const c=cost(cand,entryD,exitD);
       if(c+1e-9<atual){seq.splice(0,n,...cand);atual=c;improved=true;}
     }
   }
   return seq;
 }
 function solveGroup(idxs,entryPt,exitPt){
   if(!idxs.length)return[];
   const entryD=geo.map((_,i)=>distPt(entryPt,i));
   const exitD=exitPt?geo.map((_,i)=>distPt(exitPt,i)):null;
   if(idxs.length<=exactLimit)return exactSolve(idxs,entryD,exitD);
   const candidates=[nnSolve(idxs,entryD)];
   if(idxs.length<=160)candidates.push(cheapestInsertion(idxs,entryD,exitD));
   // NN começando pela parada mais longe da entrada (outra forma de varrer a área)
   let far=idxs[0];for(const i of idxs)if(entryD[i]>entryD[far])far=i;
   candidates.push(nnSolve(idxs,entryD,far));
   let best=idxs.slice(),bestCost=cost(idxs,entryD,exitD); // nunca pior que a ordem atual
   for(const cand of candidates){
     const seq=localSearch(cand,entryD,exitD),c=cost(seq,entryD,exitD);
     if(c<bestCost){bestCost=c;best=seq;}
   }
   // Perturba e reotimiza (double-bridge) enquanto houver tempo: escapa de ótimo local.
   let iter=0,semMelhora=0;const limiteSemMelhora=idxs.length<=120?80:30;
   while(Date.now()<deadline&&iter++<400&&semMelhora<limiteSemMelhora){semMelhora++;
     const seq=best.slice();const n=seq.length;if(n<8)break;
     const cuts=[0,0,0].map(()=>1+Math.floor(rnd()*(n-2))).sort((a,b)=>a-b);
     if(cuts[0]===cuts[1]||cuts[1]===cuts[2])continue;
     const kicked=seq.slice(0,cuts[0]).concat(seq.slice(cuts[2]),seq.slice(cuts[1],cuts[2]),seq.slice(cuts[0],cuts[1]));
     const refined=localSearch(kicked,entryD,exitD),c=cost(refined,entryD,exitD);
     if(c+1e-9<bestCost){bestCost=c;best=refined;semMelhora=0;}
   }
   return best;
 }
 // Prioridade primeiro (alta=0, normal=1, baixa=2); dentro do grupo, melhor ordem.
 const groups=[0,1,2].map(p=>geo.map((s,i)=>i).filter(i=>(geo[i].priority??1)===p)).filter(g=>g.length);
 const solved=[];let entry=start;
 groups.forEach((g,gi)=>{
   const isLast=gi===groups.length-1;
   const seq=solveGroup(g,entry,isLast&&opts.returnToStart?start:null);
   solved.push(seq);entry=geo[seq[seq.length-1]];
 });
 // Segunda passada ligando os grupos: saída de um grupo mira a entrada do próximo.
 if(groups.length>1){
   const totalCost=()=>{
     let c=0,pt=start;
     solved.forEach((seq,gi)=>{
       const eD=geo.map((_,i)=>distPt(pt,i));
       const xPt=gi<solved.length-1?geo[solved[gi+1][0]]:(opts.returnToStart?start:null);
       c+=cost(seq,eD,xPt?geo.map((_,i)=>distPt(xPt,i)):null);
       pt=geo[seq[seq.length-1]];
     });return c;
   };
   const beforeTotal=totalCost();const backup=solved.map(s=>s.slice());
   let pt=start;
   groups.forEach((g,gi)=>{
     const xPt=gi<solved.length-1?geo[solved[gi+1][0]]:(opts.returnToStart?start:null);
     solved[gi]=solveGroup(g,pt,xPt);pt=geo[solved[gi][solved[gi].length-1]];
   });
   if(totalCost()>beforeTotal+1e-9)solved.splice(0,solved.length,...backup);
 }
 return solved.flat().map(i=>geo[i]).concat(noGeo);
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
function normCabecalho(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');}
const ALIASES_IMPORTACAO={
 rotaId:['atid','rotaid','idrota','routeid','rota'],
 sequence:['sequence','sequencia','seq','ordem','ordempacote'],
 stop:['stop','parada','stopid','numeroparada','nparada'],
 code:['spxtn','codigo','code','tracking','rastreio','etiqueta','tn','codigopacote'],
 address:['destinationaddress','endereco','address','destino','logradouro','enderecodestino'],
 bairro:['bairro','neighborhood','district'],
 city:['cidade','city','municipio'],
 zip:['zipcodepostalcode','cep','zipcode','postalcode','codigopostal'],
 lat:['latitude','lat'],lng:['longitude','lng','lon','long'],
 name:['nome','cliente','name','destinatario'],
 phone:['telefone','phone','celular','whatsapp'],
 packages:['pacotes','packages','quantidade','qtd','volumes'],
 window:['janela','horario','window','prazo'],
 note:['observacao','obs','note','complemento']};
function numeroImportacao(v){if(v==null||v==='')return null;const n=parseFloat(String(v).trim().replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:null;}
function parseImportRows(rows){
 if(!Array.isArray(rows))return null;
 let headerIdx=-1,mapa=null;
 for(let i=0;i<Math.min(rows.length,8);i++){
   const row=Array.isArray(rows[i])?rows[i]:[];const m={};
   row.forEach((celula,j)=>{const h=normCabecalho(celula);
     for(const campo of Object.keys(ALIASES_IMPORTACAO))
       if(m[campo]==null&&ALIASES_IMPORTACAO[campo].includes(h))m[campo]=j;});
   // Planilha estruturada: endereço (ou coordenadas) + pelo menos mais um campo conhecido.
   if((m.address!=null||(m.lat!=null&&m.lng!=null))&&Object.keys(m).length>=2){headerIdx=i;mapa=m;break;}
 }
 if(headerIdx<0)return null;
 const valor=(row,campo)=>mapa[campo]==null?'':String(row[mapa[campo]]??'').trim();
 const registros=[];
 for(let i=headerIdx+1;i<rows.length;i++){
   const row=Array.isArray(rows[i])?rows[i]:[];
   const destino=valor(row,'address');
   const lat=numeroImportacao(valor(row,'lat')),lng=numeroImportacao(valor(row,'lng'));
   if(!destino&&!(lat!=null&&lng!=null))continue;
   registros.push({
     rotaId:valor(row,'rotaId'),sequence:numeroImportacao(valor(row,'sequence')),
     stop:valor(row,'stop'),code:valor(row,'code'),destino,
     bairro:valor(row,'bairro'),city:valor(row,'city'),zip:valor(row,'zip'),
     lat:lat!=null&&Math.abs(lat)<=90?lat:null,lng:lng!=null&&Math.abs(lng)<=180?lng:null,
     name:valor(row,'name'),phone:valor(row,'phone'),
     packages:Math.max(1,numeroImportacao(valor(row,'packages'))||1),
     window:valor(row,'window'),note:valor(row,'note'),ordemArquivo:i});
 }
 if(!registros.length)return{paradas:[],pacotes:0,rotaId:''};
 registros.sort((a,b)=>{
   const sa=numeroImportacao(a.stop),sb=numeroImportacao(b.stop);
   if(sa!=null&&sb!=null&&sa!==sb)return sa-sb;
   const qa=a.sequence??a.ordemArquivo,qb=b.sequence??b.ordemArquivo;
   return qa-qb||a.ordemArquivo-b.ordemArquivo;});
 // Stop = parada física; cada linha é um pacote/pedido dentro dela.
 const grupos=new Map();
 registros.forEach((r,idx)=>{
   const chave=r.stop!==''?'stop:'+r.rotaId+'|'+r.stop:'linha:'+idx;
   if(!grupos.has(chave))grupos.set(chave,[]);
   grupos.get(chave).push(r);});
 const paradas=[...grupos.values()].map(grupo=>{
   const rep=grupo[0];
   const comPonto=grupo.find(r=>r.lat!=null&&r.lng!=null)||rep;
   const partesEndereco=[rep.destino,rep.bairro,rep.city,rep.zip].filter(Boolean);
   const codes=[...new Set(grupo.map(r=>r.code).filter(Boolean))];
   const enderecosPedidos=[...new Set(grupo.map(r=>r.destino).filter(Boolean))];
   const notes=[rep.note];
   if(enderecosPedidos.length>1)notes.push('Pedidos nesta parada: '+grupo.map(r=>
     (r.sequence!=null?'#'+r.sequence+' ':'')+(r.code?r.code+' — ':'')+r.destino).join(' · '));
   return{
     name:grupo.find(r=>r.name)?.name||'',
     address:partesEndereco.join(', ')||(comPonto.lat+','+comPonto.lng),
     phone:grupo.find(r=>r.phone)?.phone||'',
     packages:grupo.reduce((a,r)=>a+r.packages,0),
     code:codes[0]||'',codes,
     pedidos:grupo.map(r=>({code:r.code,sequence:r.sequence,address:r.destino,
       bairro:r.bairro,city:r.city,zip:r.zip,lat:r.lat,lng:r.lng})),
     paradaOriginal:rep.stop,sequencias:grupo.map(r=>r.sequence).filter(v=>v!=null),
     rotaId:rep.rotaId,window:grupo.find(r=>r.window)?.window||'',
     note:notes.filter(Boolean).join(' · '),lat:comPonto.lat,lng:comPonto.lng};
 });
 return{paradas,pacotes:registros.reduce((a,r)=>a+r.packages,0),
   rotaId:[...new Set(registros.map(r=>r.rotaId).filter(Boolean))].join(', ')};
}
function parseCsvRows(text){
 const s=String(text||'').replace(/^\ufeff/,'');
 const primeira=s.split(/\r?\n/).find(l=>l.trim())||'';
 const contagens={';':(primeira.match(/;/g)||[]).length,'\t':(primeira.match(/\t/g)||[]).length,',':(primeira.match(/,/g)||[]).length};
 const delim=Object.entries(contagens).sort((a,b)=>b[1]-a[1])[0][0];
 const rows=[];let row=[],campo='',aspas=false;
 for(let i=0;i<s.length;i++){const c=s[i];
   if(aspas){if(c==='"'){if(s[i+1]==='"'){campo+='"';i++;}else aspas=false;}else campo+=c;}
   else if(c==='"'&&campo==='')aspas=true;
   else if(c===delim){row.push(campo.trim());campo='';}
   else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(campo.trim());campo='';
     if(row.some(v=>v!==''))rows.push(row);row=[];}
   else campo+=c;}
 row.push(campo.trim());if(row.some(v=>v!==''))rows.push(row);
 return rows;
}
function parseImportDetalhado(text){
 const estruturado=parseImportRows(parseCsvRows(text));
 if(estruturado)return estruturado;
 const paradas=parseImport(text);
 return{paradas,pacotes:paradas.reduce((a,p)=>a+(+p.packages||1),0),rotaId:''};
}
function decodeXml(v){return String(v??'')
 .replace(/&#x([0-9a-fA-F]+);/g,(_,h)=>String.fromCodePoint(parseInt(h,16)))
 .replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(+d))
 .replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>')
 .replace(/&amp;/g,'&');}
function textoXml(xml){return decodeXml(String(xml||'').replace(/<[^>]+>/g,''));}
// Linhas do XLSX preservando a coluna de cada célula (r="E2"), texto compartilhado e inline.
function parseXlsxRows(sharedXml,sheetXml){
 const textos=[...String(sharedXml||'').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)]
   .map(m=>[...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(t=>decodeXml(t[1])).join(''));
 const rows=[];
 for(const m of String(sheetXml||'').matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)){
   const row=[];
   for(const c of m[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
     const attrs=c[1],inner=c[2]||'';
     const ref=(attrs.match(/\br="([A-Z]+)\d+"/)||[])[1];
     let col=row.length;
     if(ref){col=0;for(const ch of ref)col=col*26+(ch.charCodeAt(0)-64);col--;}
     const tipo=(attrs.match(/\bt="([^"]+)"/)||[])[1]||'';
     let val='';
     if(tipo==='inlineStr')val=[...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(t=>decodeXml(t[1])).join('');
     else{const v=(inner.match(/<v>([\s\S]*?)<\/v>/)||[])[1];
       if(v!=null)val=tipo==='s'?(textos[+v]??''):decodeXml(v);}
     while(row.length<col)row.push('');
     row[col]=val;
   }
   if(row.some(v=>String(v).trim()!==''))rows.push(row);
 }
 return rows;
}
function parseImport(text){
 const estruturado=parseImportRows(parseCsvRows(text));
 if(estruturado)return estruturado.paradas;
 const lines=String(text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);const out=[];
 for(const line of lines){
   if(/^(endere[cç]o|address|nome|cliente)\b/i.test(line)&&/[;,\t]/.test(line))continue;
   const parts=line.split(/\t|;/).map(p=>p.trim()).filter(Boolean);
   let name='',address=line,phone='',packages=1,code='';
   if(parts.length>=2){
     let ai=0,score=-1;parts.forEach((p,i)=>{const sc=(/\d/.test(p)?2:0)+(/rua|avenida|av\.|travessa|estrada|rodovia|alameda|pra[cç]a/i.test(p)?3:0)+Math.min(p.length/40,2);if(sc>score){score=sc;ai=i;}});
     address=parts[ai];
     parts.forEach((p,i)=>{if(i===ai)return;const digits=p.replace(/\D/g,'');
       if(/^\d{1,3}$/.test(p))packages=+p;
       else if(digits.length>=10&&digits.length<=13&&/^[\d\s()+-]+$/.test(p))phone=p;
       else if(/^[A-Za-z0-9-]{6,}$/.test(p)&&/\d/.test(p)&&!name)code=p;
       else if(!name)name=p;});
   }
   const coords=parseCoords(address);
   out.push({name,address,phone,packages,code,codes:code?[code]:[],pedidos:[],paradaOriginal:'',sequencias:[],rotaId:'',lat:coords?coords.lat:null,lng:coords?coords.lng:null});
 }
 return out;
}
function fmtKm(km){if(km==null||!isFinite(km))return'—';return km<1?Math.round(km*1000)+' m':km.toFixed(km<10?2:1).replace('.',',')+' km';}
function fmtMin(min){if(!isFinite(min))return'—';min=Math.round(min);if(min<60)return min+' min';return Math.floor(min/60)+'h'+String(min%60).padStart(2,'0');}
return{haversineKm,parseCoords,routeKm,optimize,summarize,parseImport,parseImportRows,parseImportDetalhado,parseCsvRows,parseXlsxRows,fmtKm,fmtMin};
});
