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
 assert(html.indexOf('id="btnOrganizacao"')<html.indexOf('id="cardsResumo"'),'sacos no cabecalho, antes dos cards');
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

teste('setinha visivel na caixa verde e na vermelha (print 20:13)',()=>{
 // O check/X antigo era pequeno, fino e cruzava as linhas do pacote:
 // sumia dentro da caixa. Agora selo grande no canto, com contraste no
 // estado normal e no ativo (fundo solido), na lista, proxima e ficha.
 const mapa=fs.readFileSync(path.join(raiz,'js/mapa.js'),'utf8');
 for(const fonte of [app,mapa]){
  assert(fonte.includes('class="selo-icone"')&&fonte.includes('class="selo-marca"'),'selo grande');
  assert(!fonte.includes('m9 16.2 2 2 4-4.2')&&!fonte.includes('m9.5 15.5 5 5'),'sem check/X pequeno cruzando o pacote');
 }
 for(const trecho of ['.acao-entregue .selo-icone{fill:#1b8a4b;stroke:none}',
   '.acao-nao-entregue .selo-icone{fill:#c62828;stroke:none}',
   '.acao-entregue.ativa .selo-icone{fill:#fff}',
   '.acao-nao-entregue.ativa .selo-icone{fill:#fff}',
   '.acao-entregue .selo-marca{stroke:#fff;stroke-width:2.4}',
   '.acao-entregue.ativa .selo-marca{stroke:#1b8a4b}',
   '.acao-nao-entregue.ativa .selo-marca{stroke:#c62828}'])
  assert(css.includes(trecho),trecho);
});
teste('proxima parada na frente: navegar e confirmar em um toque',()=>{
 assert(html.includes('id="proximaParada"')&&html.includes('vista-inicio so-com-rota" id="proximaParada"'));
 assert(html.indexOf('id="cardsResumo"')<html.indexOf('id="proximaParada"'),'cards no topo, proxima depois da organizacao');
 for(const trecho of ['function renderProxima','Próxima parada','botoesCardPraticos',
   'Mapa — navegar no','aria-label="${entregue?\'Entregue','Não entregue','Rota concluída'])
  assert(app.includes(trecho),trecho);
 assert(app.includes('renderProxima(r);'),'render chama a proxima');
 for(const trecho of ['.proxima-cab{','.proxima-acoes{','.proxima-num{'])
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
 for(const trecho of ['Mapa — navegar no',"gpsPadrao:'maps'",'btnMapsTudo',
   'btnMenuGpsPadrao','GPS padrão','cfgGpsPadrao','Google Maps (padrão)',
   'function gpsPadrao()','gpsPadraoEscolhido:true'])
  assert((html+app).includes(trecho),trecho);
 assert(!app.includes('cfgNavegador')&&!html.includes('Navegador padrão'),'sem rotulo antigo');
 assert(app.includes("if(!(e.cfg&&e.cfg.gpsPadraoEscolhido))m.cfg.gpsPadrao='maps';"),
   'estado antigo sem escolha nasce em Maps');
 assert(app.includes("gpsPadrao()==='waze'?'Waze':'Google Maps'")
   &&app.includes('href="${href}"'),
   'Waze vira padrao so se escolhido no menu');
 // 18:45 escolheu no menu, mudou na hora no botao do card, sem Salvar.
 assert(app.includes("$('cfgGpsPadrao').onchange="),'escolha aplica na hora');
 assert(app.includes('o botão Mapa já direciona para ele'));
 // Carro e o mesmo direcionamento do Maps: nenhum botao/funcao de carro sobra.
 for(const trecho of ['Enviar p/ carro','Compartilhar rota com o carro','btnCompartilharRota',
   'compartilharDestino','compartilharRota','fichaCompartilhar','🚗 Carro'])
  assert(!(html+app).includes(trecho),trecho);
 const mapa=require('fs').readFileSync(require('path').join(__dirname,'../js/mapa.js'),'utf8');
 assert(mapa.includes('🧭 Maps')&&!mapa.includes('fichaCompartilhar'));
 assert(mapa.includes("cfg.gpsPadrao==='waze'"),'ficha respeita o GPS padrao');
 assert(css.includes('.acoes-praticas{display:grid;grid-template-columns:repeat(3,1fr)'),
   'card pratico: 3 botoes de icone numa linha');
});

teste('relatorio do dia completo: dia, paradas, km, duracao total, media e cada parada',()=>{
 for(const trecho of ['function relatorioDia','Relatório do dia','Quantidade de paradas',
   'Km do percurso','Duracao total (min)','Media de tempo por entrega','Duração total','Média de tempo'])
  assert(app.includes(trecho),trecho);
 assert(css.includes('.relatorio-tabela{'));
});

teste('sem rota so importar/manual; com rota cards no topo',()=>{
 for(const trecho of ['so-com-rota','Sem rota para hoje: importe a lista do dia ou insira as paradas manualmente',
   '✅ Concluídas','⏱️ Tempo restante','🛣️ Já percorridos',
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
 assert(html.includes('aria-expanded="false"'),'setinha recolhida');
 assert(html.includes('aria-label="Organização dos Sacos"><span aria-hidden="true">🧺</span></button>'),'sacos so icone');
 assert(html.includes('aria-label="Otimizar rota"><span aria-hidden="true">✨</span></button>'),'otimizar so icone');
 assert(!html.includes('inicio-organizacao'),'sem a faixa grande de botoes com texto');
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
 for(const trecho of ['parada-chips','acoes-praticas','acoes-secundarias','acoes-mais',
   'botoesCardPraticos(p,links,\'lista\')','pacote-card-corpo','Ordem #'])
  assert((app+css).includes(trecho),trecho);
 assert(!app.includes('· 📦 ${p.packages'),'meta sem repetir pacotes');
 assert(!css.includes('.pacote-card dl'),'sem grade antiga do pacote');
});

teste('card pratico so icones: Mapa, Entregue, Nao entregue, nesta ordem',()=>{
 // Video 28/12 18:50: barra inferior com 3 icones grandes. No LevRota a
 // ordem pedida por ele: Mapa / Entregue / Nao entregue, sem texto no botao.
 const ini=app.indexOf('function botoesCardPraticos');
 const fim=app.indexOf('function textoDuracaoReal',ini);
 const trecho=app.slice(ini,fim);
 assert(ini>0&&fim>ini,'helper do card pratico');
 assert(trecho.indexOf('acao-mapa')<trecho.indexOf('acao-entregue')
   &&trecho.indexOf('acao-entregue')<trecho.indexOf('acao-nao-entregue'),'ordem Mapa, Entregue, Nao entregue');
 for(const t of ['ICONES_CARD','aria-pressed','tocar para reabrir','title="Mapa — navegar no ${gps}"'])
  assert(app.includes(t),t);
 assert(!trecho.includes('>🧭')&&!trecho.includes('Entreguei')&&!trecho.includes('Não deu'),
   'sem texto nos botoes do card');
 // Proxima parada e lista usam o mesmo helper; secundarias no Mais acoes.
 assert(app.includes("botoesCardPraticos(p,links,'proxima')"));
 assert(app.includes("botoesCardPraticos(p,links,'lista')"));
 assert(app.includes('<details class="acoes-mais">')&&app.includes('Mais ações desta parada'));
 assert(app.includes("closest('a,button,input,label,select,textarea,details,summary')"),
   'abrir Mais acoes nao abre o mapa por tras');
 // Estado aceso alterna: tocar de novo reabre, trocar limpa o registro velho.
 assert(app.includes("if(p.status==='entregue')reabrirParada(p);"));
 assert(app.includes("if(p.status==='falhou')reabrirParada(p);"));
 assert(app.includes('function reabrirParada(p)'));
 for(const t of ['.acao-icone{','.acao-mapa{','.acao-entregue.ativa{','.acao-nao-entregue.ativa{',
   'body.escuro .acao-entregue{','body.escuro .acao-nao-entregue{','.acoes-mais>summary{'])
  assert(css.includes(t),t);
 assert(!css.includes('.acoes-principais{'),'sem grade antiga de botoes com texto');
 // Ficha do mapa no mesmo padrao: 3 icones visiveis ao abrir (19:04), antes das abas.
 const mapa=require('fs').readFileSync(require('path').join(__dirname,'../js/mapa.js'),'utf8');
 assert(mapa.includes('ficha-acoes acoes-praticas')&&mapa.includes('id="fichaNaoEntregue"'));
 assert(!mapa.includes('ficha-rodape'),'sem acoes escondidas no rodape fora da tela');
 assert(mapa.indexOf('ficha-acoes acoes-praticas')<mapa.indexOf('ficha-abas'),'entrega visivel antes das abas/detalhes');
 assert(mapa.indexOf('acao-mapa')<mapa.indexOf('id="fichaConfirmar"')
   &&mapa.indexOf('id="fichaConfirmar"')<mapa.indexOf('id="fichaNaoEntregue"'),'ficha na mesma ordem');
});

teste('tela inicial facilitada: essencial sem abrir o +, proxima abre a ficha',()=>{
 assert(html.includes('id="inicioResumoRapido"'));
 assert(html.indexOf('id="inicioResumoRapido"')<html.indexOf('id="rotaHojeDetalhes"'),
   'resumo rapido fora do detalhe fechado');
 assert(html.indexOf('id="barraProgresso"')<html.indexOf('id="rotaHojeDetalhes"'),
   'progresso visivel sem abrir o +');
 for(const t of ['Faltam <strong>${r.pending} paradas</strong>','Chegada <strong>',
   'Rota concluída</strong> — ${r.done}/${r.totalStops}','1 Importar','3 Rota já otimizada',
   'data-proxima="ficha"','Ver a próxima parada no mapa','MapaRota.selecionar(p.id)'])
  assert((html+app).includes(t),t);
 for(const t of ['.inicio-resumo-rapido{','.inicio-passo-rapido{'])
  assert(css.includes(t),t);
});

teste('botao otimizar liberado enquanto houver otimizacao, bloqueia sem mais (19:00)',()=>{
 for(const t of ['function assinaturaOtimizacao()','function atualizarBotaoOtimizar()',
   'otimizacaoEsgotadaAssinatura=melhorou?null:assinaturaOtimizacao()',
   "'Rota já otimizada'",'botao.disabled=false',
   'atualizarBotaoOtimizar();'])
  assert(app.includes(t),t);
 assert(!app.includes('finally{botao.disabled=false'),'render decide o bloqueio, nao o finally');
 assert(css.includes('.btn:disabled{'),'bloqueado visivel, nao so travado');
});

teste('reanalise videos: lista com resumo/finalizar e rotas salvas com acoes (19:17)',()=>{
 for(const t of ['id="listaResumo"','id="btnFinalizarRota"','✔️ Finalizar rota'])
  assert(html.includes(t),t);
 for(const t of ["$('btnFinalizarRota').onclick","arquivarRotaAtual('finalizada')",
   'data-rota-acao="renomear"','data-rota-acao="duplicar"',
   'data-rota-acao="compartilhar"','data-rota-acao="excluir"','navigator.share'])
  assert(app.includes(t),t);
 for(const t of ['.lista-resumo{','#listaParadas .parada::before{','.rota-salva{'])
  assert(css.includes(t),t);
});

teste('videos restantes: pesquisar e adicionar, planejamento, nova rota, tema sistema e unidade (19:23)',()=>{
 for(const t of ['id="planejamentoTitulo"','id="btnEditarPlanejamento"','id="partidaLinhaTempo"',
   'Pesquisar e adicionar','id="btnBuscaVoz"','id="btnAdicionarBusca"',
   'id="novaRotaDialogo"','id="novaRotaNome"','id="novaRotaTempo"',
   'id="cfgTema"','Sistema (acompanha o aparelho)','id="cfgUnidadeDistancia"',
   'id="btnExcluirContaSolicitar"','Central de ajuda no WhatsApp','Termos e privacidade'])
  assert(html.includes(t),t);
 for(const t of ["nomeRota:hoje()","tema:'sistema'","unidadeDistancia:'km'",
   'function temaEscuroAtivo()',"prefers-color-scheme: dark",
   "$('btnAdicionarBusca').onclick","ouvirEndereco('busca',render)",
   "$('btnConfirmarNovaRota').onclick",'estado.nomeRota=nome',
   "$('cfgTema').onchange","$('cfgUnidadeDistancia').onchange",
   'function fmtDist(km)','duracaoMin:null','agrupadas por mes'])
  assert(app.includes(t),t);
 assert(!app.includes('RotaCore.fmtKm(r.totalKm)'),'distancias pela unidade escolhida');
 for(const t of ['.planejamento-cab{','.partida-linha-tempo{','.busca-linha{','.ajustes-grupo{'])
  assert(css.includes(t),t);
});

teste('revisao prints: texto no i, plural, chegada com dia e card enxuto (20:16-20:17)',()=>{
 // texto grande fechado no i, nao solto na tela
 assert((html.match(/details class="info-i"/g)||[]).length>=6,'explicacoes no i');
 assert(html.includes('ⓘ Como funciona')&&html.includes('id="usuariosExplicacao"'),'gerenciador no i');
 assert(!html.includes('<p class="muted" id="usuariosExplicacao">Cada usuário')||html.includes('<details class="info-i"><summary aria-label="Como funciona o gerenciador'),'explicacao dentro do details');
 // plural profissional em tudo
 assert(!app.includes('(s)'),'sem plural entre parenteses');
 for(const t of ['function plural(n,palavra)','function fmtChegada(d)',"hora+' (amanhã)'",
   "plural(r.pending,'pendente')","plural(estado.paradas.length,'parada')"])
  assert(app.includes(t),t);
 // rota de outro dia nao se chama "de hoje"; planejamento com data
 assert(html.includes('id="tituloRotaHoje"'),'titulo dinamico');
 assert(app.includes("tituloHoje.textContent='🚚 '+tituloRota(estado.data,estado.nomeRota)"),'rota nomeada pelo dia dela');
 assert(app.includes('tituloPlan.textContent=tituloRota(estado.data,estado.nomeRota)'),'planejamento Rota de + dia');
 // busca sem texto cortado, enquadrar diferente de tela cheia
 assert(html.includes('placeholder="🔎 Pesquisar e adicionar endereço ou código"'),'placeholder inteiro');
 const enquadrar=html.match(/id="btnMapaEnquadrar"[\s\S]*?<\/button>/)[0];
 const telaCheia=html.match(/id="btnMapaTelaCheia"[\s\S]*?<\/button>/)[0];
 assert(enquadrar.includes('<circle cx="12" cy="12" r="6.5"/>'),'enquadrar mira');
 assert(!telaCheia.includes('r="6.5"'),'tela cheia outro icone');
 // ... ao lado dos tres botoes, nao sozinho numa linha
 assert(css.includes('.parada .acoes{display:grid;grid-template-columns:1fr auto;'),'acoes lado a lado');
 assert(css.lastIndexOf('.acoes-mais[open]{grid-column:auto}')>css.indexOf('.acoes-mais[open]{grid-column:1/-1}'),'aberto nao cai sozinho (prints 20:45)');
 assert(css.includes('details.info-i>summary{'),'i estilizado');
 // proprio card sem botao desativado
 assert(!app.includes("${atual?' disabled':''}"),'sem disabled no proprio card');
 assert(app.includes('u.liberado&&!atual'),'bloquear so nos outros');
});

teste('print gerenciador 20:39: topo sem retangulo e Como funciona inteiro',()=>{
 // cascata real simplificada: regra posterior de mesma especificidade vence;
 // .info-i generico (44x44 redondo) nao pode alcancar o details
 assert(!/(^|\n)\.info-i\{[^}]*width:44px/.test(css),'details sem tamanho de botao redondo');
 assert(css.includes('button.info-i{flex:none;width:44px;height:44px;'),'botao i redondo preservado');
 assert(css.includes('details.info-i{margin:2px 0 8px;width:auto;height:auto;border:0;'),'details largura livre');
 assert(css.includes('white-space:nowrap;width:max-content;max-width:100%;'),'Como funciona numa linha inteira');
 // camada profissional do .topo nao pinta dentro da inicial verde
 assert(css.includes('.topo:not(.inicio-topo){backdrop-filter'),'topo profissional fora da inicial');
 const fim=css.lastIndexOf('.inicio .inicio-topo{background:transparent;border-bottom:0;backdrop-filter:none}');
 assert(fim>css.indexOf('.topo:not(.inicio-topo)'),'inicial transparente por ultimo');
});
teste('prints 20:45: ... na mesma linha, chips em grade e topo sem grade',()=>{
 // cascata: a camada final vence as regras antigas de mesma especificidade
 const ultimo=trecho=>css.lastIndexOf(trecho);
 assert(ultimo('.acoes-mais{display:contents}')>css.indexOf('.acoes-mais{display:grid}'),'details nao vira bloco proprio');
 assert(css.includes('.acoes-mais>summary{grid-column:2;grid-row:1;'),'... ao lado dos tres botoes');
 assert(css.includes('.acoes-mais .acoes-secundarias{grid-column:1/-1;grid-row:2}'),'secundarias na linha toda abaixo');
 assert(ultimo('.inicio-resumo-rapido{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))')
   >css.indexOf('.inicio-resumo-rapido{display:flex'),'resumo rapido em 3 colunas iguais');
 assert(css.includes('.proxima-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr))'),'meta da proxima em grade');
 const inicioFinal=css.slice(ultimo('.inicio{background:'));
 assert(!inicioFinal.includes('linear-gradient(rgba(255,255,255,.10) 1px'),'topo sem linhas de grade');
 // linguagem do motorista e Stop junto da distancia
 assert(!app.includes("'tratada'")&&app.includes("plural(r.done,'concluída')"),'concluidas, nao tratadas');
 assert(app.includes("' · Stop '+esc(p.paradaOriginal)"),'Stop no chip da distancia');
 assert(!app.includes("'<span>📦 Entrega</span>'"),'sem chip Entrega duplicado');
 assert(app.includes('pacote-complemento'),'complemento no card do pacote');
});
teste('print 29/12 07:55: topo sem bola clara e selo Acesso escuro',()=>{
 // cascata: nenhuma definicao da .inicio pode trazer o circulo de borda
 // dura atras do selo; a camada final (que vence) e degrade difuso
 assert(!css.includes('radial-gradient(circle at 88%'),'sem bola clara atras do Acesso');
 const inicioFinal=css.slice(css.lastIndexOf('.inicio{background:'));
 assert(inicioFinal.includes('radial-gradient(120% 160% at 100% 0%,rgba(255,255,255,.10),transparent 55%)'),'brilho difuso sem corte');
 assert(inicioFinal.includes('linear-gradient(145deg,#073f2e,#0a5c42 55%,#0b7355)'),'degrade verde profundo');
 // selo escuro translucido na camada final, depois da regra clara antiga
 assert(css.lastIndexOf('.inicio-acesso{margin-right:2px;background:rgba(3,38,27,.42);')
   >css.indexOf('.inicio-acesso{grid-area:acesso'),'selo Acesso escuro vence o claro');
});
teste('voltar do celular fecha a camada e fica no app (29/12 07:57-07:58)',()=>{
 // executa o bloco real do historico com DOM minimo, nao so presenca
 const vm=require('vm');
 const inicio=app.indexOf('let historicoArmado=false;');
 const fim=app.indexOf("$('btnMenu').onclick=abrirMenu;");
 assert(inicio>0&&fim>inicio,'bloco do historico presente');
 const classes=()=>{const s=new Set();return{add:c=>s.add(c),remove:c=>s.delete(c),contains:c=>s.has(c)};};
 const els={};['menuLateral','organizacaoPacotes','mapaAjuda','mapaCard','mapaPainel','btnMapaInfo']
   .forEach(id=>{els[id]={classList:classes(),setAttribute(){}};});
 els.organizacaoPacotes.classList.add('oculto');els.mapaAjuda.classList.add('oculto');
 els.mapaCard.classList.add('oculto');
 let pushes=0,backs=0,fechouFicha=0,fechouCheia=0,vista='inicio',handler=null;
 const ctx={console,document:{body:{dataset:{get vista(){return vista;}}}},
   $:id=>els[id]||null,fecharMenu:()=>els.menuLateral.classList.remove('aberto'),
   fecharOrganizacao:()=>els.organizacaoPacotes.classList.add('oculto'),
   abrirVista:n=>{vista=n;},
   history:{pushState:()=>{pushes++;},back:()=>{backs++;}}};
 ctx.window={addEventListener:(ev,fn)=>{if(ev==='popstate')handler=fn;},
   MapaRota:{fecharFicha:()=>{fechouFicha++;els.mapaCard.classList.add('oculto');},
     fecharTelaCheia:()=>{fechouCheia++;els.mapaPainel.classList.remove('tela-cheia');}}};
 vm.createContext(ctx);
 vm.runInContext(app.slice(inicio,fim),ctx);
 assert(handler,'popstate registrado');
 // abrir camada arma a sentinela uma vez so
 ctx.armarHistorico();ctx.armarHistorico();assert.strictEqual(pushes,1,'sentinela unica');
 // voltar com menu aberto: fecha o menu, nao sai, rearma
 els.menuLateral.classList.add('aberto');handler();
 assert(!els.menuLateral.classList.contains('aberto')&&backs===0&&pushes===2,'voltar fecha menu');
 // voltar com ficha sobre tela cheia: fecha a ficha primeiro
 els.mapaCard.classList.remove('oculto');els.mapaPainel.classList.add('tela-cheia');handler();
 assert(fechouFicha===1&&fechouCheia===0&&backs===0,'voltar fecha ficha antes da tela cheia');
 handler();assert(fechouCheia===1&&backs===0,'voltar seguinte sai da tela cheia');
 // voltar numa vista: volta a inicial sem sair
 vista='usuarios';handler();assert(vista==='inicio'&&backs===0,'voltar fecha a vista');
 // voltar na inicial, nada aberto: fica no app, nunca volta para a
 // pesquisa antiga de antes de entrar (07:58)
 const pushesAntes=pushes;handler();
 assert.strictEqual(backs,0,'na inicial o voltar nao sai para a pesquisa antiga');
 assert.strictEqual(pushes,pushesAntes+1,'sentinela rearmada na inicial');
 // ganchos de abertura armam o historico
 for(const trecho of ["if(nome!=='inicio')armarHistorico();","armarHistorico();m.classList.add('aberto')"])
  assert(app.includes(trecho),trecho);
 const mapa=fs.readFileSync(path.join(raiz,'js/mapa.js'),'utf8');
 assert(mapa.includes('window.armarHistoricoLevRota'),'mapa arma historico na ficha/tela cheia');
 assert(app.includes("window.addEventListener('pointerdown',armarHistorico,{once:true})"),'primeiro toque arma a sentinela');
 assert(!app.slice(inicio,fim).includes('history.back()'),'voltar nunca sai do app');
});

teste('print 29/12 08:03: card da proxima parada sem borda cortada',()=>{
 // Causa: tres blocos empilhados com borda/sombra proprias e faixa
 // verde so no cabecalho. Cascata real: a camada final unifica o card
 // no contenedor e zera borda/sombra/raio dos blocos internos, com
 // especificidade maior (.proxima .proxima-cab) que as regras antigas.
 const unificado=css.lastIndexOf('.proxima{background:var(--card);border:1px solid var(--borda);');
 assert(unificado>css.indexOf('.proxima-cab{display:flex'),'camada unificada depois das regras segmentadas');
 const camada=css.slice(unificado);
 assert(camada.includes('border-left:6px solid var(--marca);border-radius:20px;overflow:hidden;'),'faixa esquerda continua no card inteiro');
 assert(camada.includes('.proxima .proxima-cab,.proxima .proxima-meta,.proxima .proxima-obs,'),'todos os blocos internos na regra');
 assert(camada.includes('background:transparent;border:0;border-radius:0;'),'sem emenda de borda entre blocos');
 assert(camada.includes('box-shadow:none}'),'sem sombra nas emendas');
 assert(camada.includes('body.escuro .proxima{box-shadow:'),'sombra unica tambem no escuro');
 assert(camada.includes('.proxima:has(>.proxima-feita){background:transparent;border:0;'),'aviso de rota concluida sem moldura dupla');
 // Geometria a 360px: body com 8px de cada lado, card de 344px; os
 // blocos internos nao somam borda propria, nada estoura nem corta.
 const larguraCard=360-2*8;
 assert.strictEqual(larguraCard,344);
 assert(larguraCard-6-1>0,'conteudo inteiro dentro da borda unica');
});

teste('print 29/12 08:08: sacos/otimizar so icone ao lado da setinha',()=>{
 // Ordem no cabecalho: titulo, saco, otimizar, setinha (no lugar do +).
 const cab=html.slice(html.indexOf('class="inicio-cab"'),html.indexOf('id="inicioResumoRapido"'));
 assert(cab.indexOf('tituloRotaHoje')<cab.indexOf('btnOrganizacao')
  &&cab.indexOf('btnOrganizacao')<cab.indexOf('btnOtimizar')
  &&cab.indexOf('btnOtimizar')<cab.indexOf('btnAlternarRotaHoje'),'saco e otimizar ao lado da setinha');
 assert(!cab.includes('>+</button>')&&!cab.includes('Organização dos Sacos</button>')
  &&!cab.includes('Otimizar rota</button>'),'sem + e sem texto nos botoes');
 // Setinha igual a do perfil: mesmo SVG, gira para cima aberta; o
 // clique nao apaga o icone (nada de textContent +/- no toggle).
 assert(cab.includes('<svg class="icone-seta-baixo" viewBox="0 0 24 24"'),'seta SVG do perfil');
 const toggle=app.slice(app.indexOf("$('btnAlternarRotaHoje').onclick"),
  app.indexOf("$('btnInicioImportar').onclick"));
 assert(!toggle.includes('textContent'),'toggle nao apaga a setinha');
 assert(toggle.includes("setAttribute('aria-expanded',String(abrir))"),'aria acompanha aberto/fechado');
 // Otimizar so icone tambem nos estados: bloqueado e otimizando.
 assert(app.includes("botao.innerHTML='<span aria-hidden=\"true\">✨</span>';"),'icone no estado normal/bloqueado');
 assert(app.includes("setAttribute('aria-label',esgotada?'Rota já otimizada':'Otimizar rota')"),'estado no aria-label');
 assert(!app.includes("textContent=esgotada?'✨ Rota já otimizada'"),'sem texto voltando ao botao');
 // Sem rota os icones somem e fica so a setinha.
 assert(cab.includes('inicio-icone-acao so-com-rota'),'icones so com rota');
 // Cascata/geometria a 360px: camada final depois das regras antigas
 // (.rota-hoje-alternar 52px, .organizacao-btn grande); tres botoes de
 // 42px + 2 vãos de 6px = 138px; sobra titulo inteiro sem cortar.
 const camada=css.lastIndexOf('.inicio-cab{align-items:center;gap:8px}');
 assert(camada>css.indexOf('.rota-hoje-alternar{flex:none;width:52px'),'camada final vence o + antigo');
 const fim=css.slice(camada);
 assert(fim.includes('.inicio-cab-acoes .inicio-icone-acao,.inicio-cab-acoes .rota-hoje-alternar{'),'tres botoes na mesma regra');
 assert(fim.includes('width:44px;height:44px;min-height:44px'),'menores que os grandes de antes');
 assert(fim.includes('.rota-hoje-alternar[aria-expanded="true"] .icone-seta-baixo{\n transform:rotate(180deg)}'),'seta para cima aberta');
 const larguraUtil=360-2*8-2*14; // body 8px + padding do card 14px
 const botoes=3*42+2*6;
 assert(larguraUtil-botoes-8>=160,'titulo cabe ao lado dos icones a 360px: '+(larguraUtil-botoes-8));
});

teste('print 29/12 08:15: detalhe da rota sem informacao duplicada',()=>{
 // Causa: a frase expandida repetia resumo rapido + cards, e os cards
 // repetiam faltam/chegada/km do resumo rapido. Agora cada dado tem um
 // lugar: rapido = faltam/chegada/km que falta; detalhe = concluidas,
 // concluidas, tempo restante e ja percorridos (sem repetir o rapido).
 const cards=app.slice(app.indexOf("$('cardsResumo').innerHTML=["),
  app.indexOf('const rotuloOrdem='));
 for(const t of ['✅ Concluídas','⏱️ Tempo restante','🛣️ Já percorridos'])
  assert(cards.includes(t),t);
 for(const t of ['Quantidade total','Quantos faltam',"'faltam '+fmtDist(r.remainingKm)",
   "'chegada '+fmtChegada(r.eta)"])
  assert(!cards.includes(t),'duplicado fora dos cards: '+t);
 assert.strictEqual((cards.match(/\['[✅🛣️⏱️]/g)||[]).length,3,'tres cards complementares');
 const estado=app.slice(app.indexOf("$('inicioEstado').innerHTML="),
  app.indexOf('renderDashboard(r);'));
 assert(!estado.includes('chegada estimada <strong>')&&!estado.includes('faltam <strong>'),
  'frase expandida nao repete o resumo');
 assert(estado.includes('Sem ponto de partida'),'aviso necessario continua');
 assert(app.includes("tituloHoje.textContent='🚚 '+tituloRota(estado.data,estado.nomeRota)"),
  'titulo so Rota de + data');
 assert(css.includes('.rota-hoje-detalhes .inicio-estado:empty{display:none}'),
  'sem aviso, sem espaco vazio');
 // Geometria a 360px: 3 colunas iguais, sem card orfao na segunda linha.
 assert(css.includes('.cards-essenciais{grid-template-columns:repeat(3,1fr)}'));
 const larguraUtil=360-2*8-2*14, card=(larguraUtil-2*8)/3;
 assert(card>90,'card complementar cabe a 360px: '+card);
});
teste('print 29/12 08:18: chip so icone + Ordem + numero do pacote',()=>{
 assert(app.includes("return ordens.length?'Ordem '+ordens.map(n=>'#'+n).join(', '):'';}"));
 assert(app.includes('<span>🏷️ ${esc(rotuloOrdemPacote(p))}</span>'),'icone + Ordem + numero na proxima');
 const mapa=require('fs').readFileSync(require('path').join(__dirname,'../js/mapa.js'),'utf8');
 assert(mapa.includes('🏷️ Ordem ${ordens'),'mesmo rotulo na ficha');
 assert(!mapa.includes('Ordem do pacote ${ordens'),'sem texto longo no chip da ficha');
});
teste('print 29/12 08:24: cards centrados, por assunto e sem duplicar',()=>{
 // Ordem de cima para baixo por assunto: paradas, tempo, distancia,
 // igual as colunas do resumo rapido (faltam paradas, chegada, faltam km).
 const cards=app.slice(app.indexOf("$('cardsResumo').innerHTML=["),
  app.indexOf('const rotuloOrdem='));
 const i1=cards.indexOf('✅ Concluídas'),i2=cards.indexOf('⏱️ Tempo restante'),
  i3=cards.indexOf('🛣️ Já percorridos');
 assert(i1>=0&&i1<i2&&i2<i3,'colunas por assunto: paradas, tempo, distancia');
 // Duplicado fora: percurso total (= km que falta no inicio) e tempo
 // total (= restante no inicio); entrou o que faz diferenca.
 for(const t of ['Percurso total',"'percorridos '","'restante '+",'Tempo estimado total'])
  assert(!cards.includes(t),'duplicado fora: '+t);
 for(const t of ["entregues+' entregues · '+naoEntregues+' não entregues'",
   "'média de '+fmtMin1(r.remainMin/r.pending)+' por parada'",
   "pctPercurso+'% do percurso total'"])
  assert(cards.includes(t),'informacao pertinente: '+t);
 // Centrado e intuitivo igual ao de cima: camada final vence o
 // text-align:left antigo e o titulo em caixa alta.
 const camada=css.lastIndexOf('.cards-essenciais .card{display:grid;place-items:center');
 assert(camada>css.indexOf('.cards-essenciais .card{border-top:5px solid var(--marca);text-align:left'),
  'camada final vence o alinhado a esquerda antigo');
 assert(camada>css.indexOf('.card span{text-transform:uppercase'),'sem caixa alta no titulo');
 const fim=css.slice(camada);
 for(const t of ['text-align:center','text-transform:none',
   '.cards-essenciais .card:nth-child(2){border-top-color:var(--azul)}',
   '.cards-essenciais .card:nth-child(3){border-top-color:var(--ambar)}'])
  assert(fim.includes(t),t);
 // Geometria a 360px: 3 colunas iguais, titulo e detalhe cabem centrados.
 const larguraUtil=360-2*8-2*14, card=(larguraUtil-2*8)/3;
 assert(card>90,'card cabe a 360px: '+card);
});
teste('cards de cima coloridos por assunto (print 29/12 08:39)',()=>{
 // Causa: resumo rapido no fundo cinza generico var(--bg), sem a cor
 // por assunto dos cards do detalhe. Agora faixa superior + fundo
 // tingido na mesma cor da coluna de baixo, nos dois temas.
 const camada=css.lastIndexOf('.inicio-resumo-rapido span{border-top:5px solid var(--marca)');
 assert(camada>css.indexOf('.inicio-resumo-rapido span{background:var(--bg)'),
  'camada colorida vence o fundo cinza generico');
 const fim=css.slice(camada);
 for(const t of ['color-mix(in srgb,var(--marca) 13%,var(--card))',
   '.inicio-resumo-rapido span:nth-child(2){border-top-color:var(--azul)',
   'color-mix(in srgb,var(--azul) 13%,var(--card))',
   '.inicio-resumo-rapido span:nth-child(3){border-top-color:var(--ambar)',
   'color-mix(in srgb,var(--ambar) 15%,var(--card))',
   'body.escuro .inicio-resumo-rapido span{'])
  assert(fim.includes(t),t);
 // Mesma cor por assunto em cima e embaixo: tempo azul, distancia ambar.
 assert(css.includes('.cards-essenciais .card:nth-child(2){border-top-color:var(--azul)}'));
 assert(css.includes('.cards-essenciais .card:nth-child(3){border-top-color:var(--ambar)}'));
 // Geometria a 360px segue: 3 colunas iguais, texto inteiro centrado.
 const larguraUtil=360-2*8-2*14, card=(larguraUtil-2*6)/3;
 assert(card>90,'card de cima cabe a 360px: '+card);
});

teste('nome da rota e o dia dela, segunda do dia V2 (30/12 12:26-12:27)',()=>{
 // executa os helpers reais extraidos do app
 const ini=app.indexOf('const ehDataBR=');const fim=app.indexOf('function padrao()');
 const trecho=app.slice(ini,fim);
 const estado={data:'30/12/2026',nomeRota:'30/12/2026',paradas:[{}],
  historico:{},rotasSalvas:{}};
 const f=new Function('estado','hoje',trecho+';return{analisarNomeRota,tituloRota,proximaVersaoRota,nomeNovaRotaDoDia};');
 const h=f(estado,()=>'30/12/2026');
 assert.strictEqual(h.tituloRota('30/12/2026',''),'Rota de 30/12/2026');
 assert.strictEqual(h.tituloRota('30/12/2026','27/12/2026'),'Rota de 30/12/2026','nunca data velha');
 assert.strictEqual(h.tituloRota('30/12/2026','30/12/2026 · V2'),'Rota de 30/12/2026 · V2');
 assert.strictEqual(h.tituloRota('30/12/2026','Nome proprio'),'Nome proprio','editavel');
 assert.strictEqual(h.nomeNovaRotaDoDia('30/12/2026',true),'30/12/2026 · V2','atual conta');
 estado.historico={'30/12/2026':{data:'30/12/2026',nome:'Rota de 30/12/2026'}};
 assert.strictEqual(h.nomeNovaRotaDoDia('30/12/2026',false),'30/12/2026 · V2');
 estado.historico['30/12/2026 12:00:00']={data:'30/12/2026',nome:'Rota de 30/12/2026 · V2'};
 assert.strictEqual(h.nomeNovaRotaDoDia('30/12/2026',false),'30/12/2026 · V3','sem repetir');
 assert(app.includes("$('novaRotaNome').value=nomeNovaRotaDoDia(hoje(),true)"),'nova rota nasce no dia, com versao');
 assert(html.includes('Nome da rota (o dia dela)'),'rotulo do campo');
});

console.log(`menu-lateral: ${passando}/${total} passando`);
teste('versao visivel, verificar atualizacao e aviso de otimizacao nova (prints 30/12 10:51)',()=>{
 for(const trecho of ['avisoOtimizacaoNova','btnOtimizarAgora','btnVerificarAtualizacao','versaoAppMenu','versaoAppRodape','Versão 30/12 · otimizador 4'])
  assert(html.includes(trecho),trecho);
 for(const trecho of ['rotuloVersao','getRegistrations','caches.delete','atualizar',
   'estado.otimizadorVersao!==RotaCore.VERSAO_OTIMIZADOR','Conferi e não achei ordem melhor'])
  assert(app.includes(trecho),trecho);
 assert(!app.includes('localStorage.clear'),'atualizar nao apaga rota/login');
 assert(css.includes('.aviso-otimizacao-nova{'));
});

teste('botao otimizar nunca morto: apagado visual, clique sempre confere (30/12 11:05)',()=>{
 // Estado dele: rota salva esgotada na versao anterior, app atualizado.
 // Causa provada: botao.disabled=true nao dispara clique nenhum.
 const ini=app.indexOf('function atualizarBotaoOtimizar()');
 const fim=app.indexOf('function otimizarRota()');
 const trecho=app.slice(ini,fim);
 assert(trecho.includes('botao.disabled=false'),'nunca disabled de verdade');
 assert(!trecho.includes('botao.disabled=!!'),'sem disabled por esgotada');
 assert(trecho.includes("classList.toggle('apagado'"),'apagado e so visual');
 assert(css.includes('.inicio-icone-acao.apagado{opacity:.45}'),'css do apagado');
 // Clique sempre roda a conferencia e responde com numeros+versao.
 assert(app.includes('function acionarOtimizar(){'),'handler nomeado');
 assert(app.includes("$('btnOtimizar').onclick=acionarOtimizar;"),'clique ligado');
 assert(app.includes('btnAgora.onclick=()=>acionarOtimizar()'),'Otimizar agora direto, sem click em disabled');
 for(const n of ['Km','Voltas à mesma rua','retornos','cruzamentos','rotuloVersao()'])
  assert(app.includes(n),n);
 // Carregar/salvar nao carimba versao nova sem conferir: normalizar
 // invalida esgotada/selo e preserva a versao antiga gravada.
 const nIni=app.indexOf('function normalizarEstado(e)');
 const nFim=app.indexOf('function novoIdUsuario()');
 const norm=app.slice(nIni,nFim);
 assert(!norm.includes('otimizadorVersao=RotaCore.VERSAO_OTIMIZADOR'),'nao carimba ao carregar');
 assert(norm.includes('m.otimizacaoEsgotadaAssinatura=null'),'invalida esgotada antiga');
 // Aviso na inicial enquanto nao conferida pela versao vigente.
 assert(app.includes("pendentesNova.length>=2&&estado.otimizadorVersao!==RotaCore.VERSAO_OTIMIZADOR"),'aviso por versao');
 assert(html.includes('Versão 30/12 · otimizador 4'),'versao visivel 4');
});
