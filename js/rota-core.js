(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.RotaCore=api;})(typeof self!=='undefined'?self:this,function(){
'use strict';
const rad=d=>d*Math.PI/180;
// Versao do otimizador: rota salva otimizada por versao antiga nao
// conta como otimizada pela nova (prints 30/12 10:39: ordem identica
// depois da atualizacao, porque o "ja otimizada" salvo nao tinha
// versao e o botao seguia bloqueado). Subir a cada mudanca de custo.
const VERSAO_OTIMIZADOR=4;
// Ponto de verdade: número finito. lat/lng null NÃO é ponto — isFinite(null)
// é true (null vira 0) e a partida sem localização virava a coordenada 0,0,
// gerando milhares de km (print de 28/12: 8.272,5 km que faltam).
function pontoValido(p){return !!p&&typeof p.lat==='number'&&typeof p.lng==='number'
 &&isFinite(p.lat)&&isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180
 &&!(p.lat===0&&p.lng===0);}
function haversineKm(a,b){if(!pontoValido(a)||!pontoValido(b))return null;const R=6371,dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));}
// Localizacao correta, sem mandar ninguem para o lugar errado (28/12):
// o LevRota e do Brasil. Ponto fora do Brasil nao entra como ponto (vira
// sem ponto e o endereco e localizado/conferido); latitude/longitude
// trocadas na planilha sao corrigidas quando a troca cai no Brasil.
function corrigirPonto(lat,lng){
 if(typeof lat!=='number'||typeof lng!=='number'||!isFinite(lat)||!isFinite(lng))return null;
 const noBrasil=(la,lo)=>la>=-34&&la<=6&&lo>=-74&&lo<=-32&&!(la===0&&lo===0);
 if(noBrasil(lat,lng))return{lat,lng};
 if(noBrasil(lng,lat))return{lat:lng,lng:lat};
 return null;}
function parseCoords(text){if(!text)return null;const s=String(text);let m=s.match(/@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/)||s.match(/^\s*(-?\d{1,3}[.,]\d+)\s*[,;]\s*(-?\d{1,3}[.,]\d+)\s*$/);if(!m)return null;const lat=parseFloat(m[1].replace(',','.')),lng=parseFloat(m[2].replace(',','.'));return corrigirPonto(lat,lng);}
// Janela de horario da parada ("08:00-12:00", "8h as 12h", "ate 12:00").
// Sem janela legivel, null: a otimizacao nao inventa horario.
function janelaMinutos(window){
 const s=String(window||'').toLowerCase();if(!s.trim())return null;
 const tempos=[...s.matchAll(/(\d{1,2})(?::|h)(\d{2})?/g)]
   .map(m=>{const h=+m[1],min=+(m[2]||0);return h<=23&&min<=59?h*60+min:null;})
   .filter(v=>v!=null);
 if(!tempos.length)return null;
 if(/at[eé]|antes/.test(s)&&tempos.length===1)return{inicio:null,fim:tempos[0]};
 if(tempos.length>=2)return{inicio:Math.min(tempos[0],tempos[1]),fim:Math.max(tempos[0],tempos[1])};
 return{inicio:tempos[0],fim:null};}
// Pesquisa/navegacao no mapa e POR ENDERECO (pedido dele 28/12 17:25):
// a coordenada da planilha as vezes nao bate com o endereco e manda o
// motorista para o lugar errado. Maps/Waze recebem o endereco
// completo para pesquisar; coordenada so quando nao ha endereco.
function enderecoBusca(p,cidadePadrao){
 if(!p)return '';
 const base=String(p.enderecoBase||'').trim();
 let partes;
 if(base)partes=[base,p.bairro,p.cidade||cidadePadrao,p.cep];
 else{
  const end=String(p.address||'').trim();
  partes=[end];
  const cidade=p.cidade||cidadePadrao;
  if(end&&cidade&&!end.toLowerCase().includes(String(cidade).toLowerCase()))partes.push(cidade);
  if(p.cep&&!end.includes(p.cep))partes.push(p.cep);
 }
 const texto=partes.map(x=>String(x||'').trim()).filter(Boolean).join(', ');
 if(texto)return texto+', Brasil';
 return pontoValido(p)?p.lat+','+p.lng:'';
}
// Analise do arquivo (pedido dele 28/12 17:26): conferir se o endereco
// bate com a localizacao do arquivo; se nao bater, considerar o
// ENDERECO. Divergencia maior que 1 km = nao bate (centroide de rua
// pode ficar a algumas quadras da casa sem estar errado).
function decidirPontoEndereco(pontoArquivo,pontoEndereco){
 if(!pontoValido(pontoEndereco))return{ponto:pontoArquivo,corrigiu:false,distanciaKm:null};
 if(!pontoValido(pontoArquivo))return{ponto:pontoEndereco,corrigiu:true,distanciaKm:null};
 const d=haversineKm(pontoArquivo,pontoEndereco);
 return d>1?{ponto:pontoEndereco,corrigiu:true,distanciaKm:d}
           :{ponto:pontoArquivo,corrigiu:false,distanciaKm:d};
}
// Deslocamento por ruas, nao em linha reta (prints 30/12, 77 paradas):
// em linha reta, atravessar a quadra na diagonal para a rua paralela
// parece curto e pular a parada que esta no caminho sai quase de graca;
// depois o contorno para voltar atras e grande. Na grade de quadras o
// caminho e em L: seguir em frente na rua entregando o que esta no
// caminho (e dar a volta na quadra) costuma ser menor que pular e
// voltar. O custo usa a distancia de quadra (Manhattan nos eixos das
// ruas) misturada com a linha reta, para avenida diagonal nao ser
// punida como se fosse grade: eixo reto ~1,07x, diagonal ~1,39x a
// linha reta (antes: 1,30x para tudo, diagonal subestimada).
function coordsKm(points){
 const validos=(points||[]).filter(pontoValido);
 if(!validos.length)return{x:new Float64Array(0),y:new Float64Array(0),lat0:0,lng0:0};
 const lat0=validos.reduce((a,p)=>a+p.lat,0)/validos.length;
 const lng0=validos.reduce((a,p)=>a+p.lng,0)/validos.length;
 const kx=111.32*Math.cos(rad(lat0)),ky=110.57;
 const x=new Float64Array(points.length),y=new Float64Array(points.length);
 points.forEach((p,i)=>{if(pontoValido(p)){x[i]=(p.lng-lng0)*kx;y[i]=(p.lat-lat0)*ky;}});
 return{x,y,lat0,lng0,kx,ky};
}
// Eixos das ruas do bairro: pares de paradas da mesma rua apontam o
// sentido da rua; a media circular (modulo 90 graus, rua e
// perpendicular contam igual) da a rotacao da grade. Sem rua
// identificada suficiente, grade norte/leste.
function anguloGrade(stops,x,y){
 const porRua=new Map();
 (stops||[]).forEach((stop,i)=>{const rua=infoRua(stop).rua;
   if(!rua)return;if(!porRua.has(rua))porRua.set(rua,[]);porRua.get(rua).push(i);});
 let somaC=0,somaS=0,pesoTotal=0;
 for(const idxs of porRua.values()){
   if(idxs.length<2)continue;
   for(let a=0;a<idxs.length;a++)for(let b=a+1;b<idxs.length;b++){
     const dx=x[idxs[b]]-x[idxs[a]],dy=y[idxs[b]]-y[idxs[a]];
     const d=Math.hypot(dx,dy);if(d<0.03||d>0.8)continue;
     const ang4=4*Math.atan2(dy,dx);
     somaC+=d*Math.cos(ang4);somaS+=d*Math.sin(ang4);pesoTotal+=d;
   }
 }
 if(pesoTotal<0.3)return 0;
 let theta=Math.atan2(somaS,somaC)/4;
 while(theta<0)theta+=Math.PI/2;while(theta>=Math.PI/2)theta-=Math.PI/2;
 return theta;
}
function distanciaQuadras(dx,dy,theta,roadFactor){
 const c=Math.cos(theta||0),sn=Math.sin(theta||0);
 const u=Math.abs(dx*c+dy*sn),v=Math.abs(-dx*sn+dy*c);
 const base=0.78*(u+v)+0.286*Math.hypot(dx,dy);
 return base*((roadFactor||1.3)/1.3);
}
function distanciaRuaKm(a,b,roadFactor,theta){
 if(!pontoValido(a)||!pontoValido(b))return null;
 const lat0=(a.lat+b.lat)/2,kx=111.32*Math.cos(rad(lat0)),ky=110.57;
 return distanciaQuadras((b.lng-a.lng)*kx,(b.lat-a.lat)*ky,theta||0,roadFactor);
}
function routeKm(points,roadFactor){
 const{x,y}=coordsKm(points);
 const theta=anguloGrade(points,x,y);
 let total=0,legs=[];
 for(let i=1;i<points.length;i++){
   const km=(!pontoValido(points[i-1])||!pontoValido(points[i]))?null
     :distanciaQuadras(x[i]-x[i-1],y[i]-y[i-1],theta,roadFactor);
   legs.push(km);if(km!=null)total+=km;}
 return{total,legs};}
// Rua e número da casa a partir do endereço: é o que permite enxergar
// "voltei para a mesma rua" — distância sozinha não enxerga isso.
function infoRua(stop){
 const bruto=String((stop&&(stop.enderecoBase||stop.address))||'');
 const norm=bruto.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
 let rua='',numero=null;
 const virgula=norm.indexOf(',');
 if(virgula>=0){
   rua=norm.slice(0,virgula).trim();
   const m=norm.slice(virgula+1).match(/\d+/);if(m)numero=+m[0];
 }else{
   const numeros=[...norm.matchAll(/\d+/g)];
   if(numeros.length){const ultimo=numeros[numeros.length-1];numero=+ultimo[0];rua=norm.slice(0,ultimo.index).trim();}
   else rua=norm;
 }
 rua=rua.replace(/^(av|avenida)\.?\s+/,'avenida ').replace(/^(r|rua)\.?\s+/,'rua ')
   .replace(/^(trav|travessa)\.?\s+/,'travessa ').replace(/^(rod|rodovia)\.?\s+/,'rodovia ')
   .replace(/^(estr|estrada)\.?\s+/,'estrada ').replace(/^(al|alameda)\.?\s+/,'alameda ')
   .replace(/[.,;]+$/,'').trim();
 if(!rua||/^[-0-9.\s]+$/.test(rua))rua='';
 return{rua,numero};
}
// Agrupa paradas da mesma rua que estão perto uma da outra (trecho da rua).
// Mesmo nome longe (outro trecho/bairro) é grupo separado: voltar lá não é
// vai-e-volta, é outro pedaço da cidade. Sem rua identificada, grupo próprio.
function clustersRua(stops){
 const infos=stops.map(infoRua);
 const pai=stops.map((_,i)=>i);
 const raiz=i=>pai[i]===i?i:(pai[i]=raiz(pai[i]));
 for(let i=0;i<stops.length;i++)for(let j=i+1;j<stops.length;j++){
   if(!infos[i].rua||infos[i].rua!==infos[j].rua)continue;
   const d=haversineKm(stops[i],stops[j]);
   if(d!=null&&d<=0.3)pai[raiz(i)]=raiz(j); // trecho: mesma rua a ate 300 m
 }
 return{infos,cluster:stops.map((s,i)=>infos[i].rua?raiz(i):100000+i)};
}
// Leitura da ordem para mostrar ao usuário: km e quantas vezes a rota
// sai de uma rua e depois volta para ela.
function analisarOrdem(start,stops,opts){
 opts=opts||{};const road=opts.roadFactor||1.3;
 const geo=(stops||[]).filter(pontoValido);
 const pts=[];if(pontoValido(start))pts.push(start);pts.push(...geo);
 if(opts.returnToStart&&pontoValido(start)&&geo.length)pts.push(start);
 const{cluster}=clustersRua(geo);
 const legsKm=routeKm(pts,road).legs;
 let revisitas=0,acumulado=0;const vistas=new Set(),saida=new Map();let anterior=-1;
 geo.forEach((s,i)=>{const c=cluster[i];
   acumulado+=legsKm[pontoValido(start)?i:i-1]||0;
   if(c!==anterior){
     if(anterior>=0)saida.set(anterior,acumulado);
     if(vistas.has(c)&&acumulado-(saida.get(c)??acumulado)>0.45)revisitas++;
     vistas.add(c);anterior=c;}});
 const{x,y}=coordsKm(geo);let retornos=0;
 const seqPts=[];if(pontoValido(start))seqPts.push(null);geo.forEach((s,i)=>seqPts.push(i));
 for(let i=2;i<seqPts.length;i++){
   const a=seqPts[i-2],b=seqPts[i-1],c=seqPts[i];
   if(a==null||b==null||c==null)continue;
   const ax=x[b]-x[a],ay=y[b]-y[a],bx=x[c]-x[b],by=y[c]-y[b];
   const la=Math.hypot(ax,ay),lb=Math.hypot(bx,by);
   if(la>0.04&&lb>0.04&&(ax*bx+ay*by)/(la*lb)<-0.45)retornos++;}
 // Cruzamentos da propria rota: trecho que cruza trecho anterior
 // (nao vizinho) e vai-e-volta desenhado no mapa.
 let cruzamentos=0;
 const seg=(i)=>[x[i],y[i],x[i+1],y[i+1]];
 const orient=(ax,ay,bx,by,cx,cy)=>(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
 for(let i=0;i+1<geo.length;i++)for(let j=i+2;j+1<geo.length;j++){
   const[a,b,c,d]=seg(i),[e,f,g,h]=seg(j);
   const o1=orient(a,b,c,d,e,f),o2=orient(a,b,c,d,g,h),
         o3=orient(e,f,g,h,a,b),o4=orient(e,f,g,h,c,d);
   if(((o1>0)!==(o2>0))&&((o3>0)!==(o4>0))&&o1&&o2&&o3&&o4)cruzamentos++;}
 return{km:routeKm(pts,road).total,revisitasRua:revisitas,retornos,cruzamentos,paradas:geo.length};
}
// Aceitar a ordem nova da reotimizacao pelo custo composto (30/12
// 11:10: "ja e a melhor" com 11 retornos e 5 cruzamentos). Retorno,
// volta a rua e cruzamento custam tempo de manobra/procura: valem
// km equivalentes no aceite, entao trocar ate 350 m de km por varios
// retornos/cruzamentos a menos vale. Piora de km acima disso, ou
// ganho composto nenhum, mantem a ordem atual.
function decidirAceitarOtimizacao(antes,depois){
 const voltas=a=>(a.revisitasRua||0)+(a.retornos||0)+(a.cruzamentos||0);
 const ganhoKm=antes.km-depois.km,ganhoVoltas=voltas(antes)-voltas(depois);
 const ganhoComposto=ganhoKm
   +0.15*((antes.revisitasRua||0)-(depois.revisitasRua||0))
   +0.35*((antes.retornos||0)-(depois.retornos||0))
   +0.22*((antes.cruzamentos||0)-(depois.cruzamentos||0));
 const aceitar=ganhoComposto>0.02&&ganhoKm>=-0.35;
 return{aceitar,melhorou:aceitar,ganhoKm,ganhoVoltas,ganhoComposto};
}
function optimize(start,stops,opts){
 opts=opts||{};const road=opts.roadFactor||1.3;
 const geo=stops.filter(pontoValido);
 const noGeo=stops.filter(s=>!pontoValido(s));
 if(!pontoValido(start)||geo.length<2)return stops.slice();
 // Matriz de distâncias uma vez só (km de rua estimados): busca rápida mesmo com 100+ paradas.
 const N=geo.length;
 const{x:GX,y:GY,lat0:GLAT,lng0:GLNG,kx:GKX,ky:GKY}=coordsKm(geo);
 const theta=anguloGrade(geo,GX,GY);
 const D=Array.from({length:N},()=>new Float64Array(N));
 const DX=Array.from({length:N},()=>new Float64Array(N));
 const DY=Array.from({length:N},()=>new Float64Array(N));
 for(let i=0;i<N;i++)for(let j=0;j<N;j++){if(i===j)continue;
   DX[i][j]=GX[j]-GX[i];DY[i][j]=GY[j]-GY[i];
   D[i][j]=distanciaQuadras(DX[i][j],DY[i][j],theta,road);}
 const distPt=(p,i)=>distanciaQuadras(GX[i]-(p.lng-GLNG)*GKX,GY[i]-(p.lat-GLAT)*GKY,theta,road);
 const UX=Array.from({length:N},()=>new Float64Array(N));
 const UY=Array.from({length:N},()=>new Float64Array(N));
 const EU=Array.from({length:N},()=>new Float64Array(N));
 for(let i=0;i<N;i++)for(let j=0;j<N;j++){const d=Math.hypot(DX[i][j],DY[i][j]);
   EU[i][j]=d;if(d>0){UX[i][j]=DX[i][j]/d;UY[i][j]=DY[i][j]/d;}}
 // RNG com semente fixa: mesmo resultado a cada toque, sem depender de sorte.
 let seed=123456789;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
 const exactLimit=opts.exactLimit??12;
 const inicioBusca=Date.now();
 const orcamentoMs=opts.timeBudgetMs??(N<30?400:(N<=160?4500:6000));
 const deadline=inicioBusca+orcamentoMs; // busca forte (30/12 11:10): 1,5 s nao escapava do otimo local de 77 paradas
 let limiteBusca=deadline; // teto da fase atual (construcoes x perturbacoes)
 // Inteligência de rua: voltar a um trecho de rua já entregue e inverter o
 // sentido dos números custam tempo (manobra, procura, vai-e-volta) mesmo
 // quando o km em linha reta parece curto. Entram no custo como km
 // equivalentes, então a busca troca um pouco de km por não voltar.
 const{infos,cluster:clusterBruto}=clustersRua(geo);
 // Ids compactos de trecho + carimbo de visita: penalidade sem alocar
 // Set a cada candidato (a busca avalia milhares de ordens no celular).
 const mapaCluster=new Map();const cluster=clusterBruto.map(c=>{
   if(!mapaCluster.has(c))mapaCluster.set(c,mapaCluster.size);return mapaCluster.get(c);});
 const vistoTrecho=new Int32Array(mapaCluster.size);let geracaoTrecho=0;
 const saidaTrecho=new Float64Array(mapaCluster.size);
 const janelas=geo.map(s=>janelaMinutos(s.window));
 const temJanela=janelas.some(Boolean);
 const inicioMin=opts.inicioEm?(()=>{const d=new Date(opts.inicioEm);return d.getHours()*60+d.getMinutes();})():null;
 const velocidadeKmh=opts.velocidadeKmh||28,paradaMin=opts.paradaMin??2;
 // Custo composto (30/12 11:10): retorno/cruzamento/volta a rua
 // custam tempo alem do km (manobra, procura, contorno). Pesos em
 // km equivalentes pelo tempo: retorno ~40 s, cruzamento ~25 s,
 // volta longa a rua ~30 s a 28 km/h. Fracos demais (0,10/0,12 e
 // cruzamento fora do custo) deixavam 11 retornos e 5 cruzamentos
 // como "melhor rota". O teto de piora de km no aceite (350 m)
 // impede a busca de trocar km demais por isso.
 const pesoRevisita=opts.streetRevisitKm??0.12; // forte demais distorce o km (cenario denso: +1 km)
 const pesoInversao=opts.streetReversalKm??0.06;
 const pesoRetorno=opts.streetReturnKm??0.70; // x(-cos-0,45): retorno cheio ~0,50
 const pesoCruzamento=opts.crossingKm??0.22;

 // Custo de uma sequência de índices: entrada -> paradas -> saída (se houver).
 function costKm(seq,entryD,exitD){
   if(!seq.length)return 0;let c=entryD[seq[0]];
   for(let i=1;i<seq.length;i++)c+=D[seq[i-1]][seq[i]];
   if(exitD)c+=exitD[seq[seq.length-1]];
   return c;
 }
 function penalidades(seq,entryD){
   let pen=0,acumulado=0;geracaoTrecho++;let anterior=-1;
   for(let pos=0;pos<seq.length;pos++){
     const c=cluster[seq[pos]];
     acumulado+=pos===0?(entryD?entryD[seq[0]]:0):D[seq[pos-1]][seq[pos]];
     if(c!==anterior){
       if(anterior>=0)saidaTrecho[anterior]=acumulado;
       // Volta longa ao trecho ja entregue (setor passado, faixa que
       // cruza de novo depois de rodar): paga. Cruzar a rua vizinha
       // na grade, entregando no caminho, nao e vai-e-volta.
       if(vistoTrecho[c]===geracaoTrecho&&acumulado-saidaTrecho[c]>0.45)pen+=pesoRevisita;
       vistoTrecho[c]=geracaoTrecho;anterior=c;}
     if(pos>=2){
       // Seguir em frente e barato; inverter o sentido do deslocamento
       // (voltar para tras/contornar para parada pulada) custa alem do
       // km: manobra e procura de novo. Curva de 90 graus, normal na
       // grade, nao paga nada.
       const a=seq[pos-2],b=seq[pos-1],d=seq[pos];
       if(EU[a][b]>0.04&&EU[b][d]>0.04){
         const cos=UX[a][b]*UX[b][d]+UY[a][b]*UY[b][d];
         if(cos<-0.45)pen+=pesoRetorno*(-cos-0.45);}
     }
     if(pos>=2&&cluster[seq[pos-2]]===c&&cluster[seq[pos-1]]===c){
       const a=infos[seq[pos-2]].numero,b=infos[seq[pos-1]].numero,d=infos[seq[pos]].numero;
       if(a!=null&&b!=null&&d!=null&&(b-a)*(d-b)<0&&Math.abs(b-a)>=5&&Math.abs(d-b)>=5)
         pen+=pesoInversao;
     }
   }
   // Janela de horario: atrasar custa caro, esperar um pouco custa
   // pouco — a ordem respeita o horario sem cruzar a cidade a toa.
   if(temJanela&&inicioMin!=null&&entryD&&seq.length){
     let tempo=inicioMin+entryD[seq[0]]/velocidadeKmh*60;
     for(let pos=0;pos<seq.length;pos++){
       const j=janelas[seq[pos]];
       if(j){
         if(j.fim!=null&&tempo>j.fim)pen+=(tempo-j.fim)*1.5; // perder a janela = voltar depois
         if(j.inicio!=null&&tempo<j.inicio){pen+=(j.inicio-tempo)*0.02;tempo=j.inicio;}
       }
       tempo+=paradaMin;
       if(pos<seq.length-1)tempo+=D[seq[pos]][seq[pos+1]]/velocidadeKmh*60;
     }
   }
   return pen;
 }
 function cost(seq,entryD,exitD){return costKm(seq,entryD,exitD)+penalidades(seq,entryD);}

 // Partes do custo composto separadas para a busca por delta:
 // avaliar cada movimento pelo custo inteiro (com cruzamento
 // O(n^2)) era o que limitava a busca a poucas construcoes e quase
 // nenhuma perturbacao em 77 paradas.
 function revisitaPen(seq,entryD){
   let pen=0,acumulado=0;geracaoTrecho++;let anterior=-1;
   for(let pos=0;pos<seq.length;pos++){
     const c=cluster[seq[pos]];
     acumulado+=pos===0?(entryD?entryD[seq[0]]:0):D[seq[pos-1]][seq[pos]];
     if(c!==anterior){
       if(anterior>=0)saidaTrecho[anterior]=acumulado;
       if(vistoTrecho[c]===geracaoTrecho&&acumulado-saidaTrecho[c]>0.45)pen+=pesoRevisita;
       vistoTrecho[c]=geracaoTrecho;anterior=c;}
   }
   return pen;
 }
 function triplePen(a,b,c){
   let pen=0;
   if(EU[a][b]>0.04&&EU[b][c]>0.04){
     const cos=UX[a][b]*UX[b][c]+UY[a][b]*UY[b][c];
     if(cos<-0.45)pen+=pesoRetorno*(-cos-0.45);}
   if(cluster[a]===cluster[b]&&cluster[b]===cluster[c]){
     const na=infos[a].numero,nb=infos[b].numero,nc=infos[c].numero;
     if(na!=null&&nb!=null&&nc!=null&&(nb-na)*(nc-nb)<0
        &&Math.abs(nb-na)>=5&&Math.abs(nc-nb)>=5)pen+=pesoInversao;}
   return pen;
 }
 function cruzamSeg(a,b,c,d){
   const orient=(ax,ay,bx,by,cx,cy)=>(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
   const o1=orient(GX[a],GY[a],GX[b],GY[b],GX[c],GY[c]);
   const o2=orient(GX[a],GY[a],GX[b],GY[b],GX[d],GY[d]);
   const o3=orient(GX[c],GY[c],GX[d],GY[d],GX[a],GY[a]);
   const o4=orient(GX[c],GY[c],GX[d],GY[d],GX[b],GY[b]);
   return ((o1>0)!==(o2>0))&&((o3>0)!==(o4>0))&&o1&&o2&&o3&&o4;
 }
 function cruzamentosSeq(seq){
   let total=0;
   for(let i=0;i+1<seq.length;i++)for(let j=i+2;j+1<seq.length;j++)
     if(cruzamSeg(seq[i],seq[i+1],seq[j],seq[j+1]))total++;
   return total;
 }
 // Objetivo da busca forte: km + volta a rua + retorno + inversao
 // + cruzamento (janela de horario fica no caminho antigo, que
 // julga pelo custo completo com janela).
 function objetivo(seq,entryD,exitD){
   let pen=revisitaPen(seq,entryD)+pesoCruzamento*cruzamentosSeq(seq);
   for(let pos=1;pos+1<seq.length;pos++)pen+=triplePen(seq[pos-1],seq[pos],seq[pos+1]);
   return costKm(seq,entryD,exitD)+pen;
 }
 // Metricas da ordem no mesmo criterio do aceite no app: a busca
 // nao devolve ordem que o decidirAceitarOtimizacao recusaria.
 function metricasSeq(seq,entryD,exitD){
   let revisitas=0,acumulado=0;geracaoTrecho++;let anterior=-1;
   seq.forEach((v,pos)=>{const c=cluster[v];
     acumulado+=pos===0?entryD[v]:D[seq[pos-1]][v];
     if(c!==anterior){if(anterior>=0)saidaTrecho[anterior]=acumulado;
       if(vistoTrecho[c]===geracaoTrecho&&acumulado-saidaTrecho[c]>0.45)revisitas++;
       vistoTrecho[c]=geracaoTrecho;anterior=c;}});
   let retornos=0;
   for(let pos=2;pos<seq.length;pos++){const a=seq[pos-2],b=seq[pos-1],c=seq[pos];
     if(EU[a][b]>0.04&&EU[b][c]>0.04
        &&UX[a][b]*UX[b][c]+UY[a][b]*UY[b][c]<-0.45)retornos++;}
   return{km:costKm(seq,entryD,exitD),revisitasRua:revisitas,retornos,
     cruzamentos:cruzamentosSeq(seq)};
 }
 function costTotal(seq,entryD,exitD){
   return temJanela?cost(seq,entryD,exitD)+pesoCruzamento*cruzamentosSeq(seq)
     :objetivo(seq,entryD,exitD);
 }
 // Delta de um movimento sem recalcular tudo: km pelas arestas que
 // mudam, retorno/inversao pelos centros que mudam, volta a rua
 // recomputada (O(n) barato) e cruzamento so pelos trechos que
 // entram/saem contra o resto da rota.
 function deltaObjetivo(seq,nova,entryD,exitD,revisitaAtual){
   const n=seq.length;let delta=0;
   const aresta=(arr,i)=>i<0?entryD[arr[0]]
     :(i>=n-1?(exitD?exitD[arr[n-1]]:0):D[arr[i]][arr[i+1]]);
   // Arestas que mudam de verdade (par nao ordenado): no 2-opt o
   // miolo invertido tem os mesmos trechos, so as pontas mudam.
   const removidas=[],adicionadas=[];
   for(let i=-1;i<n;i++){
     const a1=i<0?-1:seq[i],b1=i>=n-1?-2:seq[i+1];
     const a2=i<0?-1:nova[i],b2=i>=n-1?-2:nova[i+1];
     if((a1===a2&&b1===b2)||(a1===b2&&b1===a2))continue;
     delta+=aresta(nova,i)-aresta(seq,i);
     if(a1>=0&&b1>=0)removidas.push([a1,b1,i]);
     if(a2>=0&&b2>=0)adicionadas.push([a2,b2,i]);}
   for(let pos=1;pos+1<n;pos++){
     if(seq[pos-1]===nova[pos-1]&&seq[pos]===nova[pos]&&seq[pos+1]===nova[pos+1])continue;
     delta+=triplePen(nova[pos-1],nova[pos],nova[pos+1])
           -triplePen(seq[pos-1],seq[pos],seq[pos+1]);}
   delta+=revisitaPen(nova,entryD)
     -(revisitaAtual!=null?revisitaAtual:revisitaPen(seq,entryD));
   // Trecho que sai e volta igual (relocar vizinho) nao conta.
   const chave=(a,b)=>a<b?a*N+b:b*N+a;
   const chavesRem=new Set(removidas.map(([a,b])=>chave(a,b)));
   const chavesAdd=new Set(adicionadas.map(([a,b])=>chave(a,b)));
   let cruzDelta=0;
   for(const[a,b,i]of adicionadas){if(chavesRem.has(chave(a,b)))continue;
     for(let j=0;j+1<n;j++){if(Math.abs(j-i)<2)continue;
       if(cruzamSeg(a,b,nova[j],nova[j+1]))cruzDelta++;}}
   for(const[a,b,i]of removidas){if(chavesAdd.has(chave(a,b)))continue;
     for(let j=0;j+1<n;j++){if(Math.abs(j-i)<2)continue;
       if(cruzamSeg(a,b,seq[j],seq[j+1]))cruzDelta--;}}
   return delta+pesoCruzamento*cruzDelta;
 }
 // Vizinhos mais perto de cada parada: a busca so tenta relocar/
 // trocar para perto de quem esta perto (vizinhanca granular), o
 // que multiplica os movimentos avaliados no mesmo tempo.
 const vizinhos=geo.map((_,i)=>geo.map((_,j)=>j).filter(j=>j!==i)
   .sort((a,b)=>D[i][a]-D[i][b]).slice(0,Math.min(15,N-1)));
 function buscaDelta(seqIn,entryD,exitD,leve,completoFeito){
   let seq=seqIn.slice();const n=seq.length;if(n<2)return seq;
   let atual=objetivo(seq,entryD,exitD);
   let revisitaAtual=revisitaPen(seq,entryD);
   const posDe=new Int32Array(N);
   const remapear=()=>seq.forEach((v,i)=>posDe[v]=i);remapear();
   let avaliados=0;
   const tentar=nova=>{
     if((++avaliados&511)===0&&Date.now()>limiteBusca+250)return false;
     const d=deltaObjetivo(seq,nova,entryD,exitD,revisitaAtual);
     if(d<-1e-9){seq=nova;atual+=d;revisitaAtual=revisitaPen(seq,entryD);remapear();return true;}
     return false;};
   let melhorou=true,guard=0,doisOptCompleto=false;
   while(melhorou&&guard++<(leve?14:60)){melhorou=false;atual=objetivo(seq,entryD,exitD);revisitaAtual=revisitaPen(seq,entryD);
     if(Date.now()>limiteBusca+250)break;
     // 2-opt granular (pontas perto de quem esta perto) desfaz
     // cruzamento/contorno; o completo so entra no refinamento
     // final quando o granular nao acha mais nada.
     for(let i=0;i<n-1;i++){
       const js=new Set();
       if(doisOptCompleto){for(let j=i+1;j<n;j++)js.add(j);}
       else{
         for(let j=i+1;j<Math.min(n,i+4);j++)js.add(j);
         if(i>0)for(const u of vizinhos[seq[i-1]])js.add(posDe[u]);
         for(const u of vizinhos[seq[i]])if(posDe[u]>0)js.add(posDe[u]-1);
       }
       for(const j of js){
         if(j<=i||j>=n)continue;
         const nova=seq.slice(0,i).concat(seq.slice(i,j+1).reverse(),seq.slice(j+1));
         if(tentar(nova))melhorou=true;}}
     // Relocar 1 parada para perto dos vizinhos dela (e as pontas):
     // traz a parada pulada para a passagem sem contorno depois.
     for(let i=0;i<n;i++){
       const v=seq[i],alvos=new Set([0,n-1]);
       for(const u of vizinhos[v]){const p=posDe[u];
         alvos.add(p>i?p-1:p);alvos.add(p>i?p:p+1);}
       for(const pos of alvos){
         if(pos===i||pos<0||pos>=n)continue;
         const nova=seq.slice();nova.splice(i,1);nova.splice(pos,0,v);
         if(tentar(nova)){melhorou=true;break;}}}
     if(leve)continue;
     // Trocar pares vizinhos e mover trechos de 2-3 (mesma rua/quadra).
     for(let i=0;i<n;i++)for(const u of vizinhos[seq[i]]){
       const j=posDe[u];if(j<=i)continue;
       const nova=seq.slice();const t=nova[i];nova[i]=nova[j];nova[j]=t;
       if(tentar(nova))melhorou=true;}
     for(const tam of [2,3])for(let i=0;i+tam<=n;i++){
       const alvos=new Set([0,n-tam]);
       for(const u of vizinhos[seq[i]])alvos.add(Math.min(n-tam,posDe[u]));
       for(const u of vizinhos[seq[i+tam-1]])alvos.add(Math.min(n-tam,posDe[u]));
       for(const pos of alvos){
         if(pos===i||pos<0)continue;
         const nova=seq.slice();const trecho=nova.splice(i,tam);
         nova.splice(pos,0,...trecho);
         if(tentar(nova)){melhorou=true;break;}}}
   }
   if(!leve&&!completoFeito&&Date.now()<limiteBusca){
     doisOptCompleto=true;melhorou=true;
     // Uma rodada completa de 2-opt + relocar sobre o otimo granular.
     for(let i=0;i<n-1;i++)for(let j=i+1;j<n;j++){
       const nova=seq.slice(0,i).concat(seq.slice(i,j+1).reverse(),seq.slice(j+1));
       if(tentar(nova))melhorou=true;}
     if(melhorou)return buscaDelta(seq,entryD,exitD,false,true);
   }
   // Rede de seguranca: nunca devolver pior que a entrada.
   return objetivo(seq,entryD,exitD)<=objetivo(seqIn,entryD,exitD)+1e-9?seq:seqIn.slice();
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
 function cheapestInsertion(idxs,entryD,exitD,longe){
   const rest=new Set(idxs);let first=null,bd=Infinity;
   for(const i of rest)if(entryD[i]<bd){bd=entryD[i];first=i;}
   const seq=[first];rest.delete(first);
   while(rest.size){let bi=null,bpos=0,bc=longe?-Infinity:Infinity;
     for(const i of rest){
       let melhorPos=0,melhorAdd=Infinity;
       for(let pos=0;pos<=seq.length;pos++){
         const prev=pos===0?null:seq[pos-1],next=pos<seq.length?seq[pos]:null;
         const add=(prev==null?entryD[i]:D[prev][i])+(next==null?(exitD?exitD[i]:0):D[i][next])
           -(prev==null?(next==null?0:entryD[next]):(next==null?(exitD?exitD[prev]:0):D[prev][next]));
         if(add<melhorAdd){melhorAdd=add;melhorPos=pos;}}
       // Mais barata entra primeiro; mais longe entra primeiro na outra
       // construcao (semeia os extremos e evita cruzar a area no fim).
       if(longe?melhorAdd>bc:melhorAdd<bc){bc=melhorAdd;bi=i;bpos=melhorPos;}}
     seq.splice(bpos,0,bi);rest.delete(bi);}
   return seq;
 }
 // Busca local até não melhorar: 2-opt + relocar 1 parada + trocar pares.
 // Todo movimento é julgado pelo custo completo (km + voltas de rua), não
 // só pelo trecho mexido: é isso que desfaz o vai-e-volta na mesma rua.
 function localSearch(seqIn,entryD,exitD,leve){
   const seq=seqIn.slice();const n=seq.length;if(n<2)return seq;
   const janela=n>350?20:(n>220?40:n);
   const janelaCurta=Math.min(janela,30);
   let atual=cost(seq,entryD,exitD);
   const tentar=()=>{const c=cost(seq,entryD,exitD);
     if(c+1e-9<atual){atual=c;return true;}return false;};
   let improved=true,guard=0;
   while(improved&&guard++<25){improved=false;
     if(Date.now()>limiteBusca+250)break; // teto duro: nunca travar o celular
     // 2-opt (desfaz cruzamento da propria rota)
     for(let i=0;i<n-1;i++)for(let j=i+1;j<n;j++){
       let l=i,r=j;while(l<r){const t=seq[l];seq[l]=seq[r];seq[r]=t;l++;r--;}
       if(tentar())improved=true;
       else{let l2=i,r2=j;while(l2<r2){const t=seq[l2];seq[l2]=seq[r2];seq[r2]=t;l2++;r2--;}}
     }
     // Relocar 1 parada para qualquer posicao: e o movimento que traz
     // a parada pulada de volta para a passagem, sem contorno depois.
     for(let i=0;i<n;i++)for(let pos=0;pos<n;pos++){
       if(pos===i)continue;
       const idx=seq.splice(i,1)[0];seq.splice(pos,0,idx);
       if(tentar())improved=true;
       else{seq.splice(pos,1);seq.splice(i,0,idx);}
     }
     if(leve)continue;
     for(let i=0;i<n-1;i++)for(let j=i+1;j<Math.min(n,i+janelaCurta+1);j++){
       const t=seq[i];seq[i]=seq[j];seq[j]=t;
       if(tentar())improved=true;
       else{const t2=seq[i];seq[i]=seq[j];seq[j]=t2;}
     }
     // Or-opt: mover 2-3 paradas vizinhas juntas (mesma rua/quadra)
     // para outro ponto da rota, sem desfazer o trecho.
     for(const tam of [2,3])for(let i=0;i+tam<=n;i++)
       for(let pos=Math.max(0,i-janelaCurta);pos<Math.min(n-tam+1,i+janelaCurta+1);pos++){
         if(pos===i)continue;
         const trecho=seq.splice(i,tam);seq.splice(pos,0,...trecho);
         if(tentar())improved=true;
         else{const volta=seq.splice(pos,tam);seq.splice(i,0,...volta);}
       }
   }
   return seq;
 }
 // Ordem dentro do trecho de rua: pelo número da casa (sentido único);
 // sem número, pela posição ao longo do eixo principal do trecho.
 function ordenarTrecho(idxs){
   if(idxs.length<2)return idxs.slice();
   const cx=idxs.reduce((a,i)=>a+geo[i].lng,0)/idxs.length;
   const cy=idxs.reduce((a,i)=>a+geo[i].lat,0)/idxs.length;
   const kx=Math.cos(rad(cy));
   let sxx=0,syy=0,sxy=0;
   for(const i of idxs){const x=(geo[i].lng-cx)*kx,y=geo[i].lat-cy;sxx+=x*x;syy+=y*y;sxy+=x*y;}
   const ang=0.5*Math.atan2(2*sxy,sxx-syy),ux=Math.cos(ang),uy=Math.sin(ang);
   const proj=i=>((geo[i].lng-cx)*kx)*ux+(geo[i].lat-cy)*uy;
   const comNumero=idxs.filter(i=>infos[i].numero!=null);
   if(comNumero.length>=Math.ceil(idxs.length*0.6)){
     const nums=comNumero.map(i=>infos[i].numero);
     const minN=Math.min(...nums),maxN=Math.max(...nums);
     const ps=idxs.map(proj),minP=Math.min(...ps),maxP=Math.max(...ps);
     const chave=i=>infos[i].numero!=null?infos[i].numero
       :(maxP>minP?minN+(proj(i)-minP)/(maxP-minP)*(maxN-minN):minN);
     return idxs.slice().sort((a,b)=>chave(a)-chave(b)||proj(a)-proj(b));
   }
   return idxs.slice().sort((a,b)=>proj(a)-proj(b));
 }
 // Construção por rua: cada trecho de rua é entregue de uma vez, em sentido
 // único, e os trechos são ligados pelo ponto mais perto (sem cruzar a área).
 function streetSolve(idxs,entryPt){
   const porTrecho=new Map();
   for(const i of idxs){const c=cluster[i];
     if(!porTrecho.has(c))porTrecho.set(c,[]);porTrecho.get(c).push(i);}
   const trechos=[...porTrecho.values()].map(ordenarTrecho);
   const seq=[];let atualPt=entryPt;
   while(trechos.length){
     let bt=0,bRev=false,bd=Infinity;
     trechos.forEach((t,ti)=>{
       const d1=distPt(atualPt,t[0]),d2=distPt(atualPt,t[t.length-1]);
       if(d1<bd){bd=d1;bt=ti;bRev=false;}
       if(d2<bd){bd=d2;bt=ti;bRev=true;}
     });
     const trecho=trechos.splice(bt,1)[0];
     const ordenado=bRev?trecho.slice().reverse():trecho;
     seq.push(...ordenado);atualPt=geo[ordenado[ordenado.length-1]];
   }
   return seq;
 }
 // Varredura por setor: gira em torno do centro da área a partir da entrada,
 // entregando setor por setor em vez de cruzar a área de um lado para outro.
 function sweepSolve(idxs,entryPt,sentido){
   const cx=idxs.reduce((a,i)=>a+geo[i].lng,0)/idxs.length;
   const cy=idxs.reduce((a,i)=>a+geo[i].lat,0)/idxs.length;
   const kx=Math.cos(rad(cy));
   const angulo=p=>Math.atan2(p.lat-cy,(p.lng-cx)*kx);
   const inicio=angulo(entryPt);
   const volta=a=>{let d=(a-inicio)*sentido;while(d<0)d+=2*Math.PI;while(d>=2*Math.PI)d-=2*Math.PI;return d;};
   return idxs.slice().sort((a,b)=>volta(angulo(geo[a]))-volta(angulo(geo[b]))
     ||distPt(entryPt,a)-distPt(entryPt,b));
 }
 // Serpente por faixas da grade: varre faixa a faixa (rua a rua),
 // entregando o que esta no caminho e dando a volta na quadra no fim
 // da faixa, em vez de pular parada e contornar para voltar depois.
 // Variantes: dois eixos, duas larguras de faixa, dois sentidos.
 function snakeSolve(idxs,eixo,largura,sentido){
   const c=Math.cos(theta),sn=Math.sin(theta);
   const u=i=>GX[i]*c+GY[i]*sn,v=i=>-GX[i]*sn+GY[i]*c;
   const faixa=i=>Math.floor((eixo===0?v(i):u(i))/largura);
   const aoLongo=i=>eixo===0?u(i):v(i);
   const faixas=[...new Set(idxs.map(faixa))].sort((a,b)=>sentido*(a-b));
   const seq=[];
   faixas.forEach((f,fi)=>{
     const daFaixa=idxs.filter(i=>faixa(i)===f)
       .sort((a,b)=>(fi%2===0?1:-1)*(aoLongo(a)-aoLongo(b)));
     seq.push(...daFaixa);});
   return seq;
 }
 function solveGroup(idxs,entryPt,exitPt){
   if(!idxs.length)return[];
   const entryD=geo.map((_,i)=>distPt(entryPt,i));
   const exitD=exitPt?geo.map((_,i)=>distPt(exitPt,i)):null;
   const porRua=streetSolve(idxs,entryPt);
   // Janela de horario julga pelo custo completo antigo; sem janela,
   // a busca por delta avalia muito mais movimentos no mesmo tempo.
   const refinar=(seq,leve)=>temJanela?localSearch(seq,entryD,exitD,leve)
     :buscaDelta(seq,entryD,exitD,leve);
   if(idxs.length<=exactLimit){
     const exato=exactSolve(idxs,entryD,exitD);
     const base=costTotal(porRua,entryD,exitD)+1e-9<costTotal(exato,entryD,exitD)?porRua:exato;
     const refinado=refinar(base);
     return temJanela||costKm(refinado,entryD,exitD)<=costKm(idxs,entryD,exitD)+0.35
       ?refinado:idxs.slice();
   }
   const serpentes=[];
   for(const eixo of [0,1])for(const largura of [0.10,0.14,0.20,0.28,0.40])
     for(const sentido of [1,-1])serpentes.push(snakeSolve(idxs,eixo,largura,sentido));
   const candidates=[idxs.slice(),nnSolve(idxs,entryD),porRua,
     sweepSolve(idxs,entryPt,1),sweepSolve(idxs,entryPt,-1),...serpentes];
   if(idxs.length<=160)candidates.push(cheapestInsertion(idxs,entryD,exitD),
     cheapestInsertion(idxs,entryD,exitD,true));
   // Comecar pelas pontas: NN da parada mais longe e dos extremos da
   // area (rota aberta: a primeira parada nao e fixa, e comecar pela
   // ponta certa muda a rota inteira quando a partida e afastada).
   let far=idxs[0];for(const i of idxs)if(entryD[i]>entryD[far])far=i;
   candidates.push(nnSolve(idxs,entryD,far));
   const extremos=[...idxs].sort((a,b)=>GX[a]-GX[b]);
   const extremosY=[...idxs].sort((a,b)=>GY[a]-GY[b]);
   for(const ponta of [extremos[0],extremos[extremos.length-1],
       extremosY[0],extremosY[extremosY.length-1]])
     candidates.push(nnSolve(idxs,entryD,ponta));
   let best=idxs.slice(),bestCost=costTotal(idxs,entryD,exitD);
   const kmAtual=costKm(idxs,entryD,exitD);
   // Teto de piora de km: retorno/cruzamento a menos vale ate 350 m;
   // alem disso e km material e a ordem atual fica.
   const aceitavel=seq=>temJanela||costKm(seq,entryD,exitD)<=kmAtual+0.35;
   // Refina as construcoes mais promissoras pelo custo composto (a
   // ordem atual e a por rua sempre entram), sem comer o orcamento
   // das perturbacoes: construcao ate ~45% do tempo.
   const limiteConstrucao=inicioBusca+orcamentoMs*0.30;
   const promissoras=candidates
     .map(cand=>({cand,c:costTotal(cand,entryD,exitD)}))
     .sort((a,b)=>a.c-b.c).slice(0,6).map(x=>x.cand);
   for(const extra of [idxs,porRua])
     if(!promissoras.some(c=>c===extra))promissoras.push(extra);
   limiteBusca=Math.min(deadline,limiteConstrucao);
   for(const cand of promissoras){
     if(Date.now()>limiteConstrucao&&best!==idxs)break;
     const seq=refinar(cand,true),c=costTotal(seq,entryD,exitD);
     if(c<bestCost&&aceitavel(seq)){bestCost=c;best=seq;}
   }
   limiteBusca=deadline;
   const refinadoBest=refinar(best,true);
   if(costTotal(refinadoBest,entryD,exitD)<bestCost&&aceitavel(refinadoBest)){
     best=refinadoBest;bestCost=costTotal(best,entryD,exitD);}
   // Perturba e reotimiza ate o orcamento acabar. Aceita piora
   // pequena as vezes (temperatura caindo) para sair do otimo local
   // em vez de chutar sempre da mesma ordem; a melhor fica guardada.
   let corrente=best.slice(),correnteCost=bestCost;
   let iter=0,semMelhora=0;
   while(Date.now()<deadline&&iter++<2000){
     const n=corrente.length;if(n<8)break;
     if(semMelhora>70){corrente=best.slice();correnteCost=bestCost;semMelhora=0;}
     let kicked;const tipo=iter%4;
     if(tipo===0){
       const cuts=[0,0,0].map(()=>1+Math.floor(rnd()*(n-2))).sort((a,b)=>a-b);
       if(cuts[0]===cuts[1]||cuts[1]===cuts[2])continue;
       kicked=corrente.slice(0,cuts[0]).concat(corrente.slice(cuts[2]),
         corrente.slice(cuts[1],cuts[2]),corrente.slice(cuts[0],cuts[1]));
     }else if(tipo===1){
       const tam=2+Math.floor(rnd()*Math.min(10,n-2));
       const de=Math.floor(rnd()*(n-tam+1));
       kicked=corrente.slice();const trecho=kicked.splice(de,tam);
       kicked.splice(Math.floor(rnd()*(kicked.length+1)),0,...trecho);
     }else if(tipo===2){
       const a=Math.floor(rnd()*(n-2)),b=a+2+Math.floor(rnd()*(n-a-2));
       kicked=corrente.slice();let l=a,r=b;
       while(l<r){const t=kicked[l];kicked[l]=kicked[r];kicked[r]=t;l++;r--;}
     }else{
       // Embaralhar um trecho curto: quebra o setor que a busca
       // local sozinha nao desfaz.
       const tam=5+Math.floor(rnd()*8),de=Math.floor(rnd()*(n-tam+1));
       kicked=corrente.slice();const trecho=kicked.splice(de,tam);
       for(let i=trecho.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));
         const t=trecho[i];trecho[i]=trecho[j];trecho[j]=t;}
       kicked.splice(de,0,...trecho);
     }
     const refined=refinar(kicked,true),c=costTotal(refined,entryD,exitD);
     semMelhora++;
     if(c+1e-9<bestCost&&aceitavel(refined)){
       bestCost=c;best=refined;corrente=refined;correnteCost=c;semMelhora=0;}
     else if(aceitavel(refined)){
       const fracao=Math.min(1,(Date.now()-inicioBusca)/Math.max(1,orcamentoMs));
       const temperatura=0.10*(1-fracao)+0.01;
       if(c<=correnteCost||rnd()<Math.exp(-(c-correnteCost)/temperatura)){
         corrente=refined;correnteCost=c;}
     }
   }
   const refinado=Date.now()<deadline?refinar(best):best;
   const escolhido=costTotal(refinado,entryD,exitD)<=bestCost+1e-9
     &&aceitavel(refinado)?refinado:best;
   if(temJanela)return escolhido;
   const dec=decidirAceitarOtimizacao(metricasSeq(idxs,entryD,exitD),
     metricasSeq(escolhido,entryD,exitD));
   return dec.aceitar?escolhido:idxs.slice();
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
 if(groups.length>1&&Date.now()<inicioBusca+orcamentoMs*0.6){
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
// Parada nova no meio do dia entra na posicao de menor desvio da rota
// ja otimizada (respeitando a prioridade), nao no fim da lista.
function inserirMelhorPosicao(inicio,pendentes,nova,opts){
 opts=opts||{};const road=opts.roadFactor||1.3;
 const lista=(pendentes||[]).slice();
 if(!pontoValido(nova)||!lista.some(pontoValido)){lista.push(nova);return lista;}
 let melhorPos=lista.length,melhorCusto=Infinity;
 for(let pos=0;pos<=lista.length;pos++){
   const antes=pos>0?lista[pos-1]:inicio,depois=pos<lista.length?lista[pos]:null;
   let custo=0;
   if(pontoValido(antes))custo+=distanciaRuaKm(antes,nova,road);
   if(depois&&pontoValido(depois)){
     custo+=distanciaRuaKm(nova,depois,road);
     if(pontoValido(antes))custo-=distanciaRuaKm(antes,depois,road);
   }
   const prioNova=nova.priority??1;
   if(pos>0&&(lista[pos-1].priority??1)>prioNova)custo+=1000;
   if(depois&&(depois.priority??1)<prioNova)custo+=1000;
   if(custo<melhorCusto){melhorCusto=custo;melhorPos=pos;}
 }
 lista.splice(melhorPos,0,nova);return lista;}
function summarize(start,stops,settings,now){
 settings=settings||{};const road=settings.roadFactor||1.3,speed=settings.speedKmh||28,stopMin=settings.stopMinutes??2;
 const startOk=pontoValido(start);
 const pts=[];if(startOk)pts.push(start);
 const geoStops=stops.filter(pontoValido);
 pts.push(...geoStops);
 if(settings.returnToStart&&startOk&&geoStops.length)pts.push(start);
 const {total,legs}=routeKm(pts,road);
 let doneKm=0,remainingKm=0;
 // legs[i] leads into geoStops[i] (when start present); last leg may be return.
 geoStops.forEach((s,i)=>{const leg=legs[startOk?i:i-1];if(leg==null)return;if(s.status==='entregue'||s.status==='falhou')doneKm+=leg;else remainingKm+=leg;});
 if(settings.returnToStart&&legs.length>geoStops.length&&geoStops.every(s=>s.status!=='pendente'))doneKm+=legs[legs.length-1]||0;
 else if(settings.returnToStart&&legs.length>geoStops.length)remainingKm+=legs[legs.length-1]||0;
 const pending=stops.filter(s=>s.status==='pendente').length;
 const driveMin=remainingKm/speed*60;
 const remainMin=driveMin+stops.filter(s=>s.status==='pendente')
   .reduce((a,s)=>a+(s.duracaoMin!=null?s.duracaoMin:stopMin),0);
 const eta=new Date((now||Date.now())+remainMin*60000);
 return{totalKm:total,doneKm,remainingKm,pending,done:stops.length-pending,totalStops:stops.length,remainMin,eta,legs,
   packages:stops.reduce((a,s)=>a+(+s.packages||1),0),
   packagesDone:stops.filter(s=>s.status==='entregue').reduce((a,s)=>a+(+s.packages||1),0),
   packagesPending:stops.filter(s=>s.status==='pendente').reduce((a,s)=>a+(+s.packages||1),0),
   semPartida:!startOk};
}

// Mesmo endereço = UMA parada com vários pacotes (pedido dele em 28/12:
// "quando tem mais de 1 pacote na mesma parada, tem que diminuir a parada").
// Prints 20:45: a mesma casa aparecia em duas paradas seguidas a 0 m só
// porque o complemento mudava ("portão azul" x "pé de jaca na frente").
// A chave é rua + número (+CEP, ou bairro/cidade sem CEP): complemento
// não separa parada, e fica guardado em cada pacote. Nunca pelo Stop do
// arquivo, que junta casas diferentes. Status/tipo diferentes não se
// juntam (entregue não engole pendente do mesmo endereço).
function complementoEndereco(endereco,bairro,cidade){
 const partes=String(endereco||'').split(',').map(x=>x.trim()).filter(Boolean);
 if(partes.length<3)return '';
 const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const resto=partes.slice(2).filter(x=>{
  const n=norm(x);
  return n&&n!==norm(bairro)&&n!==norm(cidade)&&!/^\d{5}-?\d{3}$/.test(x.trim());
 });
 return resto.join(', ');
}
function enderecoSemComplemento(endereco){
 const partes=String(endereco||'').split(',').map(x=>x.trim()).filter(Boolean);
 return partes.length>=2?partes.slice(0,2).join(', '):String(endereco||'').trim();
}
function chaveEndereco(p){
 const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const info=infoRua(p);
 const cep=norm(p.cep||p.zip);
 if(info.rua&&info.numero!=null)
  return ['rua-numero',info.rua,info.numero,cep||norm(p.bairro)+'|'+norm(p.cidade||p.city)].join('|');
 const base=norm(p.enderecoBase||p.address);
 if(base)return [base,norm(p.bairro),norm(p.cidade||p.city),cep].join('|');
 return pontoValido(p)?'geo:'+p.lat.toFixed(6)+','+p.lng.toFixed(6):'';
}
function agruparParadas(paradas){
 const saida=[],porChave=new Map();
 const unicos=(a,b)=>[...new Set([...(a||[]),...(b||[])].filter(v=>v!=null&&v!==''))];
 const juntarTexto=(a,b)=>unicos(String(a||'').split(' · '),String(b||'').split(' · ')).join(' · ');
 for(const original of paradas||[]){
  const p=original;
  const chave=chaveEndereco(p);
  const chaveGrupo=chave?[p.status||'pendente',p.tipo||'entrega',chave].join('|'):'';
  let existente=chaveGrupo?porChave.get(chaveGrupo):null;
  // Mesmo texto de endereco mas pontos a mais de 500 m um do outro:
  // sao lugares diferentes (ou coordenada errada) — nao junta, para
  // nao marcar entregue/navegar para o lugar errado.
  if(existente&&pontoValido(existente)&&pontoValido(p)
     &&haversineKm(existente,p)>0.5)existente=null;
  if(!existente){saida.push(p);if(chaveGrupo&&!porChave.has(chaveGrupo))porChave.set(chaveGrupo,p);continue;}
  const e=existente;
  e.packages=(+e.packages||1)+(+p.packages||1);
  e.codes=unicos(e.codes&&e.codes.length?e.codes:(e.code?[e.code]:[]),
                 p.codes&&p.codes.length?p.codes:(p.code?[p.code]:[]));
  e.code=e.codes[0]||'';
  const pedidoDe=x=>(x.pedidos&&x.pedidos.length)?x.pedidos
    :[{code:x.code||'',sequence:x.ordemPacote??null,packages:Math.max(1,+x.packages||1),
       address:x.enderecoBase||x.address||'',
       bairro:x.bairro||'',city:x.cidade||x.city||'',zip:x.cep||x.zip||'',lat:x.lat??null,lng:x.lng??null}];
  e.pedidos=[...pedidoDe(e),...pedidoDe(p)];
  e.sequencias=unicos(e.sequencias,p.sequencias).map(Number).sort((a,b)=>a-b);
  const ordens=unicos([e.ordemPacote], [p.ordemPacote]).map(Number);
  e.ordemPacote=ordens.length?Math.min(...ordens):null;
  const compE=complementoEndereco(e.enderecoBase||e.address,e.bairro,e.cidade||e.city);
  const compP=complementoEndereco(p.enderecoBase||p.address,p.bairro,p.cidade||p.city);
  e.complementos=unicos([...(e.complementos||[]),compE,compP]);
  if(e.complementos.length>1){
   e.enderecoBase=enderecoSemComplemento(e.enderecoBase||e.address);
   e.address=e.enderecoBase;
  }
  e.paradaOriginal=juntarTexto(e.paradaOriginal,p.paradaOriginal);
  e.name=juntarTexto(e.name,p.name);e.phone=juntarTexto(e.phone,p.phone);
  e.window=juntarTexto(e.window,p.window);e.note=juntarTexto(e.note,p.note);
  e.rotaId=juntarTexto(e.rotaId,p.rotaId);
  if(p.priority!=null)e.priority=Math.min(e.priority??1,p.priority);
  e.carregado=!!(e.carregado&&p.carregado);
  if(!pontoValido(e)&&pontoValido(p)){e.lat=p.lat;e.lng=p.lng;}
 }
 return saida;
}
// Organização dos sacos POR PARADA, na ordem da rota (já otimizada):
// separa de N em N paradas (ex.: 10 em 10 paradas). Todos os pacotes de
// cada parada vão juntos no saco dela — a quantidade de pacotes por saco
// varia conforme as paradas. Não muda a ordem nem as paradas.
function organizarSacos(paradas,porSaco){
 const limite=Math.max(1,Math.min(500,Math.floor(+porSaco)||10));
 const sacos=[];let atual=null,pacoteCorrente=0;
 (paradas||[]).forEach((parada,i)=>{
  const pacotes=Math.max(1,+parada.packages||1);
  if(!atual||atual.itens.length>=limite){
   atual={numero:sacos.length+1,itens:[],pacotes:0,
    posicaoInicial:i+1,posicaoFinal:i+1,
    pacoteInicial:pacoteCorrente+1,pacoteFinal:pacoteCorrente,
    ordensPacote:[],ordensVariadas:false,semOrdemPacote:0};
   sacos.push(atual);
  }
  atual.itens.push({parada,posicao:i+1,pacotes});
  atual.pacotes+=pacotes;atual.posicaoFinal=i+1;
  pacoteCorrente+=pacotes;atual.pacoteFinal=pacoteCorrente;
  // Ordens reais do pacote (Sequence) dentro do saco: como a rota é
  // otimizada, elas costumam vir variadas (ex.: #48, #3, #91) — a tela
  // avisa para ninguém separar só pelo número e pôr no saco errado.
  atual.ordensPacote.push(...ordensPacote(parada));
 });
 for(const saco of sacos){
  const ordenadas=[...saco.ordensPacote].sort((a,b)=>a-b);
  const continua=ordenadas.length===saco.pacotes
   &&ordenadas.every((n,j)=>n===ordenadas[0]+j);
  saco.ordensVariadas=saco.ordensPacote.length>0&&!continua;
  saco.semOrdemPacote=Math.max(0,saco.pacotes-saco.ordensPacote.length);
 }
 return sacos;
}
function normCabecalho(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');}
const ALIASES_IMPORTACAO={
 rotaId:['atid','rotaid','idrota','routeid','rota'],
 // Sequence é o número da ordem do pacote (não é o Stop nem a posição
 // depois de otimizar a rota).
 sequence:['sequence','sequencia','seq','ordem','ordempacote','ordemdopacote','numerodaordemdopacote','numerodeordemdopacote','numeroordempacote'],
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
// Detecção só para pré-preencher o mapeamento: quem decide a coluna de cada
// informação é o usuário, conferindo título e exemplos (como nos prints).
function detectarColunas(rows){
 if(!Array.isArray(rows))return null;
 for(let i=0;i<Math.min(rows.length,8);i++){
   const row=Array.isArray(rows[i])?rows[i]:[];const m={};
   row.forEach((celula,j)=>{const h=normCabecalho(celula);
     for(const campo of Object.keys(ALIASES_IMPORTACAO))
       if(m[campo]==null&&ALIASES_IMPORTACAO[campo].includes(h))m[campo]=j;});
   if((m.address!=null||(m.lat!=null&&m.lng!=null))&&Object.keys(m).length>=2)
     return{headerIdx:i,mapa:m,cabecalhos:row.map(v=>String(v??'').trim())};
 }
 // Sem cabeçalho conhecido: primeira linha vira título para mapear na mão.
 const primeira=Array.isArray(rows[0])?rows[0]:[];
 return primeira.length?{headerIdx:0,mapa:{},cabecalhos:primeira.map(v=>String(v??'').trim())}:null;
}
function parseImportRows(rows,mapaManual){
 if(!Array.isArray(rows))return null;
 const detectado=detectarColunas(rows);
 if(!detectado)return null;
 const headerIdx=detectado.headerIdx;
 const mapa=mapaManual?{...mapaManual}:detectado.mapa;
 if(mapa.address==null&&!(mapa.lat!=null&&mapa.lng!=null))return null;
 const valor=(row,campo)=>mapa[campo]==null?'':String(row[mapa[campo]]??'').trim();
 const registros=[];
 for(let i=headerIdx+1;i<rows.length;i++){
   const row=Array.isArray(rows[i])?rows[i]:[];
   const destino=valor(row,'address');
   const pontoImportado=corrigirPonto(numeroImportacao(valor(row,'lat')),numeroImportacao(valor(row,'lng')));
   const lat=pontoImportado?pontoImportado.lat:null,lng=pontoImportado?pontoImportado.lng:null;
   if(!destino&&!(lat!=null&&lng!=null))continue;
   registros.push({
     rotaId:valor(row,'rotaId'),sequence:numeroImportacao(valor(row,'sequence')),
     stop:valor(row,'stop'),code:valor(row,'code'),destino,
     bairro:valor(row,'bairro'),city:valor(row,'city'),zip:valor(row,'zip'),
     lat,lng,
     name:valor(row,'name'),phone:valor(row,'phone'),
     packages:Math.max(1,numeroImportacao(valor(row,'packages'))||1),
     window:valor(row,'window'),note:valor(row,'note'),ordemArquivo:i});
 }
 if(!registros.length)return{paradas:[],pacotes:0,rotaId:''};
 // Ordem inicial pelo número da ordem do pacote (Sequence), como a lista
 // "não otimizada" do aplicativo. Mesmo endereço vira uma parada só com
 // vários pacotes; o Stop do arquivo pode juntar casas diferentes, então
 // agrupar por ele marcaria entregue em endereço errado. Otimizar muda a
 // posição na rota, sem apagar o número de ordem de cada pacote.
 registros.sort((a,b)=>{
   const qa=a.sequence??a.ordemArquivo,qb=b.sequence??b.ordemArquivo;
   return qa-qb||a.ordemArquivo-b.ordemArquivo;});
 const paradas=registros.map(r=>({
   name:r.name,
   address:[r.destino,r.bairro,r.city,r.zip].filter(Boolean).join(', ')||(r.lat+','+r.lng),
   enderecoBase:r.destino,bairro:r.bairro,cidade:r.city,cep:r.zip,
   phone:r.phone,packages:r.packages,
   code:r.code,codes:r.code?[r.code]:[],
   pedidos:[{code:r.code,sequence:r.sequence,packages:r.packages,address:r.destino,
     bairro:r.bairro,city:r.city,zip:r.zip,lat:r.lat,lng:r.lng}],
   paradaOriginal:r.stop,ordemPacote:r.sequence,sequencias:r.sequence!=null?[r.sequence]:[],
   rotaId:r.rotaId,window:r.window,note:r.note,lat:r.lat,lng:r.lng}));
 return{paradas:agruparParadas(paradas),pacotes:registros.reduce((a,r)=>a+r.packages,0),
   rotaId:[...new Set(registros.map(r=>r.rotaId).filter(Boolean))].join(', ')};
}
// Número(s) da ordem do pacote (Sequence). Lê também o formato já salvo no
// aparelho (sequencias/pedidos[].sequence), para rota antiga não perder o número.
function ordensPacote(p){
 const valores=[p&&p.ordemPacote,...((p&&p.sequencias)||[]),
  ...(((p&&p.pedidos)||[]).map(x=>x&&x.sequence))];
 return [...new Set(valores.filter(v=>v!=null&&v!==''&&isFinite(+v)).map(Number))];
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
   out.push({name,address,phone,packages,code,codes:code?[code]:[],pedidos:[],paradaOriginal:'',ordemPacote:null,sequencias:[],rotaId:'',lat:coords?coords.lat:null,lng:coords?coords.lng:null});
 }
 return agruparParadas(out);
}
// Unidade de distancia (video, Ajustes): quilometros de padrao; em
// milhas converte so a exibicao — o calculo interno continua em km.
function fmtKm(km,unidade){if(km==null||!isFinite(km))return'—';
 if(unidade==='milhas'){const mi=km*0.621371192;
  return mi<0.1?Math.round(km*1000)+' m':mi.toFixed(mi<10?2:1).replace('.',',')+' mi';}
 return km<1?Math.round(km*1000)+' m':km.toFixed(km<10?2:1).replace('.',',')+' km';}
function fmtMin(min){if(!isFinite(min))return'—';min=Math.round(min);if(min<60)return min+' min';return Math.floor(min/60)+'h'+String(min%60).padStart(2,'0');}
// Entradas de um zip (xlsx/ods) pelo DIRETÓRIO CENTRAL: o Excel de rota
// grava com descritor de dados — tamanho zerado no cabeçalho local de cada
// arquivo — e só o diretório central traz tamanho/posição reais. Ler só o
// cabeçalho local fazia a importação falhar no arquivo real ("Não consegui
// ler esse arquivo"). Sem diretório central, volta ao cabeçalho local.
function entradasZip(buf){
 const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);
 const nome=(ini,tam)=>new TextDecoder().decode(buf.slice(ini,ini+tam));
 const entradas=[];
 for(let i=0;i+46<=buf.length;i++){
  if(dv.getUint32(i,true)!==0x02014b50)continue;
  const metodo=dv.getUint16(i+10,true),tamComp=dv.getUint32(i+20,true);
  const tamNome=dv.getUint16(i+28,true),tamExtra=dv.getUint16(i+30,true),
        tamComent=dv.getUint16(i+32,true),local=dv.getUint32(i+42,true);
  if(local+30>buf.length||dv.getUint32(local,true)!==0x04034b50)continue;
  const inicio=local+30+dv.getUint16(local+26,true)+dv.getUint16(local+28,true);
  entradas.push({nome:nome(i+46,tamNome),metodo,tamComp,inicio});
  i=i+46+tamNome+tamExtra+tamComent-1;
 }
 if(entradas.length)return entradas;
 for(let i=0;i+30<=buf.length;i++){
  if(dv.getUint32(i,true)!==0x04034b50)continue;
  const metodo=dv.getUint16(i+8,true),tamComp=dv.getUint32(i+18,true);
  const tamNome=dv.getUint16(i+26,true),tamExtra=dv.getUint16(i+28,true);
  const inicio=i+30+tamNome+tamExtra;
  entradas.push({nome:nome(i+30,tamNome),metodo,tamComp,inicio});
  i=inicio+tamComp-1;
 }
 return entradas;
}
return{haversineKm,distanciaRuaKm,pontoValido,corrigirPonto,enderecoBusca,decidirPontoEndereco,complementoEndereco,enderecoSemComplemento,agruparParadas,organizarSacos,parseCoords,janelaMinutos,inserirMelhorPosicao,routeKm,optimize,summarize,analisarOrdem,decidirAceitarOtimizacao,VERSAO_OTIMIZADOR,infoRua,ordensPacote,parseImport,detectarColunas,parseImportRows,parseImportDetalhado,parseCsvRows,parseXlsxRows,fmtKm,fmtMin,entradasZip};
});
