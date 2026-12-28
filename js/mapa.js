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
  function zoomParaCaber(pontos,largura,altura,margem){
    if(!pontos.length)return 13;
    if(pontos.length===1)return 16;
    margem=margem==null?56:margem;
    for(let z=ZOOM_MAX;z>=ZOOM_MIN;z--){
      const ps=pontos.map(p=>projetar(p.lat,p.lng,z));
      const xs=ps.map(p=>p.x),ys=ps.map(p=>p.y);
      if(Math.max(...xs)-Math.min(...xs)<=Math.max(60,largura-margem*2)&&
         Math.max(...ys)-Math.min(...ys)<=Math.max(60,altura-margem*2))return z;
    }
    return ZOOM_MIN;
  }
  const api={projetar,desprojetar,zoomParaCaber};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
  global.MapaRotaCore=api;

  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const temPonto=p=>p&&isFinite(p.lat)&&isFinite(p.lng);

  let estado=null, centro=null, zoom=14, jaEnquadrou=false;
  let filtroMapa='todas', selecionadaId=null, posicaoGps=null;
  const ponteiros=new Map(); let arrastou=false, pincaAnterior=null;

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
    zoom=zoomParaCaber(pts,r.width,r.height);
    const ps=pts.map(p=>projetar(p.lat,p.lng,zoom));
    const cx=(Math.min(...ps.map(p=>p.x))+Math.max(...ps.map(p=>p.x)))/2;
    const cy=(Math.min(...ps.map(p=>p.y))+Math.max(...ps.map(p=>p.y)))/2;
    centro=desprojetar(cx,cy,zoom);
    jaEnquadrou=true;
    desenhar();
  }
  function paraTela(lat,lng){
    const caixa=$('mapaCaixa'),r=caixa.getBoundingClientRect();
    const p=projetar(lat,lng,zoom),c=projetar(centro.lat,centro.lng,zoom);
    return {x:p.x-c.x+r.width/2,y:p.y-c.y+r.height/2};
  }
  function desenhar(){
    const caixa=$('mapaCaixa');if(!caixa||!centro)return;
    const r=caixa.getBoundingClientRect();
    if(r.width<10||r.height<10)return;
    // --- blocos do mapa (tiles) ---
    const c=projetar(centro.lat,centro.lng,zoom);
    const x0=c.x-r.width/2,y0=c.y-r.height/2;
    const tx0=Math.floor(x0/TILE),tx1=Math.floor((x0+r.width)/TILE);
    const ty0=Math.floor(y0/TILE),ty1=Math.floor((y0+r.height)/TILE);
    const maxTile=Math.pow(2,zoom);
    let html='';
    for(let tx=tx0;tx<=tx1;tx++)for(let ty=ty0;ty<=ty1;ty++){
      if(ty<0||ty>=maxTile)continue;
      const txNorm=((tx%maxTile)+maxTile)%maxTile;
      html+=`<img class="mapa-tile" alt="" draggable="false" loading="lazy"
        src="https://tile.openstreetmap.org/${zoom}/${txNorm}/${ty}.png"
        style="left:${tx*TILE-x0}px;top:${ty*TILE-y0}px">`;
    }
    $('mapaTiles').innerHTML=html;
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
  }
  function evitarMaps(){const cfg=(estado&&estado.cfg)||{};const a=[];if(cfg.evitarPedagio)a.push('tolls');if(cfg.evitarBalsa)a.push('ferries');return a.length?'&avoid='+a.join('|'):'';}
  function mostrarCard(p){
    selecionadaId=p?p.id:null;
    const card=$('mapaCard');
    if(!p){card.classList.add('oculto');desenhar();return;}
    const i=estado.paradas.findIndex(x=>x.id===p.id);
    const destino=p.lat+','+p.lng;
    const selo=p.status==='entregue'?'✅ Entregue':p.status==='falhou'?'✕ Não entregue':'⏳ Pendente';
    card.innerHTML=`
      <button class="mapa-card-fechar" id="mapaCardFechar" aria-label="Fechar">✕</button>
      <div class="mapa-card-cab"><span class="mapa-card-num ${p.status}">${p.status==='entregue'?'✓':p.status==='falhou'?'✕':i+1}</span>
        <div><strong>Parada ${i+1} de ${estado.paradas.length}</strong><small>${selo}${p.tipo==='coleta'?' · 🔙 Coleta':' · 📦 Entrega'} · 📦 ${p.packages||1} pacote(s)${p.paradaOriginal?' · 📍 Stop '+esc(p.paradaOriginal):''}${(RotaCore.ordensPacote&&RotaCore.ordensPacote(p).length)?' · 📦 Ordem do pacote '+RotaCore.ordensPacote(p).map(n=>'#'+n).join(', '):''}${(p.codes&&p.codes.length?p.codes:(p.code?[p.code]:[])).length?'<br>🏷️ '+(p.codes&&p.codes.length?p.codes:[p.code]).map(esc).join(' · '):''}</small></div></div>
      <p class="mapa-card-end">${esc(p.address)}${p.name?'<br>👤 '+esc(p.name):''}${p.window?'<br>🕐 '+esc(p.window):''}${p.note?'<br>📝 '+esc(p.note):''}</p>
      <div class="mapa-card-acoes">
        <a class="btn primario" target="_blank" rel="noopener" href="https://waze.com/ul?ll=${destino}&navigate=yes">🧭 Waze</a>
        <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${destino}&travelmode=driving${evitarMaps()}">🗺️ Maps</a>
        <button class="btn" id="mapaCardLista">📋 Ver na lista</button>
      </div>`;
    card.classList.remove('oculto');
    $('mapaCardFechar').onclick=()=>mostrarCard(null);
    $('mapaCardLista').onclick=()=>{
      fecharTelaCheia();
      const el=[...document.querySelectorAll('#listaParadas .parada')][i];
      if(el){el.scrollIntoView({behavior:'smooth',block:'center'});
        el.style.outline='3px solid var(--marca)';setTimeout(()=>el.style.outline='',2500);}
    };
    desenhar();
  }
  function aplicarZoom(novoZoom,ancora){
    novoZoom=Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,novoZoom));
    if(novoZoom===zoom||!centro)return;
    const caixa=$('mapaCaixa'),r=caixa.getBoundingClientRect();
    const ax=ancora?ancora.x:r.width/2, ay=ancora?ancora.y:r.height/2;
    const cAntes=projetar(centro.lat,centro.lng,zoom);
    const pontoMundo={x:cAntes.x-r.width/2+ax,y:cAntes.y-r.height/2+ay};
    const geo=desprojetar(pontoMundo.x,pontoMundo.y,zoom);
    zoom=novoZoom;
    const pNovo=projetar(geo.lat,geo.lng,zoom);
    centro=desprojetar(pNovo.x-ax+r.width/2,pNovo.y-ay+r.height/2,zoom);
    desenhar();
  }
  function moverPor(dx,dy){
    const caixa=$('mapaCaixa'),r=caixa.getBoundingClientRect();
    const c=projetar(centro.lat,centro.lng,zoom);
    centro=desprojetar(c.x-dx,c.y-dy,zoom);
    desenhar();
  }
  function abrirTelaCheia(){
    $('mapaPainel').classList.add('tela-cheia');
    document.body.classList.add('mapa-aberto');
    requestAnimationFrame(()=>{if(!jaEnquadrou)enquadrar();else desenhar();});
  }
  function fecharTelaCheia(){
    $('mapaPainel').classList.remove('tela-cheia');
    document.body.classList.remove('mapa-aberto');
    requestAnimationFrame(desenhar);
  }
  function iniciar(){
    const caixa=$('mapaCaixa');if(!caixa)return;
    caixa.addEventListener('pointerdown',e=>{
      caixa.setPointerCapture(e.pointerId);
      ponteiros.set(e.pointerId,{x:e.clientX,y:e.clientY});
      arrastou=false;pincaAnterior=null;
    });
    caixa.addEventListener('pointermove',e=>{
      if(!ponteiros.has(e.pointerId)||!centro)return;
      const anterior=ponteiros.get(e.pointerId);
      ponteiros.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(ponteiros.size===2){
        const [a,b]=[...ponteiros.values()];
        const dist=Math.hypot(a.x-b.x,a.y-b.y);
        if(pincaAnterior&&Math.abs(dist-pincaAnterior)>24){
          const r=caixa.getBoundingClientRect();
          aplicarZoom(zoom+(dist>pincaAnterior?1:-1),
            {x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top});
          pincaAnterior=dist;arrastou=true;
        }else if(!pincaAnterior)pincaAnterior=dist;
        return;
      }
      const dx=e.clientX-anterior.x,dy=e.clientY-anterior.y;
      if(Math.abs(dx)+Math.abs(dy)>2){arrastou=true;moverPor(dx,dy);}
    });
    const soltar=e=>{ponteiros.delete(e.pointerId);pincaAnterior=null;};
    caixa.addEventListener('pointerup',soltar);
    caixa.addEventListener('pointercancel',soltar);
    caixa.addEventListener('wheel',e=>{
      e.preventDefault();if(!centro)return;
      const r=caixa.getBoundingClientRect();
      aplicarZoom(zoom+(e.deltaY<0?1:-1),{x:e.clientX-r.left,y:e.clientY-r.top});
    },{passive:false});
    caixa.addEventListener('dblclick',e=>{
      const r=caixa.getBoundingClientRect();
      aplicarZoom(zoom+1,{x:e.clientX-r.left,y:e.clientY-r.top});
    });
    $('mapaPins').addEventListener('click',e=>{
      if(arrastou)return;
      const btn=e.target.closest('[data-pin]');if(!btn)return;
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
    $('btnMostrarMapa').onclick=abrirTelaCheia;
    $('btnMapaVoltar').onclick=fecharTelaCheia;
    $('btnMapaInfo').onclick=()=>$('mapaAjuda').classList.toggle('oculto');
    $('btnMapaGps').onclick=()=>{
      if(!navigator.geolocation){alert('GPS não disponível neste navegador.');return;}
      navigator.geolocation.getCurrentPosition(pos=>{
        posicaoGps={lat:pos.coords.latitude,lng:pos.coords.longitude};
        centro={...posicaoGps};if(zoom<15)zoom=15;desenhar();
      },()=>alert('Não consegui o GPS — permita a localização no navegador.'),
      {enableHighAccuracy:true,timeout:15000});
    };
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&$('mapaPainel').classList.contains('tela-cheia'))fecharTelaCheia();
    });
    let redim=null;
    window.addEventListener('resize',()=>{clearTimeout(redim);redim=setTimeout(desenhar,120);});
  }
  global.MapaRota={
    iniciar,
    atualizar(novoEstado){
      estado=novoEstado;
      if(!centro&&pontosRota().length){enquadrar();return;}
      if(centro)desenhar();else atualizarLegenda();
    },
    posicao(p){posicaoGps=p;if(centro)desenhar();},
    enquadrar,abrirTelaCheia
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);
  else iniciar();
})(typeof window!=='undefined'?window:this);
