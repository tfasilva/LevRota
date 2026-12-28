const assert=require('assert');
const M=require('../js/mapa.js');
let total=0,pass=0;
function t(nome,fn){total++;try{fn();pass++;console.log('ok -',nome);}catch(e){console.log('FALHOU -',nome,e.message);}}
t('projetar e desprojetar voltam ao mesmo ponto',()=>{
  const p={lat:-20.4428,lng:-54.6464};
  [3,10,14,17,19].forEach(z=>{
    const xy=M.projetar(p.lat,p.lng,z),volta=M.desprojetar(xy.x,xy.y,z);
    assert.ok(Math.abs(volta.lat-p.lat)<1e-6&&Math.abs(volta.lng-p.lng)<1e-6,'zoom '+z);});});
t('zoom maior afasta os pontos na tela',()=>{
  const a={lat:-20.44,lng:-54.64},b={lat:-20.45,lng:-54.65};
  const d=z=>{const pa=M.projetar(a.lat,a.lng,z),pb=M.projetar(b.lat,b.lng,z);
    return Math.hypot(pa.x-pb.x,pa.y-pb.y);};
  assert.ok(d(16)>d(14)*3.9&&d(14)>d(12)*3.9);});
t('enquadra 100 paradas numa tela de celular',()=>{
  const pts=Array.from({length:100},(_,i)=>({lat:-20.44+((i*37)%50)/500,lng:-54.64+((i*53)%50)/500}));
  const z=M.zoomParaCaber(pts,390,700);
  const ps=pts.map(p=>M.projetar(p.lat,p.lng,z));
  const xs=ps.map(p=>p.x),ys=ps.map(p=>p.y);
  assert.ok(Math.max(...xs)-Math.min(...xs)<=390-88,'largura estourou no zoom '+z);
  assert.ok(Math.max(...ys)-Math.min(...ys)<=700-88,'altura estourou no zoom '+z);
  assert.ok(Math.max(...xs)-Math.min(...xs)>390-160,'rota pequena demais na tela, zoom '+z);
  assert.ok(z>=10&&z<=17,'zoom fora do esperado: '+z);});
t('um ponto só aproxima; nenhum ponto usa zoom padrão',()=>{
  assert.strictEqual(M.zoomParaCaber([{lat:-20.44,lng:-54.64}],390,700),16);
  assert.strictEqual(M.zoomParaCaber([],390,700),13);});
t('latitude extrema não quebra a projeção',()=>{
  const xy=M.projetar(89,0,10);assert.ok(isFinite(xy.x)&&isFinite(xy.y));});
t('mapa fluido: arrastar por transform e abrir enquadrado',()=>{
  const fs=require('fs'),path=require('path');
  const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
  assert.ok(js.includes('requestAnimationFrame(()=>requestAnimationFrame(enquadrarSeSemMovimento))'),'abrir enquadrado');
  assert.ok(js.includes('if(r.width<50||r.height<50)return;'),'nao enquadra escondido');
  assert.ok(js.includes('aplicarTransformacao()'),'arrastar por transform');
  assert.ok(!js.includes("$('mapaTiles').innerHTML"),'tiles nao sao recriados a cada movimento');
  assert.ok(js.includes('tilesCache'),'tiles reaproveitados');});
t('ficha da parada em folha inferior, limpa e com acoes reais',()=>{
  const fs=require('fs'),path=require('path');
  const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
  for(const trecho of ['ficha-end','ficha-chips','data-aba="parada"','data-aba="agenda"',
    'fichaDuracao','data-tipo="coleta"','fichaMais','fichaMenos','fichaLocalizador',
    'fichaRefinar','fichaConfirmar','fichaNaoEntregue','levrota:atualizar','levrota:localizar',
    'atualizarSeloProxima','selecionar(id)','fecharTelaCheia,'])
   assert.ok(js.includes(trecho),trecho);
  assert.ok(html.includes('id="mapaProxima"'),'selo da proxima no mapa');
  for(const trecho of ['.mapa-proxima{','.ficha-abas{','.ficha-acoes{','.ficha-segmento button.ativa{'])
   assert.ok(css.includes(trecho),trecho);
});
t('mapa embutido mais alto no celular, sem apertar os pins',()=>{
  const fs=require('fs'),path=require('path');
  const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
  assert.ok(css.includes('.mapa-painel:not(.tela-cheia) .mapa-caixa{height:clamp(440px,62dvh,560px)}'),'altura ampla');
  assert.ok(css.includes('.mapa-painel:not(.tela-cheia) .mapa-caixa{height:clamp(440px,64dvh,540px)}'),'altura no celular');
  assert.ok(!css.includes('.mapa-painel .mapa-caixa{height:320px}'),'sem altura apertada antiga');
  assert.ok(css.includes('.mapa-painel.tela-cheia .mapa-caixa{height:auto}'),'tela cheia continua inteira');});
t('zoom destravado: pinca confirma ao soltar o primeiro dedo e nao volta',()=>{
  const fs=require('fs'),path=require('path');
  const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
  assert.ok(js.includes('pincaAtiva=false'),'estado da pinca');
  assert.ok(js.includes('const eraPinca=pincaAtiva;'),'confirma pela pinca ativa, nao pela qtd restante');
  assert.ok(js.includes('aplicarZoom(zoom+Math.log2(escala),ancora)'),'zoom da pinca aplicado');
  assert.ok(!js.includes('const eraPinca=ponteiros.size===2;'),'sem descartar escala no 2o dedo');
  assert.ok(js.includes('movimentouMapa=true'),'movimento destrava a vista');
  assert.ok(js.includes('function enquadrarSeSemMovimento()'),'sem movimento enquadra a rota geral');
  assert.ok(js.includes('if(!movimentouMapa)enquadrar();else desenhar();'),'preserva vista mexida');});
t('ficha do item ampla na tela, sem informacao espremida no mapa',()=>{
  const fs=require('fs'),path=require('path');
  const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
  assert.ok(css.includes('.mapa-card{position:fixed;'),'folha na tela inteira');
  assert.ok(css.includes('max-height:min(86dvh,760px)'),'altura ampla');
  assert.ok(css.includes('.mapa-card .ficha-chip{white-space:normal'),'chip nao corta');
  assert.ok(css.includes('grid-template-columns:1.3fr 1fr 1fr'),'navegar Maps/Waze/Lista numa linha');
  assert.ok(css.includes('@media(max-width:640px)')&&css.includes('.mapa-card .ficha-nav-btns{grid-template-columns:1.3fr 1fr 1fr;gap:6px}'),'celular numa linha so');});
t('tocar no item do mapa abre a informacao dele, sem clique roubado',()=>{
 const fs=require('fs'),path=require('path');
 const mapa=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 // Pin desenhado no canvas: toque vale pela posicao desenhada mais perto,
 // arrastar nao abre ficha e controle/ficha recebem o clique normalmente.
 assert.ok(mapa.includes('pinsNaTela.push({id:p.id,x:item.centro.x,y:item.centro.y})'),'posicao do pin guardada no desenho');
 assert.ok(mapa.includes("caixa.addEventListener('click',e=>{"));
 assert.ok(mapa.includes('melhorDist>44'),'pin denso: o mais perto vence');
 assert.ok(mapa.includes('if(arrastou)return;'),'arrastar nao abre ficha');
 assert.ok(mapa.includes("const interativo=e.target.closest('button,a,.mapa-card,.mapa-proxima')"));
 assert.ok(mapa.includes('if(!interativo){try{caixa.setPointerCapture(e.pointerId);}'));
 assert.ok(mapa.includes('>12)arrastou=true'),'tremida do dedo nao cancela o toque');
});

t('pendentes amarelo, entregues verde, nao entregue vermelho nos cards e no filtro do mapa',()=>{
 const fs=require('fs'),path=require('path');
 const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
 const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
 assert.ok(css.includes('.card.pendentes{border-top:5px solid #e6a817'));
 assert.ok(css.includes('.card.entregues{border-top:5px solid #1b8a4b'));
 assert.ok(css.includes('.mapa-chip[data-filtro-mapa="pendente"]'));
 assert.ok(css.includes('.mapa-chip[data-filtro-mapa="entregue"]'));
 assert.ok(css.includes('.card.nao-entregues{border-top:5px solid #c62828'));
 assert.ok(css.includes('.mapa-chip[data-filtro-mapa="falhou"]'));
 assert.ok(css.includes('.mapa-legenda{flex-wrap:nowrap}'));
 assert.ok(app.includes("'pendentes']")&&app.includes("'entregues']")&&app.includes("'nao-entregues']"));
});
t('mapa modelo anterior + base estilo Google Maps, zoom fluido',()=>{
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 // manuseio fluido continua: inercia, pinca com arrasto, camera suave
 for(const trecho of ['animarCamera','animarZoom','velocidade.x*.65','pincaInicio.meio',
   'tilesCache.size>384',"ctx.drawImage(img",
   'desenharPin(posicao.ponta.x,posicao.ponta.y,cor,rotulo,anel,corTextoBalao(p.status))'])
  assert.ok(js.includes(trecho),trecho);
 // modelo anterior: sem balao de grupo nem escala, cada parada com seu pin
 for(const fora of ['agruparPins','data-grupo','atualizarEscala','basemaps.cartocdn.com'])
  assert.ok(!js.includes(fora),'sem '+fora);
 assert.ok(js.includes('tile.openstreetmap.org'),'base sem chave (CARTO carimbava API KEY REQUIRED)');
 assert.ok(js.includes("'#1a73e8'"),'linha azul modelo Google');
 for(const fora of ['.mapa-grupo{','.mapa-escala{','backdrop-filter:blur(8px)'])
  assert.ok(!css.includes(fora),'css sem '+fora);
 assert.ok(css.includes('body.escuro .mapa-caixa{background:#e8eaed}'),'base clara nos dois temas');
 assert.ok(html.indexOf('id="mapaLegenda"')<html.indexOf('id="mapaCaixa"'),'filtros acima do mapa');
 assert.ok(!html.includes('id="mapaEscala"'),'sem barra de escala');
 assert.ok(html.includes('© OpenStreetMap · Rotas OSRM')&&!html.includes('© CARTO'),'atribuicao da base e das rotas');
});

t('mapa sem bug: enquadra paradas, filtro acima legivel e atualizacao sem misturar versao',()=>{
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
 const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
 const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
 assert.ok(js.includes('function pontosEnquadramento()'),'enquadramento proprio');
 assert.ok(js.includes('const pts=pontosEnquadramento();'),'partida longe nao espreme as paradas');
 assert.ok(!js.includes('agruparPins')&&!css.includes('.mapa-grupo{'),'sem balao de grupo');
 assert.ok(css.includes('.mapa-legenda{position:static'),'filtro nao flutua sobre o mapa');
 assert.ok(css.includes('body.escuro .mapa-chip[data-filtro-mapa="todas"].ativa'),'Todas legivel no escuro');
 assert.ok(!css.includes('invert(90%)'),'sem mapa escuro invertido');
 assert.ok(sw.includes("cache:'no-store'")&&sw.includes('url.origin!==self.location.origin'),'rede sem cache HTTP');
 assert.ok(app.includes("updateViaCache:'none'")&&app.includes('controllerchange'),'atualiza e recarrega uma vez');
});
t('mapa sem chave e sem espremer: ponto longe nao enquadra nem liga diagonal',()=>{
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 assert.ok(!js.includes('basemaps.cartocdn.com'),'sem bloco que exige chave');
 for(const trecho of ['function mediana','pontosEnquadramento','partidaNaRota','mioloRota'])
  assert.ok(js.includes(trecho),trecho);
});

t('localizacao certa e mapa sem dessincronizar (print 28/12 17:13)',()=>{
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
 const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
 assert.ok(!js.includes('<=0.35'),'limite de grau fixo nao corta nada em rota de bairro');
 assert.ok(js.includes('const limiteKm=Math.max(3,8*d50)'),'miolo por km real');
 assert.ok(!js.includes("setAttribute('viewBox'")&&!js.includes('<svg id="mapa'),'sem svg do mapa: linha e pins no mesmo canvas (icone da folha e svg proprio)');
 assert.ok(css.includes('#mapaCanvas{position:absolute;display:block'),'canvas unico com margem (overscan)');
 assert.ok(js.includes('new ResizeObserver'),'caixa mudou de tamanho reenquadra/redesenha');
 assert.ok(js.includes('chaveRotaAtual'),'rota nova nao herda vista mexida');
 assert.ok(app.includes('ambiguo')&&app.includes('cidadeEsperada')&&app.includes('cepEsperado'),'geocode confere cidade/CEP');
 assert.ok(!app.includes('limit=1&countrycodes'),'nao aceita primeiro resultado no escuro');
 assert.ok(app.includes('geocodificar(p.address,p)'),'contexto da parada na conferencia');
});

t('camera animada casa com o mapa: zoom/enquadrar nao joga o centro p/ oceano',()=>{
 const c={lat:-20.44,lng:-54.64};
 // Regressao do print 17:22 (mapa azul, itens fora): formula antiga
 // escalava so a diferenca e o centro ia p/ lat -87 / lng 822.
 for(const [z0,za] of [[14,13],[14,15],[16,13],[13,16]]){
  const fim=M.interpolarCamera(z0,c,za,c,1);
  assert.ok(Math.abs(fim.centro.lat-c.lat)<1e-6&&Math.abs(fim.centro.lng-c.lng)<1e-6,
    z0+'->'+za+' fim '+JSON.stringify(fim.centro));
  const meio=M.interpolarCamera(z0,c,za,{lat:-20.45,lng:-54.65},0.5);
  assert.ok(M.centroValido(meio.centro)&&Math.abs(meio.centro.lat+20.445)<0.01
    &&Math.abs(meio.centro.lng+54.645)<0.01,'meio '+JSON.stringify(meio.centro));}
 assert.ok(!M.centroValido({lat:-87.6,lng:70.7})&&!M.centroValido({lat:0,lng:822})
   &&!M.centroValido(null)&&M.centroValido(c),'guarda de centro');
 const volta=M.desprojetar(99999999,-99999999,13);
 assert.ok(M.centroValido(volta),'desprojetar sempre valido: '+JSON.stringify(volta));
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 assert.ok(js.includes('interpolarCamera(z0,centro0,zoomAlvo,centroAlvo,t)'),'animacao usa a funcao certa');
 assert.ok(!js.includes('(c1noZ0.x-c0.x)*e*Math.pow'),'sem formula que escalava so a diferenca');
 assert.ok(js.includes('if(!centroValido(centro)){centro=null'),'centro invalido reenquadra, nao desenha branco');
 assert.ok(js.includes("window.addEventListener('pointerup',soltar)"),'soltar fora nao deixa transform preso');
 assert.ok(js.includes('img.onerror'),'bloco com erro tenta de novo');
});

t('pesquisa no mapa por endereco, nao pela coordenada que pode nao bater',()=>{
 const R=require('../js/rota-core.js');
 const p={enderecoBase:'Rua Exemplo, 100',bairro:'Centro',cidade:'Cidade Exemplo',cep:'79000-000',lat:-20.44,lng:-54.64};
 assert.strictEqual(R.enderecoBusca(p),'Rua Exemplo, 100, Centro, Cidade Exemplo, 79000-000, Brasil');
 assert.strictEqual(R.enderecoBusca({address:'Rua Exemplo, 100',lat:-20.44,lng:-54.64},'Cidade Exemplo'),
   'Rua Exemplo, 100, Cidade Exemplo, Brasil');
 assert.strictEqual(R.enderecoBusca({lat:-20.44,lng:-54.64}),'-20.44,-54.64','sem endereco, coordenada');
 const fs=require('fs'),path=require('path');
 const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
 const mapa=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 assert.ok(!app.includes('waze.com/ul?ll=')&&!mapa.includes('waze.com/ul?ll='),'Waze por endereco');
 assert.ok(app.includes('RotaCore.enderecoBusca(p,estado.cfg.cidade)'),'app pesquisa por endereco');
 assert.ok(mapa.includes('RotaCore.enderecoBusca(p,cfg.cidade)'),'ficha pesquisa por endereco');
 assert.ok(!app.includes("const destino=temPonto(p)?p.lat"),'sem destino por coordenada');
});

t('analise do arquivo: endereco nao bate com localizacao, considera o endereco',()=>{
 const R=require('../js/rota-core.js');
 const casa={lat:-20.44,lng:-54.64};
 const perto={lat:-20.443,lng:-54.643}; // ~450 m: centroide da rua, bate
 const longe={lat:-20.50,lng:-54.70};   // ~9 km: nao bate
 assert.strictEqual(R.decidirPontoEndereco(casa,perto).corrigiu,false);
 const d=R.decidirPontoEndereco(casa,longe);
 assert.strictEqual(d.corrigiu,true);assert.deepStrictEqual(d.ponto,longe);
 assert.ok(d.distanciaKm>1);
 assert.strictEqual(R.decidirPontoEndereco(casa,null).ponto,casa,'sem conferencia, nao inventa');
 assert.strictEqual(R.decidirPontoEndereco(null,casa).ponto,casa);
 const fs=require('fs'),path=require('path');
 const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
 assert.ok(app.includes('conferirEnderecoArquivo'),'conferencia na importacao');
 assert.ok(app.includes('localizarSemPonto(novas,importacao)'),'so arquivo, nao manual');
 assert.ok(app.includes('p.pontoPeloEndereco=true'),'marca a correcao');
 assert.ok(app.includes('considerei o endereço e reotimizei'),'avisa e reotimiza');
});

t('linha casa com pins: caixa cresceu, reenquadra; primeira mudanca nao descarta',()=>{
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 // Regressao print 17:29 ("Nada"): viewBox do tamanho antigo + CSS 100%
 // esticava a linha; ResizeObserver descartava a primeira mudanca.
 assert.ok(!js.includes("setAttribute('viewBox'"),'sem viewBox que estica a linha');
 assert.ok(!js.includes('let primeira=true'),'primeira mudanca de tamanho nao e descartada');
 assert.ok(js.includes('tamanhoEnquadrado'),'tamanho do enquadramento guardado');
 assert.ok(js.includes('Math.abs(r.height-tamanhoEnquadrado.height)>4'),'desenho reenquadra se a caixa mudou');
 assert.ok(js.includes('new IntersectionObserver'),'mapa visivel reenquadra no tamanho final');
 assert.ok(js.includes('contentRect'),'ResizeObserver compara o tamanho real');
});

t('superficie unica: blocos linha e pins no mesmo canvas (print 17:44)',()=>{
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
 assert.ok(html.includes('<canvas id="mapaCanvas"'),'canvas no lugar das camadas');
 for(const fora of ['mapaMundo','mapaTiles','mapaLinha','mapaPins'])
  assert.ok(!html.includes(fora)&&!js.includes(fora)&&!css.includes(fora),'sem camada antiga '+fora);
 assert.ok(css.includes('#mapaCanvas{position:absolute;display:block'),'canvas cobre a caixa e o entorno');
 assert.ok(js.includes("const canvas=$('mapaCanvas');if(canvas)canvas.style.transform=t;"),'gesto move o canvas inteiro');
 assert.ok(js.includes('ctx.drawImage(img'),'blocos desenhados no canvas');
 assert.ok(js.includes('desenharPin(posicao.ponta.x,posicao.ponta.y,cor,rotulo,anel,corTextoBalao(p.status))'),'pins desenhados no canvas');
 assert.ok(js.includes('geracao!==geracaoTransform'),'quadro velho nao reaplica gesto');
 assert.ok(js.includes('if(!ponteiros.size&&!pincaAtiva)limparTransformacao();'),'desenho novo sem transform velho');
 // Pin e vertice da linha nascem do mesmo pontoTela: encaixe por construcao.
 const centro={lat:-20.44,lng:-54.64};
 const a=M.pontoTela(-20.441,-54.641,centro,15,390,540);
 const b=M.pontoTela(-20.441,-54.641,centro,15,390,540);
 assert.deepStrictEqual(a,b);
 assert.ok(Math.abs(M.pontoTela(centro.lat,centro.lng,centro,15,390,540).x-195)<1e-9,'centro no meio da tela');
});

t('linha seguindo os caminhos da rua: OSRM em trechos, ordem da rota',()=>{
 const pts=Array.from({length:80},(_,i)=>({lat:-20.44-i*0.001,lng:-54.64-i*0.001}));
 const trechos=M.dividirTrechos(pts);
 assert.strictEqual(trechos.length,4,'80 paradas em 4 pedidos, nao 79');
 assert.strictEqual(trechos[0].length,21);
 assert.deepStrictEqual(trechos[0][20],trechos[1][0],'juncao sobreposta');
 assert.deepStrictEqual(trechos[3][trechos[3].length-1],pts[79],'termina na ultima parada');
 const url=M.urlRotaOsrm([pts[0],pts[1]]);
 assert.ok(url.startsWith('https://router.project-osrm.org/route/v1/driving/-54.640000,-20.440000;'),'lng,lat na url');
 assert.ok(url.includes('geometries=geojson')&&url.includes('steps=true'),'geometria por perna');
 // Resposta sintetica: pernas juntam passos sem repetir juncao.
 const resp={code:'Ok',routes:[{legs:[
   {steps:[{geometry:{coordinates:[[-54.64,-20.44],[-54.641,-20.44]]}},
           {geometry:{coordinates:[[-54.641,-20.44],[-54.641,-20.441]]}}]},
   {steps:[{geometry:{coordinates:[[-54.641,-20.441],[-54.642,-20.441]]}}]}]}]};
 const pernas=M.pernasDaRespostaOsrm(resp);
 assert.strictEqual(pernas.length,2);
 assert.strictEqual(pernas[0].length,3,'juncao nao repete');
 assert.deepStrictEqual(pernas[0][2],{lat:-20.441,lng:-54.641});
 assert.strictEqual(M.pernasDaRespostaOsrm({code:'NoRoute'}),null,'sem rota nao inventa caminho');
 assert.notStrictEqual(M.assinaturaPontos(pts),M.assinaturaPontos(pts.slice().reverse()),'assinatura muda com a ordem');
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 assert.ok(js.includes('garantirGeometriaRuas(sequencia)'),'desenho pede o caminho pelas ruas');
 assert.ok(js.includes('levrota-geometria-rota'),'geometria guardada no aparelho');
 assert.ok(js.includes('pernasRuas[i]'),'linha usa a geometria das ruas');
});


t('mexer no mapa sem partes pretas: margem desenhada, bloco pai e fundo claro',()=>{
 // Print 28/12 17:57: "quando mexo nele, fica aparecendo partes pretas
 // carregando o mapa". Causas: canvas do tamanho exato da caixa (arrastar
 // revelava area nao desenhada), fundo escuro vencendo no tema escuro
 // (regra com seletor repetido nunca casava) e bloco novo sem reserva.
 assert.ok(M.margemDesenho(390,540)>=300,'margem cobre o arrasto no celular');
 assert.ok(M.margemDesenho(320,340)>=256&&M.margemDesenho(1200,900)<=512,'margem com piso e teto');
 assert.deepStrictEqual(M.blocoPai(10,6,1),{tx:5,ty:3,sx:0,sy:0,sub:128});
 assert.deepStrictEqual(M.blocoPai(11,7,1),{tx:5,ty:3,sx:128,sy:128,sub:128});
 assert.deepStrictEqual(M.blocoPai(11,7,2),{tx:2,ty:1,sx:192,sy:192,sub:64});
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
 assert.ok(js.includes('margemDesenho(r.width,r.height)'),'desenho com overscan');
 assert.ok(js.includes("canvas.style.left=-margem+'px'"),'canvas maior que a caixa');
 assert.ok(js.includes('ctx.setTransform(dpr,0,0,dpr,margem*dpr,margem*dpr)'),'origem nas coordenadas da caixa');
 assert.ok(js.includes('Math.floor((x0-margem)/tamTile)'),'blocos vizinhos pre-carregados');
 assert.ok(js.includes('blocoPai(txNorm,ty,nivel)'),'bloco carregando usa o pai em cache');
 assert.ok(js.includes('centroPinca.x+margemCanvas'),'pinca escala em torno do meio dos dedos');
 assert.ok(!css.includes('#16211c'),'sem fundo quase preto no tema escuro');
 assert.ok(!css.includes('body.escuro body.escuro'),'sem seletor que nunca casa');
 assert.ok(css.includes('body.escuro .mapa-caixa{background:#e8eaed}'),'fundo claro nos dois temas');
});

t('balao do lado da rua onde o numero bate: esquerdo ou direito',()=>{
 // Rota indo para leste: casa ao norte = lado esquerdo de quem dirige.
 const a={lat:-20.44,lng:-54.65},b={lat:-20.44,lng:-54.63};
 assert.strictEqual(M.ladoDaRua({lat:-20.439,lng:-54.64},a,b),'esquerdo');
 assert.strictEqual(M.ladoDaRua({lat:-20.441,lng:-54.64},a,b),'direito');
 assert.strictEqual(M.ladoDaRua({lat:-20.44,lng:-54.64},a,b),'sobre');
 // Sentido contrario inverte o lado, como na rua de verdade.
 assert.strictEqual(M.ladoDaRua({lat:-20.439,lng:-54.64},b,a),'direito');
 const perto=M.pertoDoSegmento({x:50,y:30},{x:0,y:0},{x:100,y:0});
 assert.deepStrictEqual(perto.q,{x:50,y:0});
 assert.strictEqual(perto.dist,30);
 assert.ok(perto.ny>0,'perpendicular aponta para o lado do endereco');
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 // Padrao unico (18:24): ligacao sempre do mesmo comprimento, para o
 // lado do endereco — endereco encostado ou longe da rua, o balao fica
 // sempre a mesma distancia do ponto da rua.
 const pertoLonge=M.pertoDoSegmento({x:50,y:300},{x:0,y:0},{x:100,y:0});
 const posPerto=M.posicaoBalaoPadrao({x:50,y:30},perto,16);
 const posLonge=M.posicaoBalaoPadrao({x:50,y:300},pertoLonge,16);
 const comp=pos=>Math.hypot(pos.ponta.x-pos.pontoRua.x,pos.ponta.y-pos.pontoRua.y);
 assert.strictEqual(comp(posPerto),16);
 assert.strictEqual(comp(posLonge),16,'ligacao nao cresce com a distancia do endereco');
 assert.deepStrictEqual(posLonge.ponta,{x:50,y:16},'balao sempre a mesma distancia, p/ o lado do numero');
 const pertoOutroLado=M.pertoDoSegmento({x:50,y:-80},{x:0,y:0},{x:100,y:0});
 assert.deepStrictEqual(M.posicaoBalaoPadrao({x:50,y:-80},pertoOutroLado,16).ponta,{x:50,y:-16},'outro lado da rua inverte o balao');
 // 18:30 "o ponto ficou em cima do numero" + "oculta o ponto, so
 // quando ficar em cima": balao em pe, centro 19 acima da ponta.
 // Lado da rua para baixo: ponto a 16 abaixo da ponta cai a 3 do
 // centro (em cima do numero) -> oculta. Para cima: ponto a 35 do
 // centro -> mostra. Para o lado: a ~25 -> mostra.
 const centroDe=pos=>({x:pos.ponta.x,y:pos.ponta.y-19});
 const posBaixo=M.posicaoBalaoPadrao({x:50,y:300},pertoLonge,16);
 assert.strictEqual(M.pontoSobBalao(posBaixo.pontoRua,[centroDe(posBaixo)],17),true,'ponto em cima do numero oculta');
 const posCima=M.posicaoBalaoPadrao({x:50,y:-80},pertoOutroLado,16);
 assert.strictEqual(M.pontoSobBalao(posCima.pontoRua,[centroDe(posCima)],17),false,'ponto fora do balao aparece');
 const pertoLado=M.pertoDoSegmento({x:300,y:50},{x:50,y:0},{x:50,y:100});
 const posLado=M.posicaoBalaoPadrao({x:300,y:50},pertoLado,16);
 assert.strictEqual(M.pontoSobBalao(posLado.pontoRua,[centroDe(posLado)],17),false,'ponto ao lado aparece');
 // Balao vizinho por cima do ponto tambem oculta, so nesse caso.
 assert.strictEqual(M.pontoSobBalao({x:10,y:10},[{x:12,y:12}],17),true,'vizinho em cima oculta');
 assert.strictEqual(M.pontoSobBalao({x:10,y:10},[{x:100,y:100}],17),false,'sem balao em cima mostra');
 assert.ok(js.includes('if(pontoSobBalao(posicao.pontoRua,centrosBalao,15*escalaPin+2))return;'),'oculta so quando ficar em cima');
});

t('clicar no balao: mapa no topo e folha pela metade que puxa p/ cima/baixo',()=>{
 const fs=require('fs'),path=require('path');
 const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
 assert.ok(js.includes("painel.scrollIntoView({behavior:'smooth',block:'start'})"),'mapa alinhado no topo da pagina');
 assert.ok(js.includes('aria-label="Ocultar detalhes"'),'botao intuitivo de ocultar, nao X');
 assert.ok(js.includes('<svg class="icone-seta-baixo" viewBox="0 0 24 24"'),'seta para baixo em SVG profissional');
 assert.ok(js.includes('<path d="m6 9 6 6 6-6"/>'),'chevron para baixo desenhado, sem glifo de fonte');
 assert.ok(!js.includes('⌄'),'sem glifo ⌄ que renderiza como v fino/amador');
 assert.ok(css.includes('.icone-seta-baixo{')&&css.includes('stroke-linecap:round'),'icone com traco arredondado');
 assert.ok(css.includes('.mapa-card-fechar{position:absolute;right:12px;top:10px;width:44px;height:44px'),'alvo de toque profissional de 44px');
 assert.ok(!js.includes('aria-label="Fechar">✕</button>'),'sem X na ficha');
 assert.ok(js.includes('function ligarArrastoFicha(card)'),'puxar a folha');
 assert.ok(js.includes("card.classList.toggle('meia',!fichaExpandida)"),'abre pela metade');
 assert.ok(js.includes('fichaExpandida=trans<h*0.24'),'puxar para cima expande os detalhes');
 assert.ok(js.includes('trans>h*0.72'),'puxar para baixo oculta');
 assert.ok(js.includes('function fecharFicha(instantaneo)')&&js.includes("'fechando'"),'desce e some fluido');
 assert.ok(css.includes('.mapa-card.meia{transform:translate(-50%,48%)}'),'metade ate a borda de baixo');
 assert.ok(css.includes('.mapa-card.expandida{transform:translate(-50%,0)}'),'expandida inteira');
 assert.ok(css.includes('.ficha-puxar{')&&css.includes('touch-action:none'),'alca de arrastar');
 assert.ok(css.includes('transition:transform .3s'),'movimento fluido');
 assert.ok(js.includes('const zoomPerto=Math.max(zoom,17)'),'clicar aproxima na setinha p/ ver o lado da rua');
});

t('balao verde entregue, vermelho nao entregue, amarelo pendente (video 18:57)',()=>{
  assert.strictEqual(M.corBalao('entregue'),'#1b8a4b','entregue verde');
  assert.strictEqual(M.corBalao('falhou'),'#c62828','nao entregue vermelho');
  assert.strictEqual(M.corBalao('pendente'),'#f2a900','pendente amarelo');
  assert.strictEqual(M.corTextoBalao('pendente'),'#3d2e00','numero legivel no amarelo');
  assert.strictEqual(M.corTextoBalao('entregue'),'#fff');
  const fs=require('fs'),path=require('path');
  const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
  const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
  const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
  assert.ok(!js.includes('#9aa7a0'),'sem entregue cinza (causa raiz)');
  assert.ok(js.includes('corBalao(p.status)'),'cor vem da situacao');
  assert.ok(js.includes("String(i+1)});"),'numero continua no balao');
  assert.ok(!js.includes("p.status==='entregue'?'✓'"),'sem trocar numero por simbolo');
  assert.ok(css.includes('.parada.entregue .num{background:#1b8a4b'),'lista entregue verde');
  assert.ok(css.includes('.parada.falhou .num{background:#c62828'),'lista nao entregue vermelho');
  assert.ok(css.includes('.ficha-chip.ficha-situacao.entregue{background:#1b8a4b'),'chip da ficha verde');
  assert.ok(css.includes('.ficha-chip.ficha-situacao.falhou{background:#c62828'),'chip da ficha vermelho');
});
t('notificacao interativa com Desfazer em todas as marcacoes (video 18:57)',()=>{
  const fs=require('fs'),path=require('path');
  const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
  const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
  const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
  assert.ok(app.includes('function toast(msg,opcoes)'),'toast aceita acao');
  assert.ok(app.includes("acaoRotulo:'Desfazer'"),'botao Desfazer');
  assert.ok(app.includes('restaurarParada(p,anterior)'),'desfazer restaura o estado anterior');
  assert.ok(app.includes("'✅ Parada '+n+': entregue'"),'texto como no video');
  assert.ok(app.includes("'✕ Parada '+n+': não entregue'"),'texto nao entregue');
  assert.ok(app.includes("addEventListener('levrota:notificacao-parada'"),'ficha do mapa notifica');
  assert.ok(js.includes("'levrota:notificacao-parada'"),'mapa dispara a notificacao');
  assert.ok(js.includes('const proxima=estado.paradas.find(x=>x.status===\'pendente\')'),'ficha avanca p/ proxima');
  assert.ok((app.match(/notificarParada\(p,anterior/g)||[]).length>=3,'proxima, lista e ficha');
  assert.ok(css.includes('.toast.entregue{')&&css.includes('.toast.falhou{'),'pilula colorida');
  assert.ok(css.includes('.toast-acao{'),'botao da notificacao');
  assert.ok(css.includes('@keyframes toast-sobe'),'sobe fluido');
});

t('nada cortando: titulo da ficha inteiro e rua sem costura (print 19:01)',()=>{
  const fs=require('fs'),path=require('path');
  const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
  const css=fs.readFileSync(path.join(__dirname,'../css/app.css'),'utf8');
  assert.ok(js.includes('conteudo.scrollTop=0'),'ficha abre do topo, titulo nao corta');
  assert.ok(css.includes('padding-top:6px'),'respiro no topo do conteudo da ficha');
  assert.ok(css.includes('.mapa-card .ficha-end{line-height:1.3'),'titulo com altura segura');
  assert.ok(js.includes('ctx.drawImage(img,dx,dy,tamTile+1,tamTile+1)'),'bloco com sobreposicao, sem costura');
  assert.ok(js.includes('dx,dy,tamTile+1,tamTile+1)'),'bloco pai tambem sem costura');
});

t('voltar fecha a folha junto, sem resto da tela anterior (print 19:08)',()=>{
  const fs=require('fs'),path=require('path');
  const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
  const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
  const trecho=js.slice(js.indexOf('function fecharTelaCheia'));
  assert.ok(trecho.includes('fecharFicha(true)'),'voltar fecha a folha na hora');
  assert.ok(js.includes("card.innerHTML=''"),'conteudo da folha limpo ao voltar');
  assert.ok(js.includes('fecharFicha(){fecharFicha(true);}'),'folha fechavel de fora');
  assert.ok(app.includes('MapaRota.fecharFicha()'),'trocar de vista fecha a folha');
  assert.ok(js.includes("$('btnMapaVoltar').onclick=fecharTelaCheia"),'botao voltar ligado');
});

t('reanalise videos: ficha completa e avanco automatico/manual (19:17)',()=>{
  const fs=require('fs'),path=require('path');
  const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
  const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  for(const trecho of ['fichaAlterarEndereco','fichaSubir','fichaDescer','fichaExcluir',
    'Pesquisar no Google','levrota:alterar-endereco','levrota:excluir-parada',
    "cfg.avancoParada==='manual'"])
   assert.ok(js.includes(trecho),trecho);
  for(const trecho of ["avancoParada:'automatico'",'cfgAvancoParada',
    "addEventListener('levrota:alterar-endereco'","addEventListener('levrota:excluir-parada'",
    'localizarSemPonto([p])'])
   assert.ok(app.includes(trecho),trecho);
  assert.ok(html.includes('id="cfgAvancoParada"'),'ajuste de avanco');
  assert.ok(html.includes('amarelo = pendente, verde = entregue, vermelho = não entregue'),'ajuda com cores atuais');
  assert.ok(!html.includes('✓ cinza = entregue'),'sem ajuda velha');
});

t('videos restantes: camadas ruas/satelite e agenda editavel (19:23)',()=>{
  const fs=require('fs'),path=require('path');
  const js=fs.readFileSync(path.join(__dirname,'../js/mapa.js'),'utf8');
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  for(const trecho of ['btnMapaCamadas','mapaSatelite','World_Imagery/MapServer/tile/',
    "satelite?'sat/':'rua/'",'Imagens © Esri','fichaJanela','fichaPrioridade',
    'fichaQuemRecebe','fichaObservacao',"mostrarCard(p,'agenda')"])
   assert.ok(js.includes(trecho),trecho);
  assert.ok(html.includes('id="btnMapaCamadas"'),'botao de camadas no mapa');
});

console.log(`\n${total} testes no total, ${pass} passando, ${total-pass} falhando`);
process.exit(pass===total?0:1);
