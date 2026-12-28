'use strict';
/* LevRota — mapa da rota (renderizador próprio, sem biblioteca).
   Modelo anterior de volta (pedido dele 28/12): pins em gota numerados,
   filtros acima do mapa e controles separados — base clara no modelo do
   Google Maps (blocos OpenStreetMap, atribuição visível, sem chave;
   bloco do Google/CARTO exige chave/contrato, não se usa — CARTO passou
   a carimbar "API KEY REQUIRED" nos blocos, visto no celular dele).
   Pins numerados na ordem da rota, ✓ cinza nas entregues, ✕ vermelha nas
   não entregues, linha da rota, arrastar, pinça/roda para zoom, tela cheia,
   botão de GPS e card da parada ao tocar no pin. */
(function(global){
  const TILE=256, ZOOM_MIN=3, ZOOM_MAX=19;
  // --- projeção Web Mercator (funções puras, testáveis) ---
  function projetar(lat,lng,zoom){
    const escala=TILE*Math.pow(2,zoom);
    const sen=Math.sin(Math.max(-85.0511,Math.min(85.0511,lat))*Math.PI/180);
    return {x:(lng+180)/360*escala,
            y:(0.5-Math.log((1+sen)/(1-sen))/(4*Math.PI))*escala};
  }
  function desprojetar(x,y,zoom){
    const escala=TILE*Math.pow(2,zoom);
    // Longitude sempre em [-180,180] e latitude no limite do Mercator:
    // centro fora disso jogava o mapa para o oceano/polo e os itens
    // sumiam da tela (print 28/12 17:22, mapa azul em branco).
    let lng=x/escala*360-180;
    lng=((lng+180)%360+360)%360-180;
    const n=Math.PI*(1-2*y/escala);
    const lat=Math.max(-85.0511,Math.min(85.0511,
      180/Math.PI*Math.atan(0.5*(Math.exp(n)-Math.exp(-n)))));
    return {lat,lng};
  }
  // Camera suave (zoom/enquadrar/GPS): interpola o centro no espaco do
  // zoom inicial e ESCALA O PONTO INTEIRO para o zoom do instante.
  // A formula antiga escalava so a diferenca: zoom -1 levava o centro
  // de Campo Grande para lat -87/lng 70 e enquadrar para lng 822 —
  // mapa azul, pins e linha fora da tela, itens sem casar com o mapa.
  function interpolarCamera(zoom0,centro0,zoomAlvo,centroAlvo,t){
    const e=1-Math.pow(1-Math.max(0,Math.min(1,t)),3);
    const zoom=zoom0+(zoomAlvo-zoom0)*e;
    const c0=projetar(centro0.lat,centro0.lng,zoom0);
    const c1=projetar(centroAlvo.lat,centroAlvo.lng,zoom0);
    const fator=Math.pow(2,zoom-zoom0);
    const centro=desprojetar((c0.x+(c1.x-c0.x)*e)*fator,
                             (c0.y+(c1.y-c0.y)*e)*fator,zoom);
    return {zoom,centro};
  }
  function centroValido(c){
    return !!(c&&isFinite(c.lat)&&isFinite(c.lng)
      &&Math.abs(c.lat)<=85.0511&&Math.abs(c.lng)<=180);
  }
  // Zoom fracionário: a rota preenche a tela ao abrir, sem sobrar metade
  // vazia por causa do degrau inteiro de zoom.
  function zoomParaCaber(pontos,largura,altura,margem){
    if(!pontos.length)return 13;
    if(pontos.length===1)return 16;
    margem=margem==null?44:margem;
    const ps=pontos.map(p=>projetar(p.lat,p.lng,0));
    const spanX=Math.max(...ps.map(p=>p.x))-Math.min(...ps.map(p=>p.x));
    const spanY=Math.max(...ps.map(p=>p.y))-Math.min(...ps.map(p=>p.y));
    const utilX=Math.max(60,largura-margem*2),utilY=Math.max(60,altura-margem*2);
    const escala=Math.min(spanX>0?utilX/spanX:Infinity,spanY>0?utilY/spanY:Infinity);
    if(!isFinite(escala))return 16;
    return Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,Math.log2(escala)));
  }
  const api={projetar,desprojetar,zoomParaCaber,interpolarCamera,centroValido};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
  global.MapaRotaCore=api;

  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const temPonto=p=>!!(p&&typeof p.lat==='number'&&typeof p.lng==='number'&&isFinite(p.lat)&&isFinite(p.lng)&&!(p.lat===0&&p.lng===0));

  let estado=null, centro=null, zoom=14, jaEnquadrou=false;
  let filtroMapa='todas', selecionadaId=null, posicaoGps=null;
  // Sem movimentação do usuário, o mapa fica enquadrado na rota geral.
  // Arrastou/pinçou/zoom: destrava e preserva a vista dele (não volta sozinho).
  let movimentouMapa=false, chaveRotaAtual='';
  let tamanhoEnquadrado=null;
  // Fluidez: arrastar/pinçar só move as camadas por transform (GPU), sem
  // redesenhar blocos/pins a cada movimento; o redesenho é um só, ao soltar.
  let deslocamento={x:0,y:0}, escalaPinca=1, centroPinca=null, quadroPendente=false;
  const tilesCache=new Map();const pinsCache=new Map();const falhasTile=new Map();
  let animacaoCamera=null,velocidade={x:0,y:0},ultimoMovimento=0,pincaInicio=null,transformPendente=false,geracaoTransform=0;
  const ponteiros=new Map(); let arrastou=false, pincaAnterior=null, pincaAtiva=false;

  function pontosRota(){
    const pts=[];
    if(estado&&temPonto(estado.partida))pts.push(estado.partida);
    (estado?estado.paradas:[]).forEach(p=>{if(temPonto(p))pts.push(p);});
    return pts;
  }
  function mediana(valores){
    const v=[...valores].sort((a,b)=>a-b),m=Math.floor(v.length/2);
    return v.length%2?v[m]:(v[m-1]+v[m])/2;
  }
  // Miolo da rota por distancia real (km), nao por grau fixo: o limite
  // antigo de 0,35 grau (~39 km) nunca cortava nada numa rota de bairro,
  // entao um ponto longe espremia as paradas num canto (print 28/12).
  function mioloRota(){
    const paradas=(estado?estado.paradas:[]).filter(temPonto);
    if(paradas.length<4)return{paradas,miolo:paradas,centroMiolo:null,limiteKm:Infinity};
    const mLat=mediana(paradas.map(p=>p.lat)),mLng=mediana(paradas.map(p=>p.lng));
    const distKm=p=>Math.hypot((p.lat-mLat)*111.32,(p.lng-mLng)*102);
    const distancias=paradas.map(distKm).sort((a,b)=>a-b);
    const d50=distancias[Math.floor(distancias.length/2)]||0;
    const limiteKm=Math.max(3,8*d50);
    const miolo=paradas.filter(p=>distKm(p)<=limiteKm);
    return{paradas,miolo:miolo.length>=Math.ceil(paradas.length/2)?miolo:paradas,
      centroMiolo:{lat:mLat,lng:mLng},limiteKm,distKm};
  }
  function pontosEnquadramento(){
    // Enquadra as paradas da rota. A partida pode ficar longe (galpao) e
    // incluir ela espremia todas as paradas num canto, parecendo bug.
    // Ponto solto longe do miolo tambem nao espreme: continua no
    // mapa/lista e aparece ao arrastar/diminuir o zoom.
    const {paradas,miolo}=mioloRota();
    if(!paradas.length)return pontosRota();
    return miolo;
  }
  function partidaNaRota(){
    // Linha so liga a partida se ela esta perto do miolo das paradas;
    // partida longe/errada virava uma diagonal atravessando o mapa.
    if(!estado||!temPonto(estado.partida))return false;
    const {paradas,centroMiolo,limiteKm,distKm}=mioloRota();
    if(!paradas.length||!centroMiolo)return true;
    return distKm(estado.partida)<=Math.max(limiteKm,3);
  }
  function enquadrar(animar){
    const caixa=$('mapaCaixa');if(!caixa)return;
    const pts=pontosEnquadramento();if(!pts.length)return;
    const r=caixa.getBoundingClientRect();
    // Painel escondido tem tamanho zero: enquadrar assim gravava zoom errado
    // e o mapa abria longe da rota. Só enquadra com a tela de verdade aberta.
    if(r.width<50||r.height<50)return;
    const zoomAlvo=zoomParaCaber(pts,r.width,r.height,56);
    const ps=pts.map(p=>projetar(p.lat,p.lng,zoomAlvo));
    const cx=(Math.min(...ps.map(p=>p.x))+Math.max(...ps.map(p=>p.x)))/2;
    const cy=(Math.min(...ps.map(p=>p.y))+Math.max(...ps.map(p=>p.y)))/2;
    const centroAlvo=desprojetar(cx,cy,zoomAlvo);
    jaEnquadrou=true;movimentouMapa=false;
    tamanhoEnquadrado={width:r.width,height:r.height};
    if(animar&&centro)animarCamera(zoomAlvo,centroAlvo,420);
    else{cancelarAnimacao();zoom=zoomAlvo;centro=centroAlvo;desenhar();}
  }
  function enquadrarSeSemMovimento(){
    if(!movimentouMapa)enquadrar();else desenhar();
  }
  function paraTela(lat,lng,r,c){
    // Sem medir a caixa a cada pin: medir força layout e trava o celular.
    r=r||$('mapaCaixa').getBoundingClientRect();
    const p=projetar(lat,lng,zoom);c=c||projetar(centro.lat,centro.lng,zoom);
    return {x:p.x-c.x+r.width/2,y:p.y-c.y+r.height/2};
  }
  function desenhar(){
    if(quadroPendente)return;quadroPendente=true;
    requestAnimationFrame(()=>{quadroPendente=false;desenharAgora();});
  }
  function desenharAgora(){
    const caixa=$('mapaCaixa');if(!caixa)return;
    if(!centroValido(centro)){centro=null;movimentouMapa=false;enquadrar();return;}
    const r=caixa.getBoundingClientRect();
    if(r.width<10||r.height<10)return;
    // Desenho novo nasce sem transform de gesto: transform pendente de
    // arrasto/pinca anterior nao pode ficar sobre o desenho novo
    // (print 28/12 17:35). Durante o gesto, quem move e o gesto.
    if(!ponteiros.size&&!pincaAtiva)limparTransformacao();
    // Caixa cresceu/encolheu depois do enquadramento (barra do Chrome,
    // dvh, painel que abriu): desenhar com zoom/centro do tamanho antigo
    // deixava pins no topo e a linha esticada (print 28/12 17:29, "Nada").
    // Sem movimentacao dele, reenquadra no tamanho de verdade primeiro.
    if(!movimentouMapa&&tamanhoEnquadrado
       &&(Math.abs(r.width-tamanhoEnquadrado.width)>4
          ||Math.abs(r.height-tamanhoEnquadrado.height)>4)
       &&pontosEnquadramento().length){enquadrar();return;}
    const c=projetar(centro.lat,centro.lng,zoom);
    const x0=c.x-r.width/2,y0=c.y-r.height/2;
    // Tamanho explicito e igual nas tres camadas, medido uma vez so:
    // camada com tamanho proprio (svg 100% de caixa que mudou, transform
    // velho de versao anterior) desenhava linha/pins fora das ruas
    // (prints 28/12 17:24-17:40). Mundo, blocos, linha e pins nascem
    // com o mesmo retangulo em px e sem transform de camada.
    const mundo=$('mapaMundo');
    if(mundo){mundo.style.width=r.width+'px';mundo.style.height=r.height+'px';}
    ['mapaTiles','mapaLinha','mapaPins'].forEach(id=>{
      const el=$(id);if(!el)return;
      el.style.left='0';el.style.top='0';
      el.style.width=r.width+'px';el.style.height=r.height+'px';
      el.style.transform='';
    });
    // --- blocos do mapa: reaproveitados, posicionados por transform ---
    const zoomTile=Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,Math.floor(zoom)));
    const tamTile=TILE*Math.pow(2,zoom-zoomTile);
    const tx0=Math.floor(x0/tamTile)-1,tx1=Math.floor((x0+r.width)/tamTile)+1;
    const ty0=Math.floor(y0/tamTile)-1,ty1=Math.floor((y0+r.height)/tamTile)+1;
    const maxTile=Math.pow(2,zoomTile);
    const camadaTiles=$('mapaTiles');
    for(let tx=tx0;tx<=tx1;tx++)for(let ty=ty0;ty<=ty1;ty++){
      if(ty<0||ty>=maxTile)continue;
      const txNorm=((tx%maxTile)+maxTile)%maxTile;
      const chave=zoomTile+'/'+txNorm+'/'+ty+'@'+tx+','+ty;
      let img=tilesCache.get(chave);
      if(!img){
        img=document.createElement('img');img.className='mapa-tile';img.alt='';
        img.draggable=false;img.decoding='async';
        img.onload=()=>{img.classList.add('carregado');falhasTile.delete(chave);};
        img.onerror=()=>{img.remove();tilesCache.delete(chave);
          const n=(falhasTile.get(chave)||0)+1;falhasTile.set(chave,n);
          if(n<=3)setTimeout(desenhar,700*n);};
        img.src='https://tile.openstreetmap.org/'+zoomTile+'/'+txNorm+'/'+ty+'.png';
        if(img.complete)img.classList.add('carregado');
        tilesCache.set(chave,img);camadaTiles.appendChild(img);
      }else{tilesCache.delete(chave);tilesCache.set(chave,img);} // LRU
      img.style.width=tamTile+'px';img.style.height=tamTile+'px';
      img.style.transform=`translate3d(${tx*tamTile-x0}px,${ty*tamTile-y0}px,0)`;
    }
    // Cache com teto: bloco que saiu da tela fica para voltar sem baixar de
    // novo; só o mais antigo sai quando passa do limite (sem buraco branco).
    while(tilesCache.size>160){
      const [chave,img]=tilesCache.entries().next().value;
      img.remove();tilesCache.delete(chave);
    }
    // --- linha da rota no modelo Google Maps: azul, feito cinza ---
    const paradas=estado?estado.paradas:[];
    const sequencia=[];
    if(partidaNaRota())sequencia.push({p:estado.partida,status:'partida'});
    paradas.forEach((p,i)=>{if(temPonto(p))sequencia.push({p,status:p.status,i});});
    // Um unico ponto de tela por parada, calculado uma vez: a linha e o
    // pin leem o MESMO objeto. Calcular separado permitia divergir.
    const telaPorIndice=new Map();
    paradas.forEach((p,i)=>{if(temPonto(p))telaPorIndice.set(i,paraTela(p.lat,p.lng,r,c));});
    const pts=sequencia.map(({p,status,i})=>status==='partida'
      ?paraTela(p.lat,p.lng,r,c):telaPorIndice.get(i));
    const linhaTudo=pts.map(t=>t.x.toFixed(1)+','+t.y.toFixed(1)).join(' ');
    const idxProxima=sequencia.findIndex(x=>x.status==='pendente');
    const trecho=(de,ate)=>pts.slice(de,ate+1).map(t=>t.x.toFixed(1)+','+t.y.toFixed(1)).join(' ');
    const svg=$('mapaLinha');
    // Linha presa aos pins: SEM viewBox. Com viewBox do tamanho antigo e
    // CSS 100%, a caixa crescendo (dvh/barra do Chrome) ESTICAVA a linha
    // para a altura nova enquanto pins/blocos ficavam na antiga — linha
    // descendo longe dos pins (prints 28/12 17:24 e 17:29). Sem viewBox,
    // a unidade do SVG e o px da tela, a mesma dos pins: nao estica.
    svg.removeAttribute('viewBox');
    svg.removeAttribute('preserveAspectRatio');
    svg.setAttribute('width',String(Math.round(r.width)));
    svg.setAttribute('height',String(Math.round(r.height)));
    svg.innerHTML=sequencia.length>1
      ?`<polyline points="${linhaTudo}" fill="none" stroke="rgba(255,255,255,.92)" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>
        ${idxProxima>0?`<polyline points="${trecho(0,idxProxima)}" fill="none" stroke="#9aa0a6" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>`:''}
        <polyline points="${idxProxima>=0?trecho(Math.max(0,idxProxima),pts.length-1):linhaTudo}" fill="none" stroke="#1a73e8" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>
        ${idxProxima>0?`<polyline points="${trecho(idxProxima-1,idxProxima)}" fill="none" stroke="#1557b0" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/>`:''}`
      :'';
    // --- pins reaproveitados (sem recriar 80 botões a cada redesenho) ---
    const camadaPins=$('mapaPins'),usados=new Set();
    const porPonto={};
    paradas.forEach(p=>{if(temPonto(p)){const k=p.lat.toFixed(6)+','+p.lng.toFixed(6);
      (porPonto[k]=porPonto[k]||[]).push(p);}});
    const proxima=proximaPendente();
    const itens=[];
    paradas.forEach((p,i)=>{
      if(!temPonto(p))return;
      if(filtroMapa!=='todas'&&p.status!==filtroMapa)return;
      const t=telaPorIndice.get(i);
      if(!t||t.x<-70||t.y<-70||t.x>r.width+70||t.y>r.height+70)return;
      itens.push({p,i,x:t.x,y:t.y,fixo:p.id===selecionadaId||(proxima&&p.id===proxima.id)});
    });
    // Modelo anterior: cada parada aparece com o seu pin numerado,
    // sem balão de grupo escondendo paradas.
    const grupos=itens.map(x=>({x:x.x,y:x.y,itens:[x]}));
    const porNaTela=(chave,criar)=>{let el=pinsCache.get(chave);
      if(!el){el=criar();pinsCache.set(chave,el);camadaPins.appendChild(el);}
      usados.add(chave);return el;};
    if(estado&&temPonto(estado.partida)){
      const t=paraTela(estado.partida.lat,estado.partida.lng,r,c);
      const el=porNaTela('partida',()=>{const b=document.createElement('button');
        b.className='mapa-pin partida';b.title='Ponto de partida';
        b.setAttribute('aria-label','Ponto de partida');b.textContent='🏠';return b;});
      el.style.transform=`translate3d(${t.x}px,${t.y}px,0) translate(-50%,-100%)`;
    }
    grupos.forEach(g=>{
      const {p,i,x,y}=g.itens[0];
      const grupo=porPonto[p.lat.toFixed(6)+','+p.lng.toFixed(6)]||[];
      const extras=grupo.filter(v=>v.status==='pendente').length-1;
      const rotulo=p.status==='entregue'?'✓':p.status==='falhou'?'✕'
        :(extras>0&&p.id!==selecionadaId&&grupo.find(v=>v.status==='pendente')===p?'+'+extras:String(i+1));
      const el=porNaTela('pin:'+p.id,()=>{const b=document.createElement('button');
        b.dataset.pin=p.id;b.innerHTML='<span></span>';return b;});
      el.className='mapa-pin '+p.status+(p.id===selecionadaId?' selecionada':'')
        +(proxima&&p.id===proxima.id&&p.status==='pendente'?' proxima':'');
      el.querySelector('span').textContent=rotulo;
      el.setAttribute('aria-label','Parada '+(i+1)+': '+(p.address||''));
      el.style.zIndex=p.id===selecionadaId?40:(proxima&&p.id===proxima.id?35:(p.status==='pendente'?30:20));
      el.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-100%)`;
    });
    if(posicaoGps){
      const t=paraTela(posicaoGps.lat,posicaoGps.lng,r,c);
      const el=porNaTela('gps',()=>{const d=document.createElement('div');
        d.className='mapa-gps';d.title='Você está aqui';return d;});
      el.style.transform=`translate3d(${t.x}px,${t.y}px,0) translate(-50%,-50%)`;
    }
    for(const [chave,el] of pinsCache)
      if(!usados.has(chave)){el.remove();pinsCache.delete(chave);}
    atualizarLegenda();
  }
  function atualizarLegenda(){
    const paradas=estado?estado.paradas:[];
    const n=s=>paradas.filter(p=>p.status===s).length;
    const semPonto=paradas.filter(p=>!temPonto(p)).length;
    $('mapaLegenda').innerHTML=
      [['todas','🧭 Todas',paradas.length],['pendente','⏳ Pendentes',n('pendente')],
       ['entregue','✓ Entregues',n('entregue')],['falhou','✕ Não entregues',n('falhou')]]
      .map(([v,t,q])=>`<button class="mapa-chip${filtroMapa===v?' ativa':''}" data-filtro-mapa="${v}">${t} · ${q}</button>`).join('')
      +(semPonto?`<span class="mapa-chip aviso">⚠️ ${semPonto} sem ponto</span>`:'');
    $('mapaVazio').style.display=pontosRota().length?'none':'block';
    atualizarSeloProxima();
  }
  function evitarMaps(){const cfg=(estado&&estado.cfg)||{};const a=[];if(cfg.evitarPedagio)a.push('tolls');if(cfg.evitarBalsa)a.push('ferries');return a.length?'&avoid='+a.join('|'):'';}
  function avisarApp(){document.dispatchEvent(new CustomEvent('levrota:atualizar'));}
  // Ficha da parada em folha inferior, limpa e prática: endereço grande,
  // o essencial em chips e linhas, e confirmar em um toque no rodapé.
  function mostrarCard(p){
    selecionadaId=p?p.id:null;
    const card=$('mapaCard'),seloProxima=$('mapaProxima');
    if(seloProxima)seloProxima.classList.toggle('oculto',!!p||!proximaPendente());
    if(!p){card.classList.add('oculto');desenhar();return;}
    const i=estado.paradas.findIndex(x=>x.id===p.id);
    const cfg=estado.cfg||{};
    const destino=encodeURIComponent((typeof RotaCore!=='undefined'&&RotaCore.enderecoBusca)?RotaCore.enderecoBusca(p,cfg.cidade):(p.address||p.lat+','+p.lng));
    const codigos=(p.codes&&p.codes.length?p.codes:(p.code?[p.code]:[]));
    const ordens=(typeof RotaCore!=='undefined'&&RotaCore.ordensPacote)?RotaCore.ordensPacote(p):[];
    card.innerHTML=`
      <div class="ficha-alca" aria-hidden="true"></div>
      <button class="mapa-card-fechar" id="mapaCardFechar" aria-label="Fechar">✕</button>
      <strong class="ficha-end">${esc(p.enderecoBase||p.address)}</strong>
      ${(p.bairro||p.cidade||p.cep)?`<span class="ficha-bairro">${esc([p.bairro,p.cidade,p.cep].filter(Boolean).join(' - '))}</span>`:''}
      <div class="ficha-chips">
        <span class="ficha-chip destaque">● ${i+1}/${estado.paradas.length}</span>
        <span class="ficha-chip">${p.status==='entregue'?'✅ Entregue':p.status==='falhou'?'✕ Não entregue':'⏳ Pendente'}</span>
        ${p.window?`<span class="ficha-chip">🕐 ${esc(p.window)}</span>`:''}
        ${ordens.length?`<span class="ficha-chip">📦 Ordem do pacote ${ordens.map(n=>'#'+n).join(', ')}</span>`:''}
        ${codigos.length?`<span class="ficha-chip">🏷️ ${esc(codigos[0])}${codigos.length>1?' +'+(codigos.length-1):''}</span>`:''}
      </div>
      <div class="ficha-abas" role="tablist">
        <button class="ficha-aba ativa" data-aba="parada" role="tab">📍 Parada</button>
        <button class="ficha-aba" data-aba="agenda" role="tab">🗓️ Agenda</button>
      </div>
      <div class="ficha-painel" data-painel="parada">
        <button class="ficha-linha" id="fichaDuracao"><span>⏳ Duração</span><strong>${cfg.paradaMin??2} min ›</strong></button>
        <div class="ficha-linha"><span>🚚 Tipo</span>
          <span class="ficha-segmento">
            <button data-tipo="entrega" class="${p.tipo!=='coleta'?'ativa':''}">Entrega</button>
            <button data-tipo="coleta" class="${p.tipo==='coleta'?'ativa':''}">Coleta</button>
          </span></div>
        <div class="ficha-linha"><span>📦 Pacotes <small class="ficha-pre">pré-selecionado da lista</small></span>
          <span class="ficha-pacotes">
            <button id="fichaMenos" aria-label="Um pacote a menos">−</button>
            <strong>${p.packages||1} un</strong>
            <button id="fichaMais" aria-label="Um pacote a mais">＋</button>
          </span></div>
        <button class="ficha-linha" id="fichaLocalizador"><span>🔦 Localizador de pacote</span><strong>›</strong></button>
        <div class="ficha-linha ficha-nav"><span>🧭 Navegar</span>
          <span class="ficha-nav-btns">
            <a class="btn primario" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${destino}&travelmode=driving${evitarMaps()}">🧭 Maps</a>
            <a class="btn" target="_blank" rel="noopener" href="https://waze.com/ul?q=${destino}&navigate=yes">Waze</a>
            <button class="btn" id="fichaCompartilhar">🚗 Carro</button>
            <button class="btn" id="mapaCardLista">Lista</button>
          </span></div>
      </div>
      <div class="ficha-painel oculto" data-painel="agenda">
        <div class="ficha-linha"><span>🕐 Janela</span><strong>${esc(p.window||'Sem horário marcado')}</strong></div>
        <div class="ficha-linha"><span>🎯 Prioridade</span><strong>${['🔴 Alta','🟡 Normal','🟢 Baixa'][p.priority??1]}</strong></div>
        ${p.name?`<div class="ficha-linha"><span>👤 Quem recebe</span><strong>${esc(p.name)}</strong></div>`:''}
        ${p.paradaOriginal?`<div class="ficha-linha"><span>📍 Stop original</span><strong>${esc(p.paradaOriginal)}</strong></div>`:''}
        ${p.note?`<div class="ficha-linha"><span>📝 Observação</span><strong>${esc(p.note)}</strong></div>`:''}
        ${p.duracaoMinReal!=null?`<div class="ficha-linha"><span>⏱️ Duração real</span><strong>${String(p.duracaoMinReal).replace('.',',')} min desde a entrega anterior</strong></div>`:''}
        ${p.doneAt?`<div class="ficha-linha"><span>🕐 Registro</span><strong>${esc(p.doneAt)}${p.recebedor?' · '+esc(p.recebedor):''}${p.motivoFalha?' · '+esc(p.motivoFalha):''}</strong></div>`:''}
      </div>
      <div class="ficha-rodape">
        <button class="btn" id="fichaRefinar">⏭️ Ser a próxima</button>
        ${p.status==='pendente'
          ?'<button class="btn primario ficha-confirmar" id="fichaConfirmar">✅ Confirmar entrega</button>'
          :'<button class="btn primario ficha-confirmar" id="fichaReabrir">↩️ Reabrir parada</button>'}
      </div>`;
    card.classList.remove('oculto');
    const atualizar=()=>{avisarApp();mostrarCard(estado.paradas.find(x=>x.id===p.id));};
    $('mapaCardFechar').onclick=()=>mostrarCard(null);
    card.querySelectorAll('.ficha-aba').forEach(aba=>aba.onclick=()=>{
      card.querySelectorAll('.ficha-aba').forEach(x=>x.classList.toggle('ativa',x===aba));
      card.querySelectorAll('.ficha-painel').forEach(x=>x.classList.toggle('oculto',x.dataset.painel!==aba.dataset.aba));
    });
    card.querySelectorAll('[data-tipo]').forEach(btn=>btn.onclick=()=>{p.tipo=btn.dataset.tipo;atualizar();});
    $('fichaMais').onclick=()=>{p.packages=(p.packages||1)+1;atualizar();};
    $('fichaMenos').onclick=()=>{p.packages=Math.max(1,(p.packages||1)-1);atualizar();};
    $('fichaDuracao').onclick=()=>{
      const v=prompt('Tempo médio em cada parada (minutos):',String(cfg.paradaMin??2));
      if(v==null)return;const n=Math.max(0,Math.min(60,parseInt(v,10)||0));
      estado.cfg.paradaMin=n;atualizar();
    };
    $('fichaCompartilhar').onclick=async()=>{
      const url='https://www.google.com/maps/dir/?api=1&destination='+destino+'&travelmode=driving'+evitarMaps();
      try{
        if(navigator.share){await navigator.share({title:'LevRota — parada',text:'🧭 '+(p.enderecoBase||p.address),url});return;}
        throw new Error('sem-compartilhar');
      }catch(e){
        if(e&&e.name==='AbortError')return;
        try{await navigator.clipboard.writeText(url);}catch(_){window.open(url,'_blank');}
      }
    };
    $('fichaLocalizador').onclick=()=>document.dispatchEvent(new CustomEvent('levrota:localizar'));
    $('fichaRefinar').onclick=()=>{
      const de=estado.paradas.findIndex(x=>x.id===p.id);
      estado.paradas.splice(de,1);
      const j=estado.paradas.findIndex(x=>x.status==='pendente');
      estado.paradas.splice(j<0?estado.paradas.length:j,0,p);
      atualizar();
    };
    const confirmar=$('fichaConfirmar');
    if(confirmar)confirmar.onclick=()=>{
      if(cfg.vibrar!==false&&navigator.vibrate)navigator.vibrate(80);
      p.recebedor=prompt('Quem recebeu? (opcional — comprovante de entrega)','')||'';
      const agora=Date.now();
      const anteriores=estado.paradas.filter(x=>x!==p&&x.entregueEm).map(x=>x.entregueEm);
      p.entregueEm=agora;
      p.duracaoMinReal=anteriores.length?Math.round((agora-Math.max(...anteriores))/6000)/10:null;
      p.status='entregue';
      p.doneAt='Entregue '+new Date(agora).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
      atualizar();
    };
    const reabrir=$('fichaReabrir');
    if(reabrir)reabrir.onclick=()=>{p.status='pendente';p.doneAt='';p.entregueEm=null;p.duracaoMinReal=null;atualizar();};
    $('mapaCardLista').onclick=()=>{
      fecharTelaCheia();
      const el=[...document.querySelectorAll('#listaParadas .parada')][i];
      if(el){el.scrollIntoView({behavior:'smooth',block:'center'});
        el.style.outline='3px solid var(--marca)';setTimeout(()=>el.style.outline='',2500);}
    };
    desenhar();
  }
  function proximaPendente(){
    return estado?estado.paradas.find(p=>p.status==='pendente'&&temPonto(p)):null;
  }
  function atualizarSeloProxima(){
    const selo=$('mapaProxima');if(!selo)return;
    const p=proximaPendente();
    if(!p||selecionadaId){selo.classList.add('oculto');return;}
    const i=estado.paradas.indexOf(p);
    selo.innerHTML=`<span class="mapa-proxima-num">${i+1}</span><span><small>Próxima parada</small><strong>${esc(p.enderecoBase||p.address)}</strong></span>`;
    selo.classList.remove('oculto');
    selo.onclick=()=>mostrarCard(p);
  }
  function aplicarZoom(novoZoom,ancora){
    novoZoom=Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,novoZoom));
    if(Math.abs(novoZoom-zoom)<0.001||!centro)return;
    const caixa=$('mapaCaixa'),r=caixa.getBoundingClientRect();
    const ax=ancora?ancora.x:r.width/2, ay=ancora?ancora.y:r.height/2;
    const cAntes=projetar(centro.lat,centro.lng,zoom);
    const pontoMundo={x:cAntes.x-r.width/2+ax,y:cAntes.y-r.height/2+ay};
    const geo=desprojetar(pontoMundo.x,pontoMundo.y,zoom);
    zoom=novoZoom;
    const pNovo=projetar(geo.lat,geo.lng,zoom);
    centro=desprojetar(pNovo.x-ax+r.width/2,pNovo.y-ay+r.height/2,zoom);
    movimentouMapa=true;
    desenhar();
  }
  function moverPor(dx,dy){
    const caixa=$('mapaCaixa'),r=caixa.getBoundingClientRect();
    const c=projetar(centro.lat,centro.lng,zoom);
    centro=desprojetar(c.x-dx,c.y-dy,zoom);
    if(dx||dy)movimentouMapa=true;
    desenhar();
  }
  // Câmera suave: zoom/enquadrar/GPS deslizam, não saltam de uma vez.
  function animarCamera(zoomAlvo,centroAlvo,duracao){
    cancelarAnimacao();
    if(!centro||matchMedia('(prefers-reduced-motion: reduce)').matches){
      zoom=zoomAlvo;centro=centroAlvo;desenhar();return;}
    const z0=zoom,centro0={...centro};
    const inicio=performance.now();duracao=duracao||340;
    const passo=agora=>{
      const t=Math.min(1,(agora-inicio)/duracao);
      if(t>=1){zoom=zoomAlvo;centro={...centroAlvo};}
      else{const cam=interpolarCamera(z0,centro0,zoomAlvo,centroAlvo,t);
        zoom=cam.zoom;centro=cam.centro;}
      desenharAgora();
      animacaoCamera=t<1?requestAnimationFrame(passo):null;
    };
    animacaoCamera=requestAnimationFrame(passo);
  }
  function cancelarAnimacao(){
    if(animacaoCamera)cancelAnimationFrame(animacaoCamera);animacaoCamera=null;}
  function animarZoom(delta,ancora){
    if(!centro)return;
    const caixa=$('mapaCaixa'),r=caixa.getBoundingClientRect();
    const ax=ancora?ancora.x:r.width/2,ay=ancora?ancora.y:r.height/2;
    const c=projetar(centro.lat,centro.lng,zoom);
    const geo=desprojetar(c.x-r.width/2+ax,c.y-r.height/2+ay,zoom);
    const zoomAlvo=Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,zoom+delta));
    const pNovo=projetar(geo.lat,geo.lng,zoomAlvo);
    movimentouMapa=true;
    animarCamera(zoomAlvo,desprojetar(pNovo.x-ax+r.width/2,pNovo.y-ay+r.height/2,zoomAlvo),300);
  }
  function abrirTelaCheia(){
    $('mapaPainel').classList.add('tela-cheia');
    document.body.classList.add('mapa-aberto');
    // Sem movimentação, abre enquadrado na rota geral; se ele já mexeu,
    // a vista fica destravada do jeito que ele deixou.
    requestAnimationFrame(()=>requestAnimationFrame(enquadrarSeSemMovimento));
  }
  function aplicarTransformacao(){
    if(transformPendente)return;transformPendente=true;
    const geracao=geracaoTransform;
    requestAnimationFrame(()=>{transformPendente=false;
      // Quadro agendado antes de soltar/limpar nao reaplica o gesto
      // velho sobre o desenho novo.
      if(geracao!==geracaoTransform)return;
      const t=centroPinca
        ?`translate3d(${deslocamento.x}px,${deslocamento.y}px,0) translate(${centroPinca.x}px,${centroPinca.y}px) scale(${escalaPinca}) translate(${-centroPinca.x}px,${-centroPinca.y}px)`
        :`translate3d(${deslocamento.x}px,${deslocamento.y}px,0)`;
      const mundo=$('mapaMundo');if(mundo)mundo.style.transform=t;
    });
  }
  function limparTransformacao(){
    geracaoTransform++;
    deslocamento={x:0,y:0};escalaPinca=1;centroPinca=null;
    const mundo=$('mapaMundo');if(mundo)mundo.style.transform='';
  }
  function fecharTelaCheia(){
    $('mapaPainel').classList.remove('tela-cheia');
    document.body.classList.remove('mapa-aberto');
    requestAnimationFrame(enquadrarSeSemMovimento);
  }
  function iniciar(){
    const caixa=$('mapaCaixa');if(!caixa)return;
    caixa.addEventListener('pointerdown',e=>{cancelarAnimacao();velocidade={x:0,y:0};
      // Causa do item bugado: capturar o ponteiro na caixa roubava o
      // clique do pin (e dos botões da ficha/controles) — o toque era
      // redirecionado para a caixa e a informação não abria. Só captura
      // arrastando pelo fundo do mapa; pin/controle/ficha recebem o
      // clique normalmente e arrastar a partir do pin continua movendo.
      const interativo=e.target.closest('[data-pin],button,a,.mapa-card,.mapa-proxima');
      if(!interativo){try{caixa.setPointerCapture(e.pointerId);}catch(_){}}
      ponteiros.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(ponteiros.size===1){arrastou=false;deslocamento={x:0,y:0};pincaAtiva=false;}
      if(ponteiros.size===2){pincaAtiva=true;pincaInicio=null;}
      pincaAnterior=null;
    });
    caixa.addEventListener('pointermove',e=>{
      if(!ponteiros.has(e.pointerId)||!centro)return;
      const anterior=ponteiros.get(e.pointerId);
      ponteiros.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(ponteiros.size===2){
        const [a,b]=[...ponteiros.values()];
        const dist=Math.hypot(a.x-b.x,a.y-b.y);
        const r=caixa.getBoundingClientRect();
        const meio={x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top};
        if(!pincaInicio){pincaInicio={dist,meio};pincaAnterior=dist;return;}
        // Pinça de verdade: zoom e arrasto do meio ao mesmo tempo.
        centroPinca=pincaInicio.meio;
        deslocamento={x:meio.x-pincaInicio.meio.x,y:meio.y-pincaInicio.meio.y};
        escalaPinca=Math.max(0.35,Math.min(3,dist/pincaInicio.dist));
        if(Math.abs(escalaPinca-1)>0.02||Math.abs(deslocamento.x)+Math.abs(deslocamento.y)>8)arrastou=true;
        aplicarTransformacao();
        return;
      }
      const dx=e.clientX-anterior.x,dy=e.clientY-anterior.y;
      const agora=performance.now(),dt=Math.max(1,agora-(ultimoMovimento||agora));
      velocidade={x:velocidade.x*.65+(dx/dt)*.35,y:velocidade.y*.65+(dy/dt)*.35};
      ultimoMovimento=agora;
      if(Math.abs(dx)+Math.abs(dy)>0){
        deslocamento.x+=dx;deslocamento.y+=dy;
        if(Math.abs(deslocamento.x)+Math.abs(deslocamento.y)>12)arrastou=true;
        aplicarTransformacao();
      }
    });
    const soltar=e=>{
      if(!ponteiros.has(e.pointerId))return;
      const eraPinca=pincaAtiva;
      ponteiros.delete(e.pointerId);
      // Causa do zoom que voltava: ao soltar o 1º dedo da pinça ainda resta
      // um ponteiro e o código retornava sem confirmar; ao soltar o 2º, a
      // escala era descartada e o mapa voltava ao tamanho anterior (travado).
      // Agora confirma a pinça já no 1º dedo que sai, uma única vez.
      if(eraPinca){
        const dx=deslocamento.x,dy=deslocamento.y,escala=escalaPinca,ancora=centroPinca?{x:centroPinca.x+dx,y:centroPinca.y+dy}:null;pincaInicio=null;
        limparTransformacao();pincaAnterior=null;pincaAtiva=false;
        if(centro&&Math.abs(escala-1)>0.02){
          if(dx||dy)moverPor(dx,dy);
          aplicarZoom(zoom+Math.log2(escala),ancora);
        }else if(dx||dy)moverPor(dx,dy);
        // O dedo que ficou vira âncora nova, sem pulo nem reaplicar o zoom.
        const restante=[...ponteiros.entries()][0];
        if(restante)ponteiros.set(restante[0],{...restante[1]});
        setTimeout(()=>{arrastou=false;},60);
        return;
      }
      if(ponteiros.size)return;
      const dx=deslocamento.x,dy=deslocamento.y;
      limparTransformacao();pincaAnterior=null;
      if(dx||dy)moverPor(dx,dy);
      // Inércia: soltou arrastando, o mapa desliza e para sozinho.
      if(arrastou&&Math.hypot(velocidade.x,velocidade.y)>0.28
         &&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        let vx=velocidade.x*16,vy=velocidade.y*16;
        const deslizar=()=>{vx*=.92;vy*=.92;
          if(Math.hypot(vx,vy)<.6||!centro){animacaoCamera=null;return;}
          moverPor(vx,vy);animacaoCamera=requestAnimationFrame(deslizar);};
        animacaoCamera=requestAnimationFrame(deslizar);
      }
      velocidade={x:0,y:0};
      setTimeout(()=>{arrastou=false;},60);
    };
    caixa.addEventListener('pointerup',soltar);
    caixa.addEventListener('pointercancel',soltar);
    window.addEventListener('pointerup',soltar);
    window.addEventListener('pointercancel',soltar);
    caixa.addEventListener('wheel',e=>{
      e.preventDefault();if(!centro)return;
      const r=caixa.getBoundingClientRect();
      animarZoom(Math.max(-1.2,Math.min(1.2,-e.deltaY*0.0022)),{x:e.clientX-r.left,y:e.clientY-r.top});
    },{passive:false});
    caixa.addEventListener('dblclick',e=>{
      if(e.target.closest('[data-pin],button,a,.mapa-card'))return;
      const r=caixa.getBoundingClientRect();
      animarZoom(1,{x:e.clientX-r.left,y:e.clientY-r.top});
    });
    $('mapaPins').addEventListener('click',e=>{
      if(arrastou)return;
      // Pins densos se sobrepõem: vale o item cujo centro está mais
      // perto do toque, não o que ficou por cima no desenho.
      let btn=e.target.closest('[data-pin]'),melhor=Infinity;
      $('mapaPins').querySelectorAll('[data-pin]').forEach(candidato=>{
        const r=candidato.getBoundingClientRect();
        const d=Math.hypot(e.clientX-(r.left+r.width/2),e.clientY-(r.top+r.height/2));
        if(d<melhor){melhor=d;btn=candidato;}
      });
      if(!btn||melhor>44)return;
      const p=estado.paradas.find(x=>x.id===btn.dataset.pin);
      if(p)mostrarCard(p);
    });
    $('mapaLegenda').addEventListener('click',e=>{
      const btn=e.target.closest('[data-filtro-mapa]');if(!btn)return;
      filtroMapa=btn.dataset.filtroMapa;desenhar();
    });
    $('btnMapaZoomMais').onclick=()=>animarZoom(1);
    $('btnMapaZoomMenos').onclick=()=>animarZoom(-1);
    $('btnMapaEnquadrar').onclick=()=>enquadrar(true);
    $('btnMapaTelaCheia').onclick=abrirTelaCheia;
    $('btnMapaVoltar').onclick=fecharTelaCheia;
    $('btnMapaInfo').onclick=()=>{const ajuda=$('mapaAjuda');ajuda.classList.toggle('oculto');$('btnMapaInfo').setAttribute('aria-expanded',String(!ajuda.classList.contains('oculto')));};
    $('btnMapaGps').onclick=()=>{
      if(!navigator.geolocation){alert('GPS não disponível neste navegador.');return;}
      navigator.geolocation.getCurrentPosition(pos=>{
        posicaoGps={lat:pos.coords.latitude,lng:pos.coords.longitude};
        movimentouMapa=true;animarCamera(Math.max(zoom,15),{...posicaoGps},480);
      },()=>alert('Não consegui o GPS — permita a localização no navegador.'),
      {enableHighAccuracy:true,timeout:15000});
    };
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&$('mapaPainel').classList.contains('tela-cheia'))fecharTelaCheia();
    });
    let redim=null;
    window.addEventListener('resize',()=>{clearTimeout(redim);redim=setTimeout(enquadrarSeSemMovimento,120);});
    // A caixa muda de altura sem resize da janela (barra do Chrome,
    // dvh, tela cheia): reenquadra/redesenha para pins, linha e blocos
    // nunca ficarem dessincronizados.
    if(typeof ResizeObserver!=='undefined'){
      // Nao descartar a primeira notificacao: ela pode ser justamente a
      // caixa ganhando o tamanho final (dvh/painel abrindo) — descartar
      // deixava o desenho do tamanho antigo na tela (print 17:29).
      new ResizeObserver(entradas=>{
        const t=entradas[0]&&entradas[0].contentRect;
        if(t&&tamanhoEnquadrado
           &&Math.abs(t.width-tamanhoEnquadrado.width)<=4
           &&Math.abs(t.height-tamanhoEnquadrado.height)<=4)return;
        clearTimeout(redim);redim=setTimeout(enquadrarSeSemMovimento,80);
      }).observe(caixa);
    }
    // Mapa que ficou visivel (rolou ate ele/painel abriu) reenquadra no
    // tamanho final, sem depender de resize.
    if(typeof IntersectionObserver!=='undefined'){
      new IntersectionObserver(entradas=>{
        if(entradas.some(e=>e.isIntersecting))enquadrarSeSemMovimento();
      },{threshold:0.2}).observe(caixa);
    }
  }
  global.MapaRota={
    iniciar,
    atualizar(novoEstado){
      estado=novoEstado;
      const chave=(estado.paradas||[]).map(p=>p.id).join(',');
      if(chave!==chaveRotaAtual){chaveRotaAtual=chave;movimentouMapa=false;}
      const caixa=$('mapaCaixa'),r=caixa?caixa.getBoundingClientRect():null;
      const visivel=r&&r.width>=50&&r.height>=50;
      if(!visivel){atualizarLegenda();return;}
      if(pontosRota().length&&(!centroValido(centro)||!movimentouMapa)){enquadrar();return;}
      if(centro)desenhar();else atualizarLegenda();
    },
    posicao(p){posicaoGps=p;if(centro)desenhar();},
    enquadrar,enquadrarSeSemMovimento,abrirTelaCheia,fecharTelaCheia,
    selecionar(id){const p=estado?estado.paradas.find(x=>x.id===id):null;if(p)mostrarCard(p);}
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);
  else iniciar();
})(typeof window!=='undefined'?window:this);
