'use strict';
/* LevRota — mapa da rota refeito de forma assertiva (28/12 17:44:
   "nada está batendo nesse mapa, a linha não está seguindo os caminhos
   da rua, os pontos não encaixam, refaz tudo").
   SUPERFÍCIE ÚNICA: blocos, linha e pins são desenhados no MESMO canvas,
   na mesma passada, com a MESMA projeção — não existe camada separada
   (div/SVG/botões) para dessincronizar, esticar ou ficar com transform
   velho, que foi a família de bug dos prints das 17:24–17:43.
   LINHA PELAS RUAS: o caminho entre as paradas (na ordem otimizada,
   sem reordenar) vem do roteador OSRM sobre OpenStreetMap; sem conexão
   ou sem resposta, cai para a ligação direta e tenta de novo depois.
   Modelo dele: pins em gota numerados, filtros acima do mapa, controles
   separados, base clara estilo Google Maps (blocos OpenStreetMap sem
   chave, atribuição visível), balão numerado que fica VERDE quando
   entrega e VERMELHO quando não entrega (pendente amarelo, como ele
   definiu), arrastar/pinça/roda, tela cheia, GPS e ficha ao tocar.
   Ao marcar na ficha, avança para a próxima pendente e dispara a
   notificação interativa (Desfazer) — vídeo analisado em 28/12 18:57. */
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
  // Ponto de tela único: linha, pin e bloco leem esta mesma conta.
  function pontoTela(lat,lng,centro,zoom,largura,altura){
    const p=projetar(lat,lng,zoom),c=projetar(centro.lat,centro.lng,zoom);
    return {x:p.x-c.x+largura/2,y:p.y-c.y+altura/2};
  }
  // --- caminho pelas ruas (OSRM): funções puras, testáveis ---
  // Trechos de até 21 pontos sobrepostos no ponto de junção: 80 paradas
  // viram 4 pedidos, não 79. A ordem é a da rota otimizada; o OSRM só
  // desenha o caminho pelas ruas entre um ponto e o seguinte.
  function dividirTrechos(pontos,maxPontos){
    maxPontos=maxPontos||21;
    if(pontos.length<2)return[];
    const trechos=[];
    for(let i=0;i<pontos.length-1;i+=maxPontos-1)
      trechos.push(pontos.slice(i,Math.min(pontos.length,i+maxPontos)));
    return trechos;
  }
  function assinaturaPontos(pontos){
    return pontos.map(p=>p.lat.toFixed(6)+','+p.lng.toFixed(6)).join(';');
  }
  function urlRotaOsrm(trecho){
    const coords=trecho.map(p=>p.lng.toFixed(6)+','+p.lat.toFixed(6)).join(';');
    return 'https://router.project-osrm.org/route/v1/driving/'+coords
      +'?overview=full&geometries=geojson&steps=true&alternatives=false'
      +'&continue_straight=false';
  }
  // Pernas da resposta: uma polilinha por trecho entre duas paradas
  // seguidas, juntando os passos da perna sem repetir o ponto de junção.
  function pernasDaRespostaOsrm(json){
    if(!json||json.code!=='Ok'||!json.routes||!json.routes[0]
       ||!Array.isArray(json.routes[0].legs))return null;
    return json.routes[0].legs.map(perna=>{
      const pts=[];
      (perna.steps||[]).forEach(passo=>{
        const coords=passo.geometry&&passo.geometry.coordinates;
        if(!Array.isArray(coords))return;
        coords.forEach(([lng,lat])=>{
          const ultimo=pts[pts.length-1];
          if(!ultimo||Math.abs(ultimo.lat-lat)>1e-7||Math.abs(ultimo.lng-lng)>1e-7)
            pts.push({lat,lng});
        });
      });
      return pts;
    });
  }
  // Margem desenhada alem da caixa (overscan): arrastar/pincar move o
  // canvas por transform e revela a area vizinha — sem margem, aparecia
  // faixa vazia/preta carregando (print 28/12 17:57). Com margem, o que
  // aparece ja esta desenhado e os blocos ao redor ja foram pedidos.
  function margemDesenho(largura,altura){
    return Math.round(Math.max(256,Math.min(512,Math.max(largura,altura)*0.6)));
  }
  // Bloco pai (zoom menor) que cobre este bloco: enquanto o bloco do
  // zoom atual carrega, desenha o pedaco do pai ja em cache em vez de
  // deixar buraco no mapa.
  function blocoPai(tx,ty,nivel){
    const f=Math.pow(2,nivel),sub=TILE/f;
    return {tx:Math.floor(tx/f),ty:Math.floor(ty/f),
      sx:(tx%f)*sub,sy:(ty%f)*sub,sub};
  }
  // Lado da rua onde o numero bate (pedido 28/12 17:58): comparando o
  // ponto da parada com o sentido da rota na rua, diz se a casa fica do
  // lado esquerdo ou direito de quem vem dirigindo a rota.
  function ladoDaRua(ponto,a,b){
    const kx=Math.cos(ponto.lat*Math.PI/180);
    const dx=(b.lng-a.lng)*kx,dy=b.lat-a.lat;
    const px=(ponto.lng-a.lng)*kx,py=ponto.lat-a.lat;
    const cruz=dx*py-dy*px;
    const comp=Math.hypot(dx,dy);
    if(!comp||Math.abs(cruz)/comp<1e-7)return 'sobre';
    return cruz>0?'esquerdo':'direito';
  }
  // Ponto mais perto num segmento de tela + lado (para encostar o balao
  // no lado certo da rua, sem sair do endereco).
  function pertoDoSegmento(p,a,b){
    const dx=b.x-a.x,dy=b.y-a.y;
    const comp2=dx*dx+dy*dy;
    const t=comp2?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/comp2)):0;
    const q={x:a.x+dx*t,y:a.y+dy*t};
    const dist=Math.hypot(p.x-q.x,p.y-q.y);
    const comp=Math.sqrt(comp2)||1;
    // Perpendicular apontando para o lado do ponto; ponto sobre a linha
    // usa a esquerda do sentido da rota como referencia visual.
    let nx=-dy/comp,ny=dx/comp;
    if((p.x-q.x)*nx+(p.y-q.y)*ny<0){nx=-nx;ny=-ny;}
    return {q,dist,nx,ny};
  }
  // Padrao unico do balao (28/12 18:24, "ainda esta sem padrao"): o
  // ponto fica na rua (projecao na rota), a ligacao tem SEMPRE o mesmo
  // comprimento e sai perpendicular a rua, para o lado onde o numero
  // bate; a ponta do balao fica sempre a essa mesma distancia do ponto
  // da rua. Antes a ponta ia ate o ponto exato do endereco e a ligacao
  // mudava de tamanho a cada parada (uma encostada, outra longe, dentro
  // do quarteirao) — sem padrao nenhum.
  function posicaoBalaoPadrao(t,perto,comprimento){
    const comp=comprimento||16;
    if(!perto)return {pontoRua:{x:t.x,y:t.y},ponta:{x:t.x,y:t.y-comp}};
    return {pontoRua:perto.q,
      ponta:{x:perto.q.x+perto.nx*comp,y:perto.q.y+perto.ny*comp}};
  }
  // 18:30 "o ponto ficou em cima do numero" / "quando for assim,
  // oculta o ponto, so quando ficar em cima": o balao fica em pe e,
  // quando o lado da rua e para baixo ou para o lado, o corpo sobe
  // por cima do ponto da rua. Nesse caso o ponto nao e desenhado —
  // so nesse caso; nos demais, ponto em todos, no padrao.
  function pontoSobBalao(ponto,centros,raio){
    return centros.some(c=>Math.hypot(ponto.x-c.x,ponto.y-c.y)<raio);
  }
  // Cor do balao pela situacao (28/12 18:57, video dele): entregue
  // VERDE, nao entregue VERMELHO, pendente AMARELO (regra dele das
  // 16:28). Antes era invertido na raiz: pendente verde e entregue
  // cinza — o balao nao dizia o que ja foi feito. O numero continua
  // no balao em todos os estados, como no video.
  function corBalao(status){
    return status==='entregue'?'#1b8a4b'
      :(status==='falhou'||status==='devolvido')?'#c62828':'#f2a900';
  }
  function corTextoBalao(status){
    return (status==='entregue'||status==='falhou'||status==='devolvido')
      ?'#fff':'#3d2e00';
  }
  const api={projetar,desprojetar,zoomParaCaber,interpolarCamera,centroValido,
    pontoTela,dividirTrechos,assinaturaPontos,urlRotaOsrm,pernasDaRespostaOsrm,
    margemDesenho,blocoPai,ladoDaRua,pertoDoSegmento,posicaoBalaoPadrao,pontoSobBalao,
    corBalao,corTextoBalao};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
  global.MapaRotaCore=api;

  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const temPonto=p=>!!(p&&typeof p.lat==='number'&&typeof p.lng==='number'&&isFinite(p.lat)&&isFinite(p.lng)&&!(p.lat===0&&p.lng===0));

  let estado=null, centro=null, zoom=14, jaEnquadrou=false;
  let filtroMapa='todas', selecionadaId=null, posicaoGps=null;
  let fichaExpandida=false, fichaAbertaId=null;
  // Sem movimentação do usuário, o mapa fica enquadrado na rota geral.
  // Arrastou/pinçou/zoom: destrava e preserva a vista dele (não volta sozinho).
  let movimentouMapa=false, chaveRotaAtual='';
  let tamanhoEnquadrado=null;
  // Fluidez: arrastar/pinçar só move as camadas por transform (GPU), sem
  // redesenhar blocos/pins a cada movimento; o redesenho é um só, ao soltar.
  let deslocamento={x:0,y:0}, escalaPinca=1, centroPinca=null, quadroPendente=false;
  let margemCanvas=0; // overscan do ultimo desenho (px alem da caixa)
  const tilesCache=new Map();const falhasTile=new Map();
  // Geometria pelas ruas da rota atual e posições dos pins no último
  // desenho (o toque usa exatamente onde o pin foi desenhado).
  let geometriaRuas=null,buscandoGeometria='',falhaGeometriaEm=0,timerGeometria=null;
  let pinsNaTela=[];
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
  function paraTela(lat,lng,r){
    // Sem medir a caixa a cada pin: medir força layout e trava o celular.
    r=r||$('mapaCaixa').getBoundingClientRect();
    return pontoTela(lat,lng,centro,zoom,r.width,r.height);
  }
  function sequenciaRota(){
    const paradas=estado?estado.paradas:[];
    const sequencia=[];
    if(partidaNaRota())sequencia.push({p:estado.partida,status:'partida',i:-1});
    paradas.forEach((p,i)=>{if(temPonto(p))sequencia.push({p,status:p.status,i});});
    return sequencia;
  }
  // Busca o caminho pelas ruas (OSRM) para a sequência atual. Cache em
  // memória + aparelho pela assinatura dos pontos: reabrir a mesma rota
  // não pede de novo. Falha (sem conexão/servidor) mantém a ligação
  // direta no desenho e tenta outra vez depois de um respiro.
  function garantirGeometriaRuas(sequencia){
    if(sequencia.length<2)return null;
    const pontos=sequencia.map(x=>x.p);
    const assinatura=assinaturaPontos(pontos);
    if(geometriaRuas&&geometriaRuas.assinatura===assinatura)
      return geometriaRuas.pernas;
    if(buscandoGeometria===assinatura)return null;
    if(Date.now()-falhaGeometriaEm<30000)return null;
    try{
      const salvo=JSON.parse(localStorage.getItem('levrota-geometria-rota')||'null');
      if(salvo&&salvo.assinatura===assinatura
         &&Array.isArray(salvo.pernas)&&salvo.pernas.length===pontos.length-1){
        geometriaRuas=salvo;return salvo.pernas;
      }
    }catch(_){}
    clearTimeout(timerGeometria);
    timerGeometria=setTimeout(async()=>{
      if(buscandoGeometria===assinatura)return;
      buscandoGeometria=assinatura;
      try{
        const pernas=[];
        for(const trecho of dividirTrechos(pontos)){
          const resp=await fetch(urlRotaOsrm(trecho),
            typeof AbortSignal!=='undefined'&&AbortSignal.timeout
              ?{signal:AbortSignal.timeout(15000)}:undefined);
          if(!resp.ok)throw new Error('osrm '+resp.status);
          const pernasTrecho=pernasDaRespostaOsrm(await resp.json());
          if(!pernasTrecho||pernasTrecho.length!==trecho.length-1)
            throw new Error('osrm sem pernas');
          pernas.push(...pernasTrecho);
        }
        if(pernas.length!==pontos.length-1)throw new Error('osrm incompleto');
        geometriaRuas={assinatura,pernas};
        try{localStorage.setItem('levrota-geometria-rota',
          JSON.stringify(geometriaRuas));}catch(_){}
      }catch(_){falhaGeometriaEm=Date.now();}
      buscandoGeometria='';
      desenhar();
    },250);
    return null;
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
    // ===== SUPERFÍCIE ÚNICA: um canvas só desenha blocos, linha e pins
    // na mesma passada e com a mesma projeção (pontoTela). Não há camada
    // separada para dessincronizar — o pin nasce exatamente no vértice
    // da linha e sobre a rua do bloco (refeito 28/12 17:44).
    const canvas=$('mapaCanvas');if(!canvas)return;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    // Overscan: o canvas e maior que a caixa e ja nasce com o entorno
    // desenhado. Arrastar/pincar (transform) revela mapa de verdade, nao
    // faixa preta/vazia esperando bloco carregar (print 28/12 17:57).
    const margem=margemDesenho(r.width,r.height);margemCanvas=margem;
    canvas.style.left=-margem+'px';canvas.style.top=-margem+'px';
    canvas.style.width=(r.width+2*margem)+'px';
    canvas.style.height=(r.height+2*margem)+'px';
    const larguraPx=Math.round((r.width+2*margem)*dpr);
    const alturaPx=Math.round((r.height+2*margem)*dpr);
    if(canvas.width!==larguraPx||canvas.height!==alturaPx){
      canvas.width=larguraPx;canvas.height=alturaPx;}
    const ctx=canvas.getContext('2d');
    // Origem nas coordenadas da caixa: pontoTela/pins nao mudam.
    ctx.setTransform(dpr,0,0,dpr,margem*dpr,margem*dpr);
    const sateliteAtivo=!!(estado&&estado.cfg&&estado.cfg.mapaSatelite);
    ctx.fillStyle=sateliteAtivo?'#202124':'#e8eaed';
    ctx.fillRect(-margem,-margem,r.width+2*margem,r.height+2*margem);
    const atribuicao=document.querySelector('.mapa-atribuicao');
    if(atribuicao){
      const textoAtrib=sateliteAtivo?'Imagens © Esri · Rotas OSRM':'© OpenStreetMap · Rotas OSRM';
      if(atribuicao.textContent!==textoAtrib){
        atribuicao.textContent=textoAtrib;
        atribuicao.href=sateliteAtivo
          ?'https://www.esri.com/en-us/legal/terms/data-attributions'
          :'https://www.openstreetmap.org/copyright';}}
    const btnCamadas=$('btnMapaCamadas');
    if(btnCamadas){btnCamadas.setAttribute('aria-pressed',String(sateliteAtivo));
      btnCamadas.textContent=sateliteAtivo?'🗺️':'🛰️';
      btnCamadas.title=sateliteAtivo?'Camadas: voltar para ruas':'Camadas: ver satélite';}
    const c=projetar(centro.lat,centro.lng,zoom);
    const x0=c.x-r.width/2,y0=c.y-r.height/2;
    // --- blocos das ruas (OpenStreetMap, sem chave) ---
    // Faixa cobre a caixa + margem: os blocos vizinhos sao pedidos antes
    // de o dedo chegar neles (pre-carregamento ao redor da vista).
    const zoomTile=Math.max(ZOOM_MIN,Math.min(ZOOM_MAX,Math.round(zoom)));
    const tamTile=TILE*Math.pow(2,zoom-zoomTile);
    const tx0=Math.floor((x0-margem)/tamTile),tx1=Math.floor((x0+r.width+margem)/tamTile);
    const ty0=Math.floor((y0-margem)/tamTile),ty1=Math.floor((y0+r.height+margem)/tamTile);
    const maxTile=Math.pow(2,zoomTile);
    // Camadas (video): ruas OpenStreetMap ou satelite Esri, sem chave;
    // cache separado por camada e atribuicao trocando junto.
    const satelite=!!(estado&&estado.cfg&&estado.cfg.mapaSatelite);
    const pedirBloco=(z,bx,by)=>{
      const chave=(satelite?'sat/':'rua/')+z+'/'+bx+'/'+by;
      let img=tilesCache.get(chave);
      if(!img){
        img=new Image();img.alt='';img.decoding='async';
        img.onload=()=>{falhasTile.delete(chave);desenhar();};
        img.onerror=()=>{tilesCache.delete(chave);
          const n=(falhasTile.get(chave)||0)+1;falhasTile.set(chave,n);
          if(n<=3)setTimeout(desenhar,700*n);};
        img.src=satelite
          ?'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+z+'/'+by+'/'+bx
          :'https://tile.openstreetmap.org/'+z+'/'+bx+'/'+by+'.png';
        tilesCache.set(chave,img);
      }else{tilesCache.delete(chave);tilesCache.set(chave,img);} // LRU
      return img;
    };
    for(let tx=tx0;tx<=tx1;tx++)for(let ty=ty0;ty<=ty1;ty++){
      if(ty<0||ty>=maxTile)continue;
      const txNorm=((tx%maxTile)+maxTile)%maxTile;
      const img=pedirBloco(zoomTile,txNorm,ty);
      const dx=tx*tamTile-x0,dy=ty*tamTile-y0;
      if(img.complete&&img.naturalWidth){
        // +1px de sobreposicao: posicao fracionaria do bloco abria
        // costura entre blocos vizinhos, cortando a rua (print 19:01).
        ctx.drawImage(img,dx,dy,tamTile+1,tamTile+1);continue;
      }
      // Bloco ainda carregando: desenha o pedaco do bloco pai (zoom
      // menor) ja em cache — rua borrada por um instante, nunca buraco
      // preto/vazio. Sem pai em cache, pede o pai para a proxima vez.
      for(let nivel=1;nivel<=3&&zoomTile-nivel>=ZOOM_MIN;nivel++){
        const pai=blocoPai(txNorm,ty,nivel);
        const imgPai=pedirBloco(zoomTile-nivel,pai.tx,pai.ty);
        if(imgPai.complete&&imgPai.naturalWidth){
          ctx.drawImage(imgPai,pai.sx,pai.sy,pai.sub,pai.sub,dx,dy,tamTile+1,tamTile+1);
          break;
        }
      }
    }
    while(tilesCache.size>384){
      const chave=tilesCache.keys().next().value;tilesCache.delete(chave);
    }
    // --- linha da rota seguindo as ruas ---
    const paradas=estado?estado.paradas:[];
    const sequencia=sequenciaRota();
    const pernasRuas=garantirGeometriaRuas(sequencia);
    const idxProxima=sequencia.findIndex(x=>x.status==='pendente');
    const pernas=[];
    for(let i=0;i<sequencia.length-1;i++){
      const geo=pernasRuas&&pernasRuas[i]&&pernasRuas[i].length>1
        ?pernasRuas[i]:[sequencia[i].p,sequencia[i+1].p];
      pernas.push(geo.map(p=>paraTela(p.lat,p.lng,r)));
    }
    const tracar=(pts,cor,largura)=>{
      if(pts.length<2)return;
      ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);
      for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);
      ctx.strokeStyle=cor;ctx.lineWidth=largura;
      ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();
    };
    pernas.forEach(pts=>tracar(pts,'rgba(255,255,255,.92)',8));
    pernas.forEach((pts,i)=>{
      const feito=idxProxima<0||i<idxProxima-1;
      const proximoTrecho=i===idxProxima-1;
      tracar(pts,feito?'#9aa0a6':proximoTrecho?'#1557b0':'#1a73e8',
        proximoTrecho?5.5:4.5);
    });
    // --- pins em gota numerados, ponta exatamente no ponto da parada ---
    const porPonto={};
    paradas.forEach(p=>{if(temPonto(p)){const k=p.lat.toFixed(6)+','+p.lng.toFixed(6);
      (porPonto[k]=porPonto[k]||[]).push(p);}});
    const proxima=proximaPendente();
    pinsNaTela=[];
    // Balao menor na vista geral (80 paradas nao viram um bolo) e
    // tamanho cheio de perto; a PONTA fica sempre no ponto exato.
    const escalaPin=zoom>=15?1:zoom>=14.5?0.9:zoom>=13.5?0.78:0.66;
    const desenharPin=(x,y,cor,rotulo,anel,corTexto)=>{
      const e=escalaPin,cy=y-19*e;
      if(anel){ctx.beginPath();ctx.arc(x,cy,21*e,0,Math.PI*2);
        ctx.fillStyle=anel;ctx.fill();}
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.quadraticCurveTo(x-15*e,y-14*e,x-15*e,cy);
      ctx.arc(x,cy,15*e,Math.PI,0);
      ctx.quadraticCurveTo(x+15*e,y-14*e,x,y);
      ctx.closePath();
      ctx.fillStyle=cor;ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();
      ctx.fillStyle=corTexto||'#fff';ctx.font='800 '+(12*e)+'px system-ui,sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(rotulo,x,cy);
      return {x,y:cy};
    };
    if(estado&&temPonto(estado.partida)){
      const t=paraTela(estado.partida.lat,estado.partida.lng,r);
      ctx.beginPath();ctx.arc(t.x,t.y-14,14,0,Math.PI*2);
      ctx.fillStyle='#fff';ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle='#5f6368';ctx.stroke();
      ctx.font='13px system-ui,sans-serif';ctx.textAlign='center';
      ctx.textBaseline='middle';ctx.fillText('🏠',t.x,t.y-13);
    }
    // Entregues/não entregues primeiro; pendentes e selecionada por cima.
    const prioridadeDesenho=p=>p.id===selecionadaId?3
      :(proxima&&p.id===proxima.id&&p.status==='pendente'?2
      :(p.status==='pendente'?1:0));
    const ordemDesenho=paradas.map((p,i)=>({p,i}))
      .filter(({p})=>temPonto(p)&&(filtroMapa==='todas'||p.status===filtroMapa))
      .sort((a,b)=>prioridadeDesenho(a.p)-prioridadeDesenho(b.p));
    // Mesmo ponto exato = UM balao so (o representante: selecionada,
    // proxima ou primeira pendente). Desenhar todos empilhados escondia
    // o rotulo +N e o toque abria uma parada diferente da visivel.
    const representantePorPonto={};
    ordemDesenho.forEach(({p})=>{
      const k=p.lat.toFixed(6)+','+p.lng.toFixed(6);
      const atual=representantePorPonto[k];
      if(!atual||prioridadeDesenho(p)>prioridadeDesenho(atual))
        representantePorPonto[k]=p;
    });
    const seqPorParada={};
    sequencia.forEach((x,idx)=>{if(x.i>=0)seqPorParada[x.i]=idx;});
    // Padrao unico de TODOS os baloes (18:14 e 18:24): ponto na rua +
    // ligacao do mesmo comprimento, perpendicular, para o lado onde o
    // numero bate + balao sempre a mesma distancia do ponto da rua.
    // Nenhum balao longe, nenhum encostado: todos iguais.
    const comprimentoLigacao=16*escalaPin;
    const itensBalao=[];
    ordemDesenho.forEach(({p,i})=>{
      const chavePonto=p.lat.toFixed(6)+','+p.lng.toFixed(6);
      if(representantePorPonto[chavePonto]!==p)return;
      const t=paraTela(p.lat,p.lng,r);
      if(t.x<-margem-60||t.y<-margem-60||t.x>r.width+margem+60||t.y>r.height+margem+60)return;
      let perto=null;
      const idxSeq=seqPorParada[i];
      if(idxSeq!=null){
        [idxSeq-1,idxSeq].forEach(li=>{
          const pts=pernas[li];if(!pts)return;
          for(let s=0;s<pts.length-1;s++){
            const cand=pertoDoSegmento(t,pts[s],pts[s+1]);
            if(!perto||cand.dist<perto.dist)perto=cand;
          }
        });
      }
      const grupo=porPonto[chavePonto]||[];
      const extras=grupo.filter(v=>v.status==='pendente').length-1;
      const posicao=posicaoBalaoPadrao(t,perto,comprimentoLigacao);
      // Numero sempre no balao (video): a cor diz a situacao.
      itensBalao.push({p,i,t,posicao,
        rotulo:(extras>0&&p.status==='pendente'&&p.id!==selecionadaId)
          ?'+'+extras:String(i+1)});
    });
    // 1) ligacoes rua -> balao, todas iguais: mesmo comprimento, mesmo
    // traco, sem tracejado so em algumas.
    itensBalao.forEach(({posicao})=>{
      const {pontoRua,ponta}=posicao;
      ctx.beginPath();ctx.moveTo(pontoRua.x,pontoRua.y);ctx.lineTo(ponta.x,ponta.y);
      ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=3.4;ctx.stroke();
      ctx.beginPath();ctx.moveTo(pontoRua.x,pontoRua.y);ctx.lineTo(ponta.x,ponta.y);
      ctx.strokeStyle='rgba(60,64,67,.75)';ctx.lineWidth=1.6;ctx.stroke();
    });
    // 2) baloes, ponta sempre a mesma distancia do ponto da rua.
    itensBalao.forEach(item=>{
      const {p,posicao,rotulo}=item;
      const cor=corBalao(p.status);
      const anel=p.id===selecionadaId?'rgba(242,169,0,.55)'
        :(proxima&&p.id===proxima.id&&p.status==='pendente'?'rgba(26,115,232,.30)':null);
      item.centro=desenharPin(posicao.ponta.x,posicao.ponta.y,cor,rotulo,anel,corTextoBalao(p.status));
      pinsNaTela.push({id:p.id,x:item.centro.x,y:item.centro.y});
    });
    // 3) ponto na rua por cima da ligacao, em todos os baloes, igual —
    // exceto quando ele cairia em cima do balao/numero (18:30): ai
    // oculta o ponto, so nesse caso.
    const centrosBalao=itensBalao.map(item=>item.centro);
    itensBalao.forEach(({posicao})=>{
      if(pontoSobBalao(posicao.pontoRua,centrosBalao,15*escalaPin+2))return;
      ctx.beginPath();ctx.arc(posicao.pontoRua.x,posicao.pontoRua.y,3.4,0,Math.PI*2);
      ctx.fillStyle='#fff';ctx.fill();
      ctx.lineWidth=1.8;ctx.strokeStyle='#3c4043';ctx.stroke();
    });
    if(posicaoGps){
      const t=paraTela(posicaoGps.lat,posicaoGps.lng,r);
      ctx.beginPath();ctx.arc(t.x,t.y,16,0,Math.PI*2);
      ctx.fillStyle='rgba(26,115,232,.25)';ctx.fill();
      ctx.beginPath();ctx.arc(t.x,t.y,8,0,Math.PI*2);
      ctx.fillStyle='#1a73e8';ctx.fill();
      ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.stroke();
    }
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
  // chips e Mapa | Entregue | Não entregue visíveis ao abrir (19:04).
  function fecharFicha(instantaneo){
    const card=$('mapaCard');
    selecionadaId=null;fichaAbertaId=null;fichaExpandida=false;
    const seloProxima=$('mapaProxima');
    if(seloProxima)seloProxima.classList.toggle('oculto',!proximaPendente());
    if(instantaneo){
      // Voltar (19:08): a folha sai junto, na hora, sem ficar parte da
      // tela anterior por cima da inicial. Limpa o conteudo tambem.
      card.classList.add('oculto');
      card.classList.remove('expandida','meia','fechando','arrastando');
      card.style.transform='';card.innerHTML='';
      desenhar();return;
    }
    if(card.classList.contains('oculto')){desenhar();return;}
    // Desce e some, fluido (botao setinha para baixo / puxar para baixo).
    card.classList.remove('expandida','meia');card.classList.add('fechando');
    card.style.transform='';
    setTimeout(()=>{if(!fichaAbertaId){card.classList.add('oculto');
      card.classList.remove('fechando');}},300);
    desenhar();
  }
  function mostrarCard(p,abaInicial){
    const card=$('mapaCard'),seloProxima=$('mapaProxima');
    if(!p){fecharFicha();return;}
    const mesmaFicha=fichaAbertaId===p.id&&!card.classList.contains('oculto');
    if(!mesmaFicha&&window.armarHistoricoLevRota)window.armarHistoricoLevRota();
    selecionadaId=p.id;fichaAbertaId=p.id;
    if(!mesmaFicha)fichaExpandida=false;
    if(seloProxima)seloProxima.classList.add('oculto');
    // Mapa alinhado no topo da pagina e balao na metade de cima, com a
    // folha abrindo por cima ate a borda de baixo.
    const painel=$('mapaPainel');
    if(painel&&!painel.classList.contains('tela-cheia'))
      painel.scrollIntoView({behavior:'smooth',block:'start'});
    if(centro&&temPonto(p)){
      const caixa=$('mapaCaixa'),r=caixa.getBoundingClientRect();
      if(r.height>80){
        // Aproxima na setinha/balao para ver o lado da rua onde ela
      // fica, com os detalhes na folha embaixo.
      const zoomPerto=Math.max(zoom,17);
      const pp=projetar(p.lat,p.lng,zoomPerto);
        movimentouMapa=true;
        animarCamera(zoomPerto,desprojetar(pp.x,pp.y+r.height*0.2,zoomPerto),420);
      }
    }
    const i=estado.paradas.findIndex(x=>x.id===p.id);
    const cfg=estado.cfg||{};
    const destino=encodeURIComponent((typeof RotaCore!=='undefined'&&RotaCore.enderecoBusca)?RotaCore.enderecoBusca(p,cfg.cidade):(p.address||p.lat+','+p.lng));
    const codigos=(p.codes&&p.codes.length?p.codes:(p.code?[p.code]:[]));
    const ordens=(typeof RotaCore!=='undefined'&&RotaCore.ordensPacote)?RotaCore.ordensPacote(p):[];
    const lado=ladoParada(p);
    card.innerHTML=`
      <div class="ficha-puxar" id="fichaPuxar" role="button" aria-label="Puxar para ver mais detalhes ou ocultar"><div class="ficha-alca" aria-hidden="true"></div></div>
      <button class="mapa-card-fechar" id="mapaCardFechar" type="button" aria-label="Ocultar detalhes" title="Ocultar"><svg class="icone-seta-baixo" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg></button>
      <div class="ficha-conteudo">
      <strong class="ficha-end">${esc(p.enderecoBase||p.address)}</strong>
      ${(p.bairro||p.cidade||p.cep)?`<span class="ficha-bairro">${esc([p.bairro,p.cidade,p.cep].filter(Boolean).join(' - '))}</span>`:''}
      <div class="ficha-chips">
        <span class="ficha-chip destaque">● ${i+1}/${estado.paradas.length}</span>
        <span class="ficha-chip ficha-situacao ${p.status}">${p.status==='entregue'?'✅ Entregue':p.status==='falhou'?'✕ Não entregue':'⏳ Pendente'}</span>
        ${lado?`<span class="ficha-chip">${lado==='esquerdo'?'⬅️ Lado esquerdo da rua':'➡️ Lado direito da rua'}</span>`:''}
        ${p.window?`<span class="ficha-chip">🕐 ${esc(p.window)}</span>`:''}
        ${ordens.length?`<span class="ficha-chip">📦 Ordem do pacote ${ordens.map(n=>'#'+n).join(', ')}</span>`:''}
        ${codigos.length?`<span class="ficha-chip">🏷️ ${esc(codigos[0])}${codigos.length>1?' +'+(codigos.length-1):''}</span>`:''}
      </div>
      <!-- Mapa | Entregue | Nao entregue visiveis ao abrir a ficha (19:04), nao no rodape fora da tela. -->
      <div class="ficha-acoes acoes-praticas">
        <a class="btn acao-icone acao-mapa" target="_blank" rel="noopener"
          href="${cfg.gpsPadrao==='waze'?`https://waze.com/ul?q=${destino}&navigate=yes`:`https://www.google.com/maps/dir/?api=1&destination=${destino}&travelmode=driving${evitarMaps()}`}"
          aria-label="Mapa — navegar no ${cfg.gpsPadrao==='waze'?'Waze':'Google Maps'}"
          title="Mapa — navegar no ${cfg.gpsPadrao==='waze'?'Waze':'Google Maps'}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z"/><path d="M9 4v14M15 6v14"/></svg></a>
        <button type="button" class="btn acao-icone acao-entregue${p.status==='entregue'?' ativa':''}" id="fichaConfirmar"
          aria-pressed="${p.status==='entregue'}"
          aria-label="${p.status==='entregue'?'Entregue — tocar para reabrir':'Entregue'}"
          title="${p.status==='entregue'?'Entregue — tocar para reabrir':'Entregue'}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 8 11 3.8 18.5 8v6.5L11 18.7 3.5 14.5V8Z"/><path d="m3.5 8 7.5 4.2L18.5 8M11 12.2v6.5"/><circle class="selo-icone" cx="17.5" cy="17.5" r="5.2"/><path class="selo-marca" d="m14.9 17.5 1.8 1.8 3.4-3.6"/></svg></button>
        <button type="button" class="btn acao-icone acao-nao-entregue${p.status==='falhou'?' ativa':''}" id="fichaNaoEntregue"
          aria-pressed="${p.status==='falhou'}"
          aria-label="${p.status==='falhou'?'Não entregue — tocar para reabrir':'Não entregue'}"
          title="${p.status==='falhou'?'Não entregue — tocar para reabrir':'Não entregue'}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 8 11 3.8 18.5 8v6.5L11 18.7 3.5 14.5V8Z"/><path d="m3.5 8 7.5 4.2L18.5 8M11 12.2v6.5"/><circle class="selo-icone" cx="17.5" cy="17.5" r="5.2"/><path class="selo-marca" d="m15.4 15.4 4.2 4.2M19.6 15.4l-4.2 4.2"/></svg></button>
      </div>
      <div class="ficha-abas" role="tablist">
        <button class="ficha-aba${abaInicial==='agenda'?'':' ativa'}" data-aba="parada" role="tab">📍 Parada</button>
        <button class="ficha-aba${abaInicial==='agenda'?' ativa':''}" data-aba="agenda" role="tab">🗓️ Agenda</button>
      </div>
      <div class="ficha-painel${abaInicial==='agenda'?' oculto':''}" data-painel="parada">
        <button class="ficha-linha" id="fichaDuracao"><span>⏳ Duração</span><strong>${p.duracaoMin!=null?p.duracaoMin:(cfg.paradaMin??2)} min${p.duracaoMin==null?' (padrão)':''} ›</strong></button>
        <div class="ficha-linha"><span>🚚 Tipo</span>
          <span class="ficha-segmento">
            <button data-tipo="entrega" class="${p.tipo!=='coleta'?'ativa':''}">Entrega</button>
            <button data-tipo="coleta" class="${p.tipo==='coleta'?'ativa':''}">Coleta</button>
          </span></div>
        <div class="ficha-linha"><span>📦 Pacotes <small class="ficha-pre">pré-selecionado da lista</small></span>
          <span class="ficha-pacotes">
            <button id="fichaMenos" aria-label="Um pacote a menos">−</button>
            <strong>${p.packages||1} un</strong>
            <button id="fichaMais" aria-label="Um pacote a mais">+</button>
          </span></div>
        <button class="ficha-linha" id="fichaLocalizador"><span>🔦 Localizador de pacote</span><strong>›</strong></button>
        <button class="ficha-linha" id="fichaRefinar"><span>⏭️ Ser a próxima</span><strong>›</strong></button>
        <button class="ficha-linha" id="fichaAlterarEndereco"><span>✏️ Alterar endereço</span><strong>›</strong></button>
        <div class="ficha-linha"><span>↕️ Mover na rota</span>
          <span class="ficha-pacotes">
            <button id="fichaSubir" aria-label="Subir parada" ${i===0?'disabled':''}>⬆️</button>
            <button id="fichaDescer" aria-label="Descer parada" ${i===estado.paradas.length-1?'disabled':''}>⬇️</button>
          </span></div>
        <a class="ficha-linha" target="_blank" rel="noopener" href="https://www.google.com/search?q=${destino}"><span>🔎 Pesquisar no Google</span><strong>›</strong></a>
        <button class="ficha-linha ficha-excluir" id="fichaExcluir"><span>🗑️ Excluir parada</span><strong>›</strong></button>
        <div class="ficha-linha ficha-nav"><span>🧭 Navegar</span>
          <span class="ficha-nav-btns">
            ${cfg.gpsPadrao==='waze'
              ?`<a class="btn primario" target="_blank" rel="noopener" href="https://waze.com/ul?q=${destino}&navigate=yes">🧭 Waze</a>
            <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${destino}&travelmode=driving${evitarMaps()}">Maps</a>`
              :`<a class="btn primario" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${destino}&travelmode=driving${evitarMaps()}">🧭 Maps</a>
            <a class="btn" target="_blank" rel="noopener" href="https://waze.com/ul?q=${destino}&navigate=yes">Waze</a>`}
            <button class="btn" id="mapaCardLista">Lista</button>
          </span></div>
      </div>
      <div class="ficha-painel${abaInicial==='agenda'?'':' oculto'}" data-painel="agenda">
        <button class="ficha-linha" id="fichaJanela"><span>🕐 Janela</span><strong>${esc(p.window||'Sem horário marcado')} ›</strong></button>
        <button class="ficha-linha" id="fichaPrioridade"><span>🎯 Prioridade</span><strong>${['🔴 Alta','🟡 Normal','🟢 Baixa'][p.priority??1]} ›</strong></button>
        <button class="ficha-linha" id="fichaQuemRecebe"><span>👤 Quem recebe</span><strong>${esc(p.name||'Não informado')} ›</strong></button>
        ${p.paradaOriginal?`<div class="ficha-linha"><span>📍 Stop original</span><strong>${esc(p.paradaOriginal)}</strong></div>`:''}
        <button class="ficha-linha" id="fichaObservacao"><span>📝 Observação</span><strong>${esc(p.note||'Sem observação')} ›</strong></button>
        ${p.duracaoMinReal!=null?`<div class="ficha-linha"><span>⏱️ Duração real</span><strong>${String(p.duracaoMinReal).replace('.',',')} min desde a entrega anterior</strong></div>`:''}
        ${p.doneAt?`<div class="ficha-linha"><span>🕐 Registro</span><strong>${esc(p.doneAt)}${p.recebedor?' · '+esc(p.recebedor):''}${p.motivoFalha?' · '+esc(p.motivoFalha):''}</strong></div>`:''}
      </div>
      </div>`;
    // Titulo da ficha nao nasce cortado (print 19:01): conteudo sempre
    // do topo ao abrir ou trocar de parada, sem rolagem herdada.
    const conteudo=card.querySelector('.ficha-conteudo');
    if(conteudo)conteudo.scrollTop=0;
    card.classList.remove('oculto','fechando');
    card.classList.toggle('expandida',fichaExpandida);
    card.classList.toggle('meia',!fichaExpandida);
    card.style.transform='';
    ligarArrastoFicha(card);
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
      const v=prompt('Tempo nesta parada (minutos). Vazio volta ao padrão de '+(cfg.paradaMin??2)+' min:',
        p.duracaoMin!=null?String(p.duracaoMin):'');
      if(v==null)return;
      p.duracaoMin=v.trim()===''?null:Math.max(0,Math.min(60,parseInt(v,10)||0));
      atualizar();
    };
    // Agenda editavel na propria ficha: janela, prioridade, quem
    // recebe e observacao sem sair do mapa (video: aba Agenda).
    const editarTexto=(id,rotulo,campo)=>{
      const el=$(id);if(!el)return;
      el.onclick=()=>{const v=prompt(rotulo,p[campo]||'');
        if(v==null)return;p[campo]=v.trim();avisarApp();mostrarCard(p,'agenda');};};
    editarTexto('fichaJanela','Janela de horário (ex.: até 12:00 ou 09:00–11:00; vazio limpa):','window');
    editarTexto('fichaQuemRecebe','Quem recebe nesta parada:','name');
    editarTexto('fichaObservacao','Observação da parada (ex.: portaria, fundos):','note');
    const btnPrioridade=$('fichaPrioridade');
    if(btnPrioridade)btnPrioridade.onclick=()=>{
      p.priority=((p.priority??1)+1)%3;avisarApp();mostrarCard(p,'agenda');};
    $('fichaLocalizador').onclick=()=>document.dispatchEvent(new CustomEvent('levrota:localizar'));
    $('fichaAlterarEndereco').onclick=()=>document.dispatchEvent(new CustomEvent(
      'levrota:alterar-endereco',{detail:{id:p.id}}));
    const moverFicha=delta=>{
      const de=estado.paradas.findIndex(x=>x.id===p.id),para=de+delta;
      if(de<0||para<0||para>=estado.paradas.length)return;
      [estado.paradas[de],estado.paradas[para]]=[estado.paradas[para],estado.paradas[de]];
      estado.otimizadaEm=null;atualizar();};
    $('fichaSubir').onclick=()=>moverFicha(-1);
    $('fichaDescer').onclick=()=>moverFicha(1);
    $('fichaExcluir').onclick=()=>{
      if(!confirm('Excluir esta parada da rota? Dá para desfazer na notificação.'))return;
      mostrarCard(null);
      document.dispatchEvent(new CustomEvent('levrota:excluir-parada',{detail:{id:p.id}}));};
    $('fichaRefinar').onclick=()=>{
      const de=estado.paradas.findIndex(x=>x.id===p.id);
      estado.paradas.splice(de,1);
      const j=estado.paradas.findIndex(x=>x.status==='pendente');
      estado.paradas.splice(j<0?estado.paradas.length:j,0,p);
      atualizar();
    };
    const fotoParada=()=>({status:p.status,doneAt:p.doneAt,entregueEm:p.entregueEm,
      duracaoMinReal:p.duracaoMinReal,recebedor:p.recebedor,motivoFalha:p.motivoFalha});
    // Notificacao interativa (video 18:57): "Parada N: entregue/nao
    // entregue" com Desfazer, disparada para o app mostrar por cima.
    const notificar=(anterior)=>document.dispatchEvent(new CustomEvent(
      'levrota:notificacao-parada',{detail:{id:p.id,anterior}}));
    const reabrirFicha=()=>{const anterior=fotoParada();
      p.status='pendente';p.doneAt='';p.entregueEm=null;p.duracaoMinReal=null;
      p.recebedor='';p.motivoFalha='';atualizar();notificar(anterior);};
    // Marcou entregue/nao entregue: balao muda de cor, a folha avanca
    // para a proxima pendente (como no video) e a notificacao aparece.
    const concluirFicha=(anterior)=>{
      avisarApp();
      // Avanco de parada (video, Ajustes): automatico vai para a
      // proxima pendente; manual fica na ficha marcada, ele decide.
      if(cfg.avancoParada==='manual')mostrarCard(p);
      else{
        const proxima=estado.paradas.find(x=>x.status==='pendente');
        if(proxima)mostrarCard(proxima);else mostrarCard(null);
      }
      notificar(anterior);
    };
    const confirmar=$('fichaConfirmar');
    if(confirmar)confirmar.onclick=()=>{
      if(p.status==='entregue'){reabrirFicha();return;}
      const anterior=fotoParada();
      if(cfg.vibrar!==false&&navigator.vibrate)navigator.vibrate(80);
      p.recebedor=prompt('Quem recebeu? (opcional — comprovante de entrega)','')||'';
      const agora=Date.now();
      const anteriores=estado.paradas.filter(x=>x!==p&&x.entregueEm).map(x=>x.entregueEm);
      p.entregueEm=agora;
      p.duracaoMinReal=anteriores.length?Math.round((agora-Math.max(...anteriores))/6000)/10:null;
      p.status='entregue';p.motivoFalha='';
      p.doneAt='Entregue '+new Date(agora).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
      concluirFicha(anterior);
    };
    const naoEntregue=$('fichaNaoEntregue');
    if(naoEntregue)naoEntregue.onclick=()=>{
      if(p.status==='falhou'){reabrirFicha();return;}
      const anterior=fotoParada();
      p.motivoFalha=prompt('Motivo de não entregar (ex.: ausente, endereço errado):','')||'';
      p.status='falhou';p.entregueEm=null;p.duracaoMinReal=null;p.recebedor='';
      p.doneAt='Não entregue '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
      concluirFicha(anterior);
    };
    $('mapaCardLista').onclick=()=>{
      fecharTelaCheia();
      const el=[...document.querySelectorAll('#listaParadas .parada')][i];
      if(el){el.scrollIntoView({behavior:'smooth',block:'center'});
        el.style.outline='3px solid var(--marca)';setTimeout(()=>el.style.outline='',2500);}
    };
    desenhar();
  }
  // Lado da rua da parada no sentido da rota, pela geometria das ruas
  // (trecho que chega e que sai). Sem geometria, nao chuta.
  function ladoParada(p){
    if(!geometriaRuas||!temPonto(p))return null;
    const sequencia=sequenciaRota();
    const idx=sequencia.findIndex(x=>x.p===p);
    if(idx<0)return null;
    let melhor=null;
    // Chegada manda: numa esquina, o trecho de saida (rua transversal)
    // podia ficar mais perto e inverter o lado informado.
    [idx-1,idx].forEach((li,ordem)=>{
      const geo=geometriaRuas.pernas[li];if(!geo)return;
      for(let s=0;s<geo.length-1;s++){
        const a=geo[s],b=geo[s+1];
        const kx=Math.cos(p.lat*Math.PI/180);
        const dx=(b.lng-a.lng)*kx,dy=b.lat-a.lat;
        const comp2=dx*dx+dy*dy;if(!comp2)continue;
        const t=Math.max(0,Math.min(1,(((p.lng-a.lng)*kx)*dx+(p.lat-a.lat)*dy)/comp2));
        const q={lat:a.lat+dy*t,lng:a.lng+(b.lng-a.lng)*t};
        const dist=Math.hypot((p.lat-q.lat)*111.32,(p.lng-q.lng)*102);
        if(!melhor||(ordem===melhor.ordem&&dist<melhor.dist))
          melhor={dist,ordem,lado:ladoDaRua(p,a,b)};
      }
    });
    return melhor&&melhor.lado!=='sobre'?melhor.lado:null;
  }
  // Folha por cima do mapa: abre pela metade, puxar para cima expande
  // (detalhes de baixo), puxar para baixo volta a metade ou oculta.
  function ligarArrastoFicha(card){
    const puxar=$('fichaPuxar');if(!puxar)return;
    let inicioY=null,inicioTrans=0,ultimoY=0,ultimoT=0,vel=0;
    const base=()=>fichaExpandida?0:card.offsetHeight*0.48;
    puxar.onpointerdown=e=>{
      inicioY=ultimoY=e.clientY;ultimoT=performance.now();vel=0;
      inicioTrans=base();card.classList.add('arrastando');
      try{puxar.setPointerCapture(e.pointerId);}catch(_){}
    };
    puxar.onpointermove=e=>{
      if(inicioY==null)return;
      const agora=performance.now(),dt=Math.max(1,agora-ultimoT);
      vel=vel*.6+((e.clientY-ultimoY)/dt)*.4;ultimoY=e.clientY;ultimoT=agora;
      const trans=Math.max(0,Math.min(card.offsetHeight,inicioTrans+e.clientY-inicioY));
      card.style.transform=`translate(-50%,${trans}px)`;
    };
    const soltar=e=>{
      if(inicioY==null)return;
      const trans=Math.max(0,Math.min(card.offsetHeight,inicioTrans+e.clientY-inicioY));
      inicioY=null;card.classList.remove('arrastando');card.style.transform='';
      const h=card.offsetHeight;
      if(trans>h*0.72||(vel>0.9&&trans>h*0.3)){fecharFicha();return;}
      fichaExpandida=trans<h*0.24||vel<-0.5;
      card.classList.toggle('expandida',fichaExpandida);
      card.classList.toggle('meia',!fichaExpandida);
    };
    puxar.onpointerup=soltar;puxar.onpointercancel=soltar;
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
    if(window.armarHistoricoLevRota)window.armarHistoricoLevRota();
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
      // Canvas comeca -margemCanvas fora da caixa: o centro da pinca
      // (coordenadas da caixa) entra somado da margem, senao a escala
      // gira em torno do ponto errado e o mapa pula ao pincar.
      const t=centroPinca
        ?`translate3d(${deslocamento.x}px,${deslocamento.y}px,0) translate(${centroPinca.x+margemCanvas}px,${centroPinca.y+margemCanvas}px) scale(${escalaPinca}) translate(${-(centroPinca.x+margemCanvas)}px,${-(centroPinca.y+margemCanvas)}px)`
        :`translate3d(${deslocamento.x}px,${deslocamento.y}px,0)`;
      const canvas=$('mapaCanvas');if(canvas)canvas.style.transform=t;
    });
  }
  function limparTransformacao(){
    geracaoTransform++;
    deslocamento={x:0,y:0};escalaPinca=1;centroPinca=null;
    const canvas=$('mapaCanvas');if(canvas)canvas.style.transform='';
  }
  function fecharTelaCheia(){
    // Voltar: sai a tela cheia E a folha de baixo (fixa na tela), sem
    // resto da tela anterior sobre a inicial (print 19:08).
    fecharFicha(true);
    const ajuda=$('mapaAjuda');if(ajuda)ajuda.classList.add('oculto');
    const info=$('btnMapaInfo');if(info)info.setAttribute('aria-expanded','false');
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
      const interativo=e.target.closest('button,a,.mapa-card,.mapa-proxima');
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
      if(e.target.closest('button,a,.mapa-card'))return;
      const r=caixa.getBoundingClientRect();
      animarZoom(1,{x:e.clientX-r.left,y:e.clientY-r.top});
    });
    caixa.addEventListener('click',e=>{
      if(arrastou)return;
      if(e.target.closest('button,a,.mapa-card,.mapa-proxima'))return;
      // Toque vale pelo pin desenhado mais perto (pins densos se
      // sobrepõem): mesma posição do desenho, sem elemento separado.
      const r=caixa.getBoundingClientRect();
      const toque={x:e.clientX-r.left,y:e.clientY-r.top};
      let melhor=null,melhorDist=Infinity;
      pinsNaTela.forEach(pin=>{
        const d=Math.hypot(toque.x-pin.x,toque.y-pin.y);
        if(d<melhorDist){melhorDist=d;melhor=pin;}
      });
      if(!melhor||melhorDist>44)return;
      const p=estado.paradas.find(x=>x.id===melhor.id);
      if(p)mostrarCard(p);
    });
    $('mapaLegenda').addEventListener('click',e=>{
      const btn=e.target.closest('[data-filtro-mapa]');if(!btn)return;
      filtroMapa=btn.dataset.filtroMapa;desenhar();
    });
    $('btnMapaZoomMais').onclick=()=>animarZoom(1);
    $('btnMapaZoomMenos').onclick=()=>animarZoom(-1);
    $('btnMapaEnquadrar').onclick=()=>enquadrar(true);
    const btnCamadas=$('btnMapaCamadas');
    if(btnCamadas)btnCamadas.onclick=()=>{
      if(!estado)return;
      estado.cfg=estado.cfg||{};
      estado.cfg.mapaSatelite=!estado.cfg.mapaSatelite;
      avisarApp();desenhar();};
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
    fecharFicha(){fecharFicha(true);},
    selecionar(id){const p=estado?estado.paradas.find(x=>x.id===id):null;if(p)mostrarCard(p);}
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);
  else iniciar();
})(typeof window!=='undefined'?window:this);
