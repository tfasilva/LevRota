'use strict';
const fs=require('fs');const path=require('path');const assert=require('assert');
const raiz=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(raiz,'index.html'),'utf8');
const css=fs.readFileSync(path.join(raiz,'css/app.css'),'utf8');
const app=fs.readFileSync(path.join(raiz,'js/app.js'),'utf8');
let total=0,passando=0;
function teste(nome,fn){total++;try{fn();passando++;console.log('ok -',nome);}catch(e){console.error('falhou -',nome,e.message);process.exitCode=1;}}
teste('primeira pagina objetiva: menu, importar, nova rota, otimizar, mapa e paradas',()=>{
 for(const id of ['btnMenu','btnInicioImportar','btnNovaRota','btnOtimizar','btnMapaTelaCheia','listaParadas','cardsResumo'])
  assert(html.includes('id="'+id+'"'),id);
 assert(html.includes('☰'));
 // detalhes nao ficam soltos na primeira pagina: nascem ocultos como vista
 for(const vista of ['dashboard','adicionar','partida','acoes','usuarios','ajustes'])
  assert(html.includes('vista-detalhe oculto')&&html.includes('data-vista-nome="'+vista+'"'),vista);
});
teste('menu lateral tem dashboard/relatorios, configuracoes e demais detalhes',()=>{
 for(const trecho of ['menuLateral','menuFundo','btnFecharMenu','Dashboard e relatórios','Configurações',
  'Editar rota','Adicionar manualmente','Ponto de partida e GPS','Mostrar no mapa','Ações da rota',
  'Gerenciador de usuários','Bloquear agora','btnInicioAjustes','btnTema','btnInstalar'])
  assert(html.includes(trecho),trecho);
});
teste('abrir item do menu mostra so aquela parte e volta ao inicio',()=>{
 for(const trecho of ['function abrirMenu','function fecharMenu','function abrirVista','btnVoltarInicio',
  "abrirVista('inicio')","querySelectorAll('.menu-item[data-vista]')","querySelectorAll('.vista-inicio,.inicio-acoes')"])
  assert(app.includes(trecho),trecho);
 assert(css.includes('.menu-lateral{')&&css.includes('.menu-lateral.aberto{transform:translateX(0)}'));
 assert(css.includes('body.menu-aberto{overflow:hidden}'));
});
teste('dashboard com relatorios ligado aos dados reais da rota',()=>{
 for(const trecho of ['painelDashboard','dashboardCards','dashboardDetalhe','function renderDashboard',
  'data-atalho="btnCompartilhar"','data-atalho="btnExportarCsv"','data-atalho="btnImprimir"','data-atalho="btnBackup"'])
  assert((html+app).includes(trecho),trecho);
 assert(app.includes('renderDashboard(r);'));
});
teste('mapa embutido na inicial com rota, tela cheia por cima',()=>{
 assert(css.includes('body.tem-rota[data-vista="inicio"] .mapa-painel{display:block}'));
 assert(css.includes('.mapa-painel.tela-cheia{display:flex!important}'));
 assert(app.includes("btn.dataset.acao==='mapa'"));
 assert(html.indexOf('id="cardsResumo"')<html.indexOf('id="btnOrganizacao"'),'cards antes da organizacao');
 assert(html.indexOf('id="btnOrganizacao"')<html.indexOf('id="mapaPainel"'),'organizacao antes do mapa');
 assert(html.indexOf('id="mapaPainel"')<html.indexOf('id="painelParadas"'),'mapa antes dos cards dos pacotes');
});
teste('pagina inicial organizada e upload da rota intuitivo',()=>{
 for(const id of ['btnInicioAdicionar','zonaUpload','arquivoEscolhido','manualCard','barraProgresso'])
  assert(html.includes('id="'+id+'"'),id);
 for(const trecho of ['Rota de hoje','Importar arquivo da rota','Toque para escolher o arquivo',
  'arraste e solte aqui','Passo 2','Adicionar uma parada','Endereço *'])
  assert(html.includes(trecho),trecho);
 assert(html.indexOf('zonaUpload')<html.indexOf('manualCard'),'upload antes do manual');
 assert(app.includes('processarArquivoImportacao')&&app.includes("classList.add('arrastando')"));
 assert(app.includes('Página inicial em dois estados'));
 for(const trecho of ['.cards-essenciais{','.zona-upload{','.passos-rota{','.ferramentas-rota{','.grade-manual{'])
  assert(css.includes(trecho),trecho);
});
console.log(`menu-lateral: ${passando}/${total} passando`);
teste('proxima parada na frente: navegar e confirmar em um toque',()=>{
 assert(html.includes('id="proximaParada"')&&html.includes('vista-inicio so-com-rota" id="proximaParada"'));
 assert(html.indexOf('id="cardsResumo"')<html.indexOf('id="proximaParada"'),'cards no topo, proxima depois da organizacao');
 for(const trecho of ['function renderProxima','Próxima parada','🧭 Navegar','✅ Entreguei','✕ Não deu',
   "data-proxima=\"mapa\"",'MapaRota.selecionar','Rota concluída'])
  assert(app.includes(trecho),trecho);
 assert(app.includes('renderProxima(r);'),'render chama a proxima');
 for(const trecho of ['.proxima-cab{','.proxima-acoes .btn{','.proxima-num{'])
  assert(css.includes(trecho),trecho);
});

teste('paginas do menu agrupadas, com descricao e contadores ao vivo',()=>{
 for(const trecho of ['menu-grupo','Rota do dia','Relatórios','Conta e ajustes',
   'Próxima parada e ações rápidas','Liberar, bloquear e assinaturas','data-badge="pendentes"'])
  assert(html.includes(trecho),trecho);
 assert(app.includes("badge('pendentes'")&&app.includes("badge('partida'"));
 assert(css.includes('.menu-badge{')&&css.includes('.menu-grupo{'));
});

teste('tocar no item da rota abre o mapa na ficha da parada',()=>{
 assert(app.includes('li.dataset.paradaId=p.id'));
 assert(app.includes("closest('[data-parada-id]')"));
 assert(app.includes('MapaRota.selecionar(item.dataset.paradaId)'));
});

teste('duracao real da entrega anterior ate a atual, no relatorio',()=>{
 for(const trecho of ['function registrarEntrega','duracaoMinReal','entregueEm',
   'Duração média/entrega','Duracao desde a entrega anterior (min)','desde a entrega anterior'])
  assert(app.includes(trecho),trecho);
 const mapa=require('fs').readFileSync(require('path').join(__dirname,'../js/mapa.js'),'utf8');
 assert(mapa.includes('duracaoMinReal')&&mapa.includes('pré-selecionado da lista'));
});

teste('navegar joga no Google Maps, sem botao de carro duplicado',()=>{
 for(const trecho of ['Navegar no Maps',"gpsPadrao:'maps'",'btnMapsTudo',
   'btnMenuGpsPadrao','GPS padrão','cfgGpsPadrao','Google Maps (padrão)',
   'function gpsPadrao()','gpsPadraoEscolhido:true'])
  assert((html+app).includes(trecho),trecho);
 assert(!app.includes('cfgNavegador')&&!html.includes('Navegador padrão'),'sem rotulo antigo');
 assert(app.includes("if(!(e.cfg&&e.cfg.gpsPadraoEscolhido))m.cfg.gpsPadrao='maps';"),
   'estado antigo sem escolha nasce em Maps');
 assert(app.includes('Navegar no Waze')&&app.includes('🧭 Navegar · Waze'),
   'Waze vira padrao so se escolhido no menu');
 // 18:45 escolheu no menu, mudou na hora no botao do card, sem Salvar.
 assert(app.includes("$('cfgGpsPadrao').onchange="),'escolha aplica na hora');
 assert(app.includes('o botão Navegar já direciona para ele'));
 // Carro e o mesmo direcionamento do Maps: nenhum botao/funcao de carro sobra.
 for(const trecho of ['Enviar p/ carro','Compartilhar rota com o carro','btnCompartilharRota',
   'compartilharDestino','compartilharRota','fichaCompartilhar','🚗 Carro'])
  assert(!(html+app).includes(trecho),trecho);
 const mapa=require('fs').readFileSync(require('path').join(__dirname,'../js/mapa.js'),'utf8');
 assert(mapa.includes('🧭 Maps')&&!mapa.includes('fichaCompartilhar'));
 assert(mapa.includes("cfg.gpsPadrao==='waze'"),'ficha respeita o GPS padrao');
 assert(css.includes('.proxima-acoes .btn{flex:1 1 42%}'),'proxima parada 2x2 parelho');
});

teste('relatorio do dia completo: dia, paradas, km, duracao total, media e cada parada',()=>{
 for(const trecho of ['function relatorioDia','Relatório do dia','Quantidade de paradas',
   'Km do percurso','Duracao total (min)','Media de tempo por entrega','Duração total','Média de tempo'])
  assert(app.includes(trecho),trecho);
 assert(css.includes('.relatorio-tabela{'));
});

teste('sem rota so importar/manual; com rota cards no topo',()=>{
 for(const trecho of ['so-com-rota','Sem rota para hoje: importe a lista do dia ou insira as paradas manualmente',
   '🛣️ Percurso total','📦 Quantidade total','⏳ Quantos faltam','⏱️ Tempo estimado total',
   "classList.toggle('tem-rota'","classList.toggle('sem-rota'"])
  assert((html+app).includes(trecho),trecho);
 assert(css.includes('body.sem-rota .so-com-rota{display:none!important}'));
 assert(html.includes('Inserir manualmente'));
});

teste('organizacao dos pacotes: janela, separacao, sacos e sair',()=>{
 for(const id of ['btnOrganizacao','organizacaoPacotes','btnSairOrganizacao','separacaoSacos',
   'paradasPorSaco','listaSacos','organizacaoResumo','btnSairOrganizacaoFim'])
  assert(html.includes('id="'+id+'"'),id);
 for(const trecho of ['De 10 em 10 paradas','Voltar à página inicial','último saco',
   'function abrirOrganizacao','function fecharOrganizacao','function renderOrganizacao',
   'RotaCore.organizarSacos','data-saco-carregado','🧺 Saco '])
  assert((html+app).includes(trecho),trecho);
 for(const trecho of ['.organizacao{','.saco-card{','.saco-item{','body.organizacao-aberta{overflow:hidden}'])
  assert(css.includes(trecho),trecho);
 // Sacos fechados ao abrir, + detalha; cabecalho Saco/Ordem/Paradas e
 // alerta de ordens variadas para nao por pacote em saco errado.
 for(const trecho of ['sacosAbertos.clear()','data-saco-alternar','aria-expanded',
   ' / Ordem ',' | Paradas ','Ordens do pacote variadas neste saco',
   'não colocar em saco errado','saco-alerta'])
  assert((app+css).includes(trecho),trecho);
 assert(app.includes("aberto?'':' hidden'"),'saco nasce fechado');
 // 18:32 carregado EM LOTE por saco: Saco 1 tem o botao dele, e assim
 // sucessivamente; um toque marca o saco inteiro, outro desmarca.
 for(const trecho of ['data-saco-lote','🚚 Carregar saco','✅ Carregado',
   'carregado em lote','paradas carregadas','saco-acoes','saco-lote'])
  assert((html+app+css).includes(trecho),trecho);
 assert(app.includes('pendentes.forEach(x=>{x.carregado=alvo;})'),'lote marca todas as pendentes do saco');
 // 18:43 sem Foto e sem Carregar nos cards da lista: carregado so no
 // controle dos sacos; localizador indica o saco sem marcar fora dele.
 for(const trecho of ['data-foto','📸 Foto','parada-foto','p.foto','data-acao="carregado"',
   "acao==='carregado'",'existente.carregado=true'])
  assert(!app.includes(trecho)&&!css.includes(trecho),'fora do card: '+trecho);
 assert(app.includes('data-saco-lote')&&app.includes('data-saco-carregado'),
   'carregado continua na Organizacao dos Sacos');
 assert(app.includes('marque carregado na Organização dos Sacos'));
});

teste('importacao ja nasce otimizada, mapa e cards na ordem',()=>{
 for(const trecho of ['function otimizarRota','Rota importada já nasce otimizada',
   'aguardandoOtimizacao','otimizadaEm','✨ ordem otimizada','Pacotes na ordem da rota',
   'Rota no mapa'])
  assert((html+app).includes(trecho),trecho);
});

teste('card separado para cada pacote, com ordem e ID',()=>{
 for(const trecho of ['function pacotesDaParada','function cardsPacotes','pacote-card',
   'Ordem do pacote','ID / código','pacotes nesta parada — um card para cada pacote',
   'Sem código na lista','saco-pacote-card'])
  assert((app+css).includes(trecho),trecho);
});

teste('inicial limpa: rota de hoje fechada, importar/manual so antes, mapa no card',()=>{
 for(const id of ['btnAlternarRotaHoje','rotaHojeDetalhes','viradaDia',
   'btnContinuarRotaAnterior','btnDevolverGalpao'])
  assert(html.includes('id="'+id+'"'),id);
 assert(html.includes('id="rotaHojeDetalhes" class="rota-hoje-detalhes" hidden'),'info nasce fechada');
 assert(html.includes('aria-expanded="false"'),'botao + recolhido');
 assert(html.includes('🧺 Organização dos Sacos</button>'),'so o nome no botao');
 assert(html.includes('✨ Otimizar rota</button>'),'otimizar so o nome');
 assert(!html.includes('btnMostrarMapa'),'sem mapa em tela cheia no topo');
 assert(html.indexOf('btnMapaTelaCheia')>html.indexOf('id="mapaPainel"'),'tela cheia dentro do card do mapa');
 assert(html.includes('inicio-botoes so-sem-rota'),'importar/manual so sem rota');
 assert(css.includes('body.tem-rota .so-sem-rota{display:none!important}'));
 for(const trecho of ["data-acao=\"editar-rota\"","data-acao=\"adicionar-manual\"",
   'Editar rota','Adicionar manualmente'])
  assert(html.includes(trecho),trecho);
 assert(html.indexOf('id="btnNovaRota"')>html.indexOf('id="menuLateral"'),'nova rota no menu');
});

teste('virada do dia: concluida vai aos relatorios, pendente pergunta continuar/devolver',()=>{
 for(const trecho of ['function verificarViradaDia','function arquivarRotaAtual',
   'Devolvidos Galpão','Continuar a rota anterior','btnDevolverGalpao',
   'Encerrar rota e liberar nova importação','Relatórios de rotas anteriores',
   'viradaPerguntadaEm','setTimeout(verificarViradaDia,60)'])
  assert((html+app).includes(trecho),trecho);
 assert(css.includes('.virada-dia{'));
 // Detalhes do procedimento no i, no fim do titulo, nascendo fechados:
 // na janela so o fato (data/faltam) e os botoes de continuar/devolver.
 for(const trecho of ['btnViradaDiaInfo','viradaDiaDetalhes','info-i',
   'aria-controls="viradaDiaDetalhes"','Detalhes do procedimento'])
  assert(html.includes(trecho),trecho);
 assert(html.indexOf('id="viradaDiaTitulo"')<html.indexOf('id="btnViradaDiaInfo"'),'i no fim do titulo');
 assert(html.includes('id="viradaDiaDetalhes" class="virada-dia-detalhes oculto"'),'detalhes nascem fechados');
 assert(html.includes('Continuar mantém todo o fluxo dela'),'procedimento dentro do i');
 assert(!app.includes('Continuar mantém todo o fluxo dela'),'procedimento fora do texto da janela');
 for(const trecho of ["$('btnViradaDiaInfo').onclick","setAttribute('aria-expanded'"])
  assert(app.includes(trecho),trecho);
 assert(css.includes('.info-i{')&&css.includes('.virada-dia-topo{'));
});

teste('partida pesquisavel mostra resultados e fica padrao por usuario',()=>{
 for(const id of ['partidaResultados','enderecoResultados'])
  assert(html.includes('id="'+id+'"'),id);
 for(const trecho of ['buscarEnderecos','ligarBuscaEndereco','data-busca-endereco',
   'Buscando','Nenhum resultado para','partidaPadrao','definirPartida',
   'partida padrão deste usuário','fica até você trocar manualmente',
   "ligarBuscaEndereco('partida','partidaResultados'",
   "ligarBuscaEndereco('fEndereco','enderecoResultados'",
   'document.activeElement!=='])
  assert(app.includes(trecho),trecho);
 // arquivar rota nova nasce com a partida padrao; estado e por usuario
 assert(app.includes('if(estado.partidaPadrao)estado.partida={...estado.partidaPadrao}'));
 assert(app.includes('bancoUsuarios.dados[bancoUsuarios.atualId]=estado'));
});

teste('cards limpos sem duplicar informacao',()=>{
 for(const trecho of ['parada-chips','acoes-principais','acoes-secundarias',
   'Navegar · Maps','pacote-card-corpo','Ordem #'])
  assert((app+css).includes(trecho),trecho);
 assert(!app.includes('· 📦 ${p.packages'),'meta sem repetir pacotes');
 assert(!css.includes('.pacote-card dl'),'sem grade antiga do pacote');
});
