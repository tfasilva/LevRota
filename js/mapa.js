'use strict';
/* LevRota — mapa da rota (renderizador próprio, sem biblioteca).
   Base cartográfica: OpenStreetMap (atribuição visível no mapa).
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
    const lng=x/escala*360-180;
    const n=Math.PI*(1-2*y/escala);
    const lat=180/Math.PI*Math.atan(0.5*(Math.exp(n)-Math.exp(-n)));
    return {lat,lng};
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
  const api={projetar,desprojetar,zoomParaCaber};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
  global.MapaRotaCore=api;

  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const temPonto=p=>!!(p&&typeof p.lat==='number'&&typeof p.lng==='number'&&isFinite(p.lat)&&isFinite(p.lng)&&!(p.lat===0&&p.lng===0));

  let estado=null, centro=null, zoom=14, jaEnquadrou=false;
  let filtroMapa='todas', selecionadaId=null, posicaoGps=null;
  // Sem movimentação do usuário, o mapa fica enquadrado na rota geral.
  // Arrastou/pinçou/zoom: destrava e preserva a vista dele (não volta sozinho).
  let movimentouMapa=false;
  // Fluidez: arrastar/pinçar só move as camadas por transform (GPU), sem
  // redesenhar blocos/pins a cada movimento; o redesenho é um só, ao soltar.
  let deslocamento={x:0,y:0}, escalaPinca=1, centroPinca=null, quadroPendente=false;
  const tilesCache=new Map();
  const ponteiros=new Map(); let arrastou=false, pincaAnterior=null, pincaAtiva=false;

  function pontosRota(){
    const pts=[];
    if(estado&&temPonto(estado.partida))pts.push(estado.partida);
    (estado?estado.paradas:[]).forEach(p=>{if(temPonto(p))pts.push(p);});
    return pts;
  }
  function enquadrar(){
    const caixa=$('mapaCaixa');if(!caixa)return;
    const pts=pontosRota();if(!pts.length)return;
    const r=caixa.getBoundingClientRect();
    // Painel escondido tem tamanho zero: enquadrar assim gravava zoom errado
    // e o mapa abria longe da rota. Só enquadra com a tela de verdade aberta.
    if(r.width<50||r.height<50)return;
    zoom=zoomParaCaber(pts,r.width,r.height);
    const ps=pts.map(p=>projetar(p.lat,p.lng,zoom));
    const cx=(Math.min(...ps.map(p=>p.x))+Math.max(...ps.map(p=>p.x)))/2;
    const cy=(Math.min(...ps.map(p=>p.y))+Math.max(...ps.map(p=>p.y)))/2;
    centro=desprojetar(cx,cy,zoom);
    jaEnquadrou=true;movimentouMapa=false;
    desenhar();
  }
  function enquadrarSeSemMovimento(){
    if(!movimentouMapa)enquadrar();else desenhar();
  }
  function paraTela(lat,lng){
    const caixa=$('mapaCaixa'),r=caixa.getBoundingClientRect();
    const p=projetar(lat,lng,zoom),c=projetar(centro.lat,centro.lng,zoom);
    return {x:p.x-c.x+r.width/2,y:p.y-c.y+r.height/2};
  }
  function desenhar(){
    if(quadroPendente)return;quadroPendente=true;
    requestAnimationFrame(()=>{quadroPendente=false;desenharAgora();});
  }
  function desenharAgora(){
    const caixa=$('mapaCaixa');if(!caixa||!centro)return;
    const r=caixa.getBoundingClientRect();
    if(r.width<10||r.height<10)return;
    // --- blocos do mapa (tiles) ---
    const c=projetar(centro.lat,centro.lng,zoom);
    const x0=c.x-r.width/2,y0=c.y-r.height/2;
    // Blocos no zoom inteiro de baixo, escalados para o zoom fracionário;
    // 1 bloco de margem em volta para arrastar sem mostrar fundo vazio.
    const zoomTile=Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,Math.floor(zoom)));
    const tamTile=TILE*Math.pow(2,zoom-zoomTile);
    const tx0=Math.floor(x0/tamTile)-1,tx1=Math.floor((x0+r.width)/tamTile)+1;
    const ty0=Math.floor(y0/tamTile)-1,ty1=Math.floor((y0+r.height)/tamTile)+1;
    const maxTile=Math.pow(2,zoomTile);
    const usados=new Set(),camadaTiles=$('mapaTiles');
    for(let tx=tx0;tx<=tx1;tx++)for(let ty=ty0;ty<=ty1;ty++){
      if(ty<0||ty>=maxTile)continue;
      const txNorm=((tx%maxTile)+maxTile)%maxTile;
      const chave=zoomTile+'/'+txNorm+'/'+ty+'@'+tx+','+ty;
      usados.add(chave);
      let img=tilesCache.get(chave);
      if(!img){
        img=document.createElement('img');img.className='mapa-tile';img.alt='';
        img.draggable=false;img.loading='lazy';img.decoding='async';
        img.src='https://tile.openstreetmap.org/'+zoomTile+'/'+txNorm+'/'+ty+'.png';
        tilesCache.set(chave,img);camadaTiles.appendChild(img);
      }
      img.style.width=tamTile+'px';img.style.height=tamTile+'px';
      img.style.left=(tx*tamTile-x0)+'px';img.style.top=(ty*tamTile-y0)+'px';
    }
    // Reaproveita os blocos já baixados; só sai o que ficou longe da tela.
    for(const [chave,img] of tilesCache)
      if(!usados.has(chave)){img.remove();tilesCache.delete(chave);}
    // --- linha da rota na ordem das paradas ---
    const paradas=estado?estado.paradas:[];
    const sequencia=[];
    if(estado&&temPonto(estado.partida))sequencia.push(estado.partida);
    paradas.forEach(p=>{if(temPonto(p))sequencia.push(p);});
    const linha=sequencia.map(p=>{const t=paraTela(p.lat,p.lng);return t.x.toFixed(1)+','+t.y.toFixed(1);}).join(' ');
    $('mapaLinha').setAttribute('viewBox',`0 0 ${r.width} ${r.height}`);
    $('mapaLinha').innerHTML=sequencia.length>1
      ?`<polyline points="${linha}" fill="none" stroke="#f2a900" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" opacity="0.92"/>
        <polyline points="${linha}" fill="none" stroke="#0b6e4f" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="1 7"/>`
      :'';
    // --- pins ---
    let pins='';
    if(estado&&temPonto(estado.partida)){
      const t=paraTela(estado.partida.lat,estado.partida.lng);
      pins+=`<button class="mapa-pin partida" style="left:${t.x}px;top:${t.y}px" title="Ponto de partida" aria-label="Ponto de partida">🏠</button>`;
    }
    // Mesmo ponto com vários pacotes: pin "+N" (N a mais), como no aplicativo.
    const mesmoPonto={};
    paradas.forEach(p=>{if(temPonto(p)){const k=p.lat.toFixed(6)+','+p.lng.toFixed(6);
      (mesmoPonto[k]=mesmoPonto[k]||[]).push(p);}});
    paradas.forEach((p,i)=>{
      if(!temPonto(p))return;
      if(filtroMapa!=='todas'&&p.status!==filtroMapa)return;
      const t=paraTela(p.lat,p.lng);
      if(t.x<-60||t.y<-60||t.x>r.width+60||t.y>r.height+60)return;
      const grupo=mesmoPonto[p.lat.toFixed(6)+','+p.lng.toFixed(6)]||[];
      const extras=grupo.filter(x=>x.status==='pendente').length-1;
      const rotulo=p.status==='entregue'?'✓':p.status==='falhou'?'✕'
        :(extras>0&&p.id!==selecionadaId&&grupo.find(x=>x.status==='pendente')===p?'+'+extras:String(i+1));
      pins+=`<button class="mapa-pin ${p.status}${p.id===selecionadaId?' selecionada':''}"
        data-pin="${p.id}" style="left:${t.x}px;top:${t.y}px;z-index:${p.status==='pendente'?30:20}"
        aria-label="Parada ${i+1}: ${esc(p.address)}"><span>${rotulo}</span></button>`;
    });
    if(posicaoGps){
      const t=paraTela(posicaoGps.lat,posicaoGps.lng);
      pins+=`<div class="mapa-gps" style="left:${t.x}px;top:${t.y}px" title="Você está aqui"></div>`;
    }
    $('mapaPins').innerHTML=pins;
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
    const destino=p.lat+','+p.lng;
    const codigos=(p.codes&&p.codes.length?p.codes:(p.code?[p.code]:[]));
    const ordens=(typeof RotaCore!=='undefined'&&RotaCore.ordensPacote)?RotaCore.ordensPacote(p):[];
    const cfg=estado.cfg||{};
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
            <a class="btn" target="_blank" rel="noopener" href="https://waze.com/ul?ll=${destino}&navigate=yes">Waze</a>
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
  function abrirTelaCheia(){
    $('mapaPainel').classList.add('tela-cheia');
    document.body.classList.add('mapa-aberto');
    // Sem movimentação, abre enquadrado na rota geral; se ele já mexeu,
    // a vista fica destravada do jeito que ele deixou.
    requestAnimationFrame(()=>requestAnimationFrame(enquadrarSeSemMovimento));
  }
  function aplicarTransformacao(){
    const t=escalaPinca!==1&&centroPinca
      ?`translate(${centroPinca.x}px,${centroPinca.y}px) scale(${escalaPinca}) translate(${-centroPinca.x}px,${-centroPinca.y}px) translate(${deslocamento.x}px,${deslocamento.y}px)`
      :`translate3d(${deslocamento.x}px,${deslocamento.y}px,0)`;
    ['mapaTiles','mapaLinha','mapaPins'].forEach(id=>{const el=$(id);if(el)el.style.transform=t;});
  }
  function limparTransformacao(){
    deslocamento={x:0,y:0};escalaPinca=1;centroPinca=null;
    ['mapaTiles','mapaLinha','mapaPins'].forEach(id=>{const el=$(id);if(el)el.style.transform='';});
  }
  function fecharTelaCheia(){
    $('mapaPainel').classList.remove('tela-cheia');
    document.body.classList.remove('mapa-aberto');
    requestAnimationFrame(enquadrarSeSemMovimento);
  }
  function iniciar(){
    const caixa=$('mapaCaixa');if(!caixa)return;
    caixa.addEventListener('pointerdown',e=>{
      // Causa do item bugado: capturar o ponteiro na caixa roubava o
      // clique do pin (e dos botões da ficha/controles) — o toque era
      // redirecionado para a caixa e a informação não abria. Só captura
      // arrastando pelo fundo do mapa; pin/controle/ficha recebem o
      // clique normalmente e arrastar a partir do pin continua movendo.
      const interativo=e.target.closest('[data-pin],button,a,.mapa-card,.mapa-proxima');
      if(!interativo){try{caixa.setPointerCapture(e.pointerId);}catch(_){}}
      ponteiros.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(ponteiros.size===1){arrastou=false;deslocamento={x:0,y:0};pincaAtiva=false;}
      if(ponteiros.size===2)pincaAtiva=true;
      pincaAnterior=null;
    });
    caixa.addEventListener('pointermove',e=>{
      if(!ponteiros.has(e.pointerId)||!centro)return;
      const anterior=ponteiros.get(e.pointerId);
      ponteiros.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(ponteiros.size===2){
        const [a,b]=[...ponteiros.values()];
        const dist=Math.hypot(a.x-b.x,a.y-b.y);
        if(!pincaAnterior){pincaAnterior=dist;return;}
        const r=caixa.getBoundingClientRect();
        centroPinca={x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top};
        escalaPinca=Math.max(0.4,Math.min(2.6,dist/pincaAnterior));
        if(Math.abs(escalaPinca-1)>0.02)arrastou=true;
        aplicarTransformacao();
        return;
      }
      const dx=e.clientX-anterior.x,dy=e.clientY-anterior.y;
      if(Math.abs(dx)+Math.abs(dy)>0){
        deslocamento.x+=dx;deslocamento.y+=dy;
        if(Math.abs(deslocamento.x)+Math.abs(deslocamento.y)>12)arrastou=true;
        aplicarTransformacao();
      }
    });
    const soltar=e=>{
      const eraPinca=pincaAtiva;
      ponteiros.delete(e.pointerId);
      // Causa do zoom que voltava: ao soltar o 1º dedo da pinça ainda resta
      // um ponteiro e o código retornava sem confirmar; ao soltar o 2º, a
      // escala era descartada e o mapa voltava ao tamanho anterior (travado).
      // Agora confirma a pinça já no 1º dedo que sai, uma única vez.
      if(eraPinca){
        const dx=deslocamento.x,dy=deslocamento.y,escala=escalaPinca,ancora=centroPinca;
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
      setTimeout(()=>{arrastou=false;},60);
    };
    caixa.addEventListener('pointerup',soltar);
    caixa.addEventListener('pointercancel',soltar);
    caixa.addEventListener('wheel',e=>{
      e.preventDefault();if(!centro)return;
      const r=caixa.getBoundingClientRect();
      aplicarZoom(zoom+(e.deltaY<0?1:-1),{x:e.clientX-r.left,y:e.clientY-r.top});
    },{passive:false});
    caixa.addEventListener('dblclick',e=>{
      if(e.target.closest('[data-pin],button,a,.mapa-card'))return;
      const r=caixa.getBoundingClientRect();
      aplicarZoom(zoom+1,{x:e.clientX-r.left,y:e.clientY-r.top});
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
    $('btnMapaZoomMais').onclick=()=>aplicarZoom(zoom+1);
    $('btnMapaZoomMenos').onclick=()=>aplicarZoom(zoom-1);
    $('btnMapaEnquadrar').onclick=enquadrar;
    $('btnMapaTelaCheia').onclick=abrirTelaCheia;
    $('btnMapaVoltar').onclick=fecharTelaCheia;
    $('btnMapaInfo').onclick=()=>{const ajuda=$('mapaAjuda');ajuda.classList.toggle('oculto');$('btnMapaInfo').setAttribute('aria-expanded',String(!ajuda.classList.contains('oculto')));};
    $('btnMapaGps').onclick=()=>{
      if(!navigator.geolocation){alert('GPS não disponível neste navegador.');return;}
      navigator.geolocation.getCurrentPosition(pos=>{
        posicaoGps={lat:pos.coords.latitude,lng:pos.coords.longitude};
        centro={...posicaoGps};if(zoom<15)zoom=15;movimentouMapa=true;desenhar();
      },()=>alert('Não consegui o GPS — permita a localização no navegador.'),
      {enableHighAccuracy:true,timeout:15000});
    };
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&$('mapaPainel').classList.contains('tela-cheia'))fecharTelaCheia();
    });
    let redim=null;
    window.addEventListener('resize',()=>{clearTimeout(redim);redim=setTimeout(enquadrarSeSemMovimento,120);});
  }
  global.MapaRota={
    iniciar,
    atualizar(novoEstado){
      estado=novoEstado;
      const caixa=$('mapaCaixa'),r=caixa?caixa.getBoundingClientRect():null;
      const visivel=r&&r.width>=50&&r.height>=50;
      if(!visivel){atualizarLegenda();return;}
      if(pontosRota().length&&(!centro||!movimentouMapa)){enquadrar();return;}
      if(centro)desenhar();else atualizarLegenda();
    },
    posicao(p){posicaoGps=p;if(centro)desenhar();},
    enquadrar,enquadrarSeSemMovimento,abrirTelaCheia,fecharTelaCheia,
    selecionar(id){const p=estado?estado.paradas.find(x=>x.id===id):null;if(p)mostrarCard(p);}
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);
  else iniciar();
})(typeof window!=='undefined'?window:this);
