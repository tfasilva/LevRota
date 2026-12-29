'use strict';
const fs = require('fs'); const path = require('path'); const assert = require('assert');
const raiz = path.join(__dirname, '..');
const ler = p => fs.readFileSync(path.join(raiz, p), 'utf8');
const config = ler('js/firebase-config.js');
const acesso = ler('js/firebase-acesso.js');
const regras = ler('firestore.rules');
const app = ler('js/app.js');
const html = ler('index.html');
let total = 0, passando = 0;
function teste(nome, fn) { total++; try { fn(); passando++; console.log('ok -', nome); } catch (e) { console.error('falhou -', nome, e.message); process.exitCode = 1; } }

teste('app web registrado: configuração pública completa e consistente', () => {
  assert(config.includes("projectId: 'levrota-bfb21'"));
  assert(config.includes("authDomain: 'levrota-bfb21.firebaseapp.com'"));
  assert(config.includes("storageBucket: 'levrota-bfb21.firebasestorage.app'"));
  const campo = nome => (config.match(new RegExp(nome + ": '([^']*)'")) || [])[1] || '';
  assert(/^AIza[0-9A-Za-z_-]{20,}$/.test(campo('apiKey')), 'apiKey pública preenchida');
  assert(/^\d+$/.test(campo('messagingSenderId')), 'messagingSenderId preenchido');
  assert(campo('appId').startsWith('1:' + campo('messagingSenderId') + ':web:'),
    'appId do mesmo projeto/remetente');
  assert(!/private_key|BEGIN PRIVATE/.test(config + acesso));
  assert(JSON.parse(ler('.firebaserc')).projects.default === 'levrota-bfb21');
  assert(JSON.parse(ler('firebase.json')).firestore.rules === 'firestore.rules');
  assert(config.includes("databaseId: 'levbase'"), 'banco nomeado levbase na configuração');
  assert(JSON.parse(ler('firebase.json')).firestore.database === 'levbase',
    'regras publicam no banco levbase');
});

teste('configurado liga o Firebase; guarda mantém o local se faltar campo', () => {
  assert(acesso.includes('cfg.apiKey && cfg.appId && cfg.projectId'));
  assert(app.includes('firebaseAtivo'));
  assert(app.includes('else if(sessaoValida())abrirSessao();else bloquearAgora();'));
});

teste('Authentication e-mail/senha e Firestore pelo SDK modular', () => {
  for (const trecho of ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js',
    'signInWithEmailAndPassword', 'createUserWithEmailAndPassword',
    'sendPasswordResetEmail', 'onAuthStateChanged', 'signOut',
    "doc(db, 'usuarios', uid)", "collection(db, 'usuarios')"])
    assert(acesso.includes(trecho), trecho);
  assert(acesso.includes("papel: 'motorista'") && acesso.includes('liberado: false'));
  // Banco nomeado: sem o nome o SDK abriria o (default), onde as regras
  // não foram publicadas — o nome tem que ir explícito.
  assert(acesso.includes('getFirestore(app, cfg.databaseId'), 'getFirestore com o banco nomeado');
  assert(!acesso.includes('getFirestore(app)'), 'nunca o banco (default) sem nome');
});

teste('regras: ninguém se libera nem vira administrador sozinho', () => {
  assert(regras.includes("request.resource.data.papel == 'motorista'"));
  assert(regras.includes('request.resource.data.liberado == false'));
  assert(regras.includes("meuPerfil().papel == 'administrador'"));
  assert(regras.includes('allow read, write: if false'));
  assert(!/allow read, write: if true/.test(regras));
});

teste('tela de login e gerenciador ligados ao Firebase', () => {
  for (const id of ['bloqueioEmail', 'btnAlternarCadastro', 'btnRecuperarSenha', 'btnSairFirebase'])
    assert(html.includes('id="' + id + '"'), id);
  for (const trecho of ['Em análise', 'data-firebase-acao="teste"', 'data-firebase-acao="pago"',
    'data-firebase-acao="bloquear"', 'aplicarUsuarioFirebase', 'garantirPerfil'])
    assert(app.includes(trecho), trecho);
  assert(html.indexOf('firebase-config.js') < html.indexOf('js/app.js'));
  assert(html.indexOf('firebase-acesso.js') < html.indexOf('js/app.js'));
});

teste('administrador com gestao completa de usuarios', () => {
  for (const id of ['usuariosAdmin','usuariosCards','buscaUsuario','filtroUsuarios','btnAtualizarUsuarios'])
    assert(html.includes('id="' + id + '"'), id);
  for (const trecho of ['data-filtro-usuario="analise"','⏳ Em análise','🧪 Teste','✅ Pagos','🛠️ Administradores',
    'data-firebase-acao="renomear"','data-firebase-acao="senha"','data-firebase-acao="excluir"',
    'filtroUsuariosFirebase','excluirUsuario'])
    assert((html+app+acesso).includes(trecho), trecho);
  assert(app.includes('Você não bloqueia, exclui nem muda o próprio papel'));
});

teste('limite de logins simultaneos: padrao 1, administrador muda', () => {
  for (const trecho of ['reivindicarSessao', 'observarSessao', 'encerrarMinhaSessao',
    'encerrarSessaoUsuario', 'encerrarExcessoSessoes', 'listarSessoes', 'limiteSessoes',
    "user.uid + '__' + sessaoId", "collection(db, 'sessoes')", 'onSnapshot', 'runTransaction'])
    assert(acesso.includes(trecho), trecho);
  assert(acesso.includes('Math.min(20, Math.max(1, n))'), 'padrao 1, teto 20');
  assert(regras.includes('match /sessoes/{sessaoDoc}'));
  assert(regras.includes("'limiteSessoes' in request.resource.data"));
  assert(regras.includes('request.resource.data.limiteSessoes >= 1'));
  assert(regras.includes("request.resource.data.keys().hasOnly(['uid', 'sessaoId', 'aparelho', 'iniciadoEm', 'vistoEm'])"));
  for (const trecho of ['ativarSessaoUnica', 'derrubarSessaoAnterior',
    'limite de logins simultâneos', 'data-firebase-acao="sessao"', 'Encerrar sessão',
    'data-firebase-acao="limite"', 'Limite de logins', 'comprou mais acessos',
    'encerrarExcessoSessoes(u.uid,limite)'])
    assert(app.includes(trecho), trecho);
  // Reivindica antes de abrir a sessao; sem regras novas, nao abre.
  assert(app.indexOf('await ativarSessaoUnica(user,perfil)') < app.lastIndexOf('aplicarUsuarioFirebase(user,perfil)'));
  // Sair/bloquear libera a sessao deste aparelho sem apagar a de outro.
  assert(app.includes('encerrarMinhaSessao(uid,minha)'));
  assert(acesso.includes('snap.data().sessaoId === sessaoId) tx.delete(ref)'));
});

teste('teste de 3 dias, virar pago 30 dias e historico de pagamentos', () => {
  for (const trecho of ['PRECO_MENSALIDADE = 29.90', "get precoTexto()",
    'DIAS_TESTE = 3', 'DIAS_PAGO = 30', 'assinaturaInfo', 'acessoLiberado',
    'habilitarTeste', 'marcarPago', 'historicoPagamentos', 'statusPagamento',
    'testeAte', 'testeUsado', 'pagoEm', 'assinaturaAte', 'assinaturaValor'])
    assert(acesso.includes(trecho), trecho);
  // Logica pura conferida executando as funcoes extraidas do fonte.
  const ini = acesso.indexOf('const PRECO_MENSALIDADE');
  const fim = acesso.indexOf('window.LevRotaFirebase');
  const fabrica = new Function(acesso.slice(ini, fim) +
    '; return {assinaturaInfo, historicoPagamentos, PRECO_MENSALIDADE};');
  const { assinaturaInfo, historicoPagamentos, PRECO_MENSALIDADE } = fabrica();
  assert.strictEqual(PRECO_MENSALIDADE, 29.90);
  const agora = Date.UTC(2026, 11, 28);
  // Cadastro novo: em analise, sem acesso ate o administrador agir.
  assert.strictEqual(assinaturaInfo({liberado:false}, agora).situacao, 'analise');
  assert.strictEqual(assinaturaInfo({liberado:true, papel:'administrador'}, agora).situacao, 'isento');
  // Teste dentro dos 3 dias entra; acabou, aguardando pagamento.
  assert.strictEqual(assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'teste',
    testeUsado:true, testeAte:new Date(agora+2*86400000)}, agora).situacao, 'teste');
  assert.strictEqual(assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'teste',
    testeUsado:true, testeAte:new Date(agora-86400000)}, agora).situacao, 'teste-vencido');
  // Pago dentro dos 30 dias entra; venceu, aguardando pagamento.
  assert.strictEqual(assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'pago',
    assinaturaAte:new Date(agora+10*86400000)}, agora).situacao, 'pago');
  const vencida = assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'pago',
    assinaturaAte:new Date(agora-86400000)}, agora);
  assert.strictEqual(vencida.situacao, 'vencida');
  assert.strictEqual(vencida.status, 'aguardando-pagamento');
  // Contador do topo (Acesso: 1/30 dias): dia atual dentro do prazo.
  // 1 mes = 30 dias, 3 meses = 90, 12 meses = 360; completou, acabou.
  const dia1 = assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'pago',
    pagoEm:new Date(agora), assinaturaAte:new Date(agora+30*86400000)}, agora);
  assert.strictEqual(dia1.diaAtual, 1); assert.strictEqual(dia1.diasTotal, 30);
  const dia30 = assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'pago',
    pagoEm:new Date(agora-29*86400000), assinaturaAte:new Date(agora+86400000)}, agora);
  assert.strictEqual(dia30.diaAtual, 30); assert.strictEqual(dia30.diasTotal, 30);
  assert.strictEqual(dia30.situacao, 'pago');
  const acabou = assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'pago',
    pagoEm:new Date(agora-30*86400000), assinaturaAte:new Date(agora)}, agora);
  assert.strictEqual(acabou.diaAtual, 30); assert.strictEqual(acabou.situacao, 'vencida');
  const tresMeses = assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'pago',
    pagoEm:new Date(agora), assinaturaAte:new Date(agora+90*86400000)}, agora);
  assert.strictEqual(tresMeses.diaAtual, 1); assert.strictEqual(tresMeses.diasTotal, 90);
  const umAno = assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'pago',
    pagoEm:new Date(agora-359*86400000), assinaturaAte:new Date(agora+86400000)}, agora);
  assert.strictEqual(umAno.diaAtual, 360); assert.strictEqual(umAno.diasTotal, 360);
  const testeDia2 = assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'teste',
    testeUsado:true, testeInicioEm:new Date(agora-86400000),
    testeAte:new Date(agora+2*86400000)}, agora);
  assert.strictEqual(testeDia2.diaAtual, 2); assert.strictEqual(testeDia2.diasTotal, 3);
  // Perfil antigo sem vencimento continua entrando ate virar pago.
  assert.strictEqual(assinaturaInfo({liberado:true, papel:'motorista'}, agora).situacao, 'sem-vencimento');
  // Timestamp do Firestore (toDate) tambem vale.
  assert.strictEqual(assinaturaInfo({liberado:true, papel:'motorista', statusPagamento:'pago',
    assinaturaAte:{toDate:()=>new Date(agora+86400000)}}, agora).situacao, 'pago');
  // Historico: mais recente primeiro, com dia em que virou pago.
  const hist = historicoPagamentos({historicoPagamentos:[
    {pagoEm:new Date(agora-60*86400000), ate:new Date(agora-30*86400000), valor:29.9, dias:30},
    {pagoEm:new Date(agora-30*86400000), ate:new Date(agora), valor:29.9, dias:30}]});
  assert.strictEqual(hist.length, 2);
  assert(hist[0].pagoEm.getTime() > hist[1].pagoEm.getTime());
  // Virar pago conta 30 dias do dia da alteracao e guarda no historico.
  assert(acesso.includes('agora.getTime() + dias * 86400000'));
  assert(acesso.includes('MESES_PAGO_MAX = 12'),'prazo pago de 1 mes ate 1 ano');
  assert(app.includes('Quantos meses'),'administrador escolhe o prazo ao virar pago');
  assert(app.includes('marcarPago(u.uid,u,meses)'));
  assert(acesso.includes('historico.push({ pagoEm: agora, ate'));
  assert(acesso.includes('Date.now() + DIAS_TESTE * 86400000'));
  for (const trecho of ['🧪 Habilitar teste de 3 dias', '✅ Virar pago',
    '📅 Vencimento', '💳 Aguardando pagamento', '🧾 Histórico de pagamentos',
    'Receita mensal', 'data-filtro-usuario="vencidas"', 'textoAssinatura',
    'LevRotaFirebase.acessoLiberado(perfil)', 
    'habilitarTeste(u.uid)', '⏳ Em análise', '💳 Acesso acabou · aguardando pagamento'])
    assert((html+app).includes(trecho), trecho);
  assert(!/sem mensalidade/i.test(html+app), 'nenhum "sem mensalidade" na tela');
  for (const trecho of ["'statusPagamento' in request.resource.data",
    "'testeAte' in request.resource.data", "'pagoEm' in request.resource.data",
    "'historicoPagamentos' in request.resource.data",
    'historicoPagamentos.size() <= 240'])
    assert(regras.includes(trecho), trecho);
  // O proprio usuario so muda nome/partida padrao: nao se da teste nem vira pago.
  assert(regras.includes("affectedKeys().hasOnly(['nome', 'partidaPadrao'])"));
});

teste('analise com WhatsApp do administrador clicavel e dados da pessoa', () => {
  assert(html.includes('id="linkWhatsAppAdministrador"'));
  assert(html.includes('(67) 99254-4080'), 'contato visivel na tela de analise');
  assert(app.includes("WHATSAPP_ADMINISTRADOR='5567992544080'"));
  assert(app.includes("'https://wa.me/'+WHATSAPP_ADMINISTRADOR+'?text='+encodeURIComponent(mensagem)"));
  for (const trecho of ['Quero adquirir o LevRota', 'Nome: ', 'E-mail: ', 'Status: ',
    'atualizarLinkWhatsAppAdministrador'])
    assert(app.includes(trecho), trecho);
});

teste('ponte segura: partida padrao do usuario no Firebase', () => {
  assert(acesso.includes('salvarPartidaPadrao'));
  assert(acesso.includes("partidaPadrao: { label:"));
  for (const trecho of ["'partidaPadrao' in request.resource.data",
    "partidaPadrao.keys().hasOnly(['label', 'lat', 'lng'])",
    'partidaPadrao.lat >= -90', 'partidaPadrao.lng <= 180',
    "affectedKeys().hasOnly(['nome', 'partidaPadrao'])"])
    assert(regras.includes(trecho), trecho);
  for (const trecho of ['salvarPartidaPadrao(perfilFirebase.uid',
    'perfil.partidaPadrao', 'Ponte segura'])
    assert(app.includes(trecho), trecho);
});

teste('Firestore indisponivel: retenta e nao desloga (print 18:36)',()=>{
 for(const trecho of ['function erroTransitorio(','async function comRetentativa(',
   "'unavailable'","comRetentativa(() => fsMod.getDoc","erroTransitorio,",
   'sua sessão continua salva'])
  assert(acesso.includes(trecho),trecho);
 // Erro transitorio nao chama sair() nem conta como falha de senha.
 assert(app.includes('if(!LevRotaFirebase.erroTransitorio(e))LevRotaFirebase.sair()'));
 assert(app.includes('if(!LevRotaFirebase.erroTransitorio(e))registrarFalhaLogin()'));
});

teste('valores discretos: botao Valores no cadastro, preco fora do menu',()=>{
 for(const trecho of ['id="btnValores"','id="painelValores"','aria-label="Valores"','Receita mensal'])
  assert((html+app).includes(trecho),trecho);
 assert(!html.includes('Mensalidade R$ 29,90'),'menu sem preco explicito');
 assert(html.includes('id="btnValoresLogin"')&&html.indexOf('btnRecuperarSenha')<html.indexOf('btnValoresLogin'),'Valores ao lado do esqueci a senha');
 assert(html.includes('painelValoresLogin')&&html.includes('R$ 29,90/mês por pessoa'),'valor atras do card Valores');
 assert(html.includes('Ao se cadastrar, a solicitação vai para análise.'),'texto Valores analise');
 assert(html.includes('Entrar em contato com o moderador para tratar sobre pagamentos e liberação de acesso.'),'texto Valores moderador');
 assert(!html.includes('R$ 29,90/mês por motorista'),'sem texto antigo Valores');
});

teste('redefinir senha: e-mail em pt-BR e sem envio duplicado que invalida o link (20:19-20:20)',()=>{
 assert(acesso.includes("auth.languageCode = 'pt-BR'"),'idioma do e-mail');
 assert(acesso.includes('ultimoReset')&&acesso.includes('jaEnviado'),'anti duplicado');
 assert(acesso.includes('handleCodeInApp: false'),'volta ao LevRota');
 assert(app.includes('use o e-mail mais recente; pedir outro invalida o anterior'),'aviso no app');
 assert(app.includes('btn.disabled=true'),'botao trava no envio');
 assert(!app.includes('Administrador · isento de mensalidade'),'sem Administrador duplicado no card');
});
teste('mensalidade editavel pelo administrador (config/geral)', () => {
  const src = acesso;
  const rules = regras;
  assert.match(src, /get precoMensalidade\(\)/);
  assert.match(src, /carregarPrecoMensalidade/);
  assert.match(src, /salvarPrecoMensalidade/);
  assert.match(src, /'config', 'geral'/);
  assert.match(rules, /match \/config\/geral/);
  assert.match(rules, /allow read: if true/);
  assert.match(rules, /precoMensalidade <= 1000/);
});
teste('usuario nao ve banco nem teste: so o administrador ve o teste', () => {
  // Rodape do login (print 29/12 07:44): nada de onde fica o banco nem de teste.
  assert(app.includes('Acesso exclusivo para usuários liberados'));
  assert(!app.includes('Acesso controlado pelo Firebase'));
  assert(!app.includes('Só entra quem estiver em teste'));
  // Telas do usuario comum sem revelar teste nem plataforma.
  for (const trecho of ['Seu teste de 3 dias acabou', 'habilitar um teste de 3 dias',
    'Acesso pelo Firebase', 'Carregando usuários do Firebase', 'no Firebase não gravou'])
    assert(!app.includes(trecho), trecho);
  assert(!html.includes('ficam no Firebase'), 'termos sem nomear a plataforma');
  assert(!html.includes('nunca fica no banco'), 'termos sem falar de banco');
  // Erros visiveis genericos, sem nomear plataforma/banco.
  for (const trecho of ['no Firebase', 'Firestore recusou', 'Firestore indisponível',
    'falar com o Firebase', 'configuração pública do app web'])
    assert(!acesso.includes(trecho), trecho);
  // O administrador continua vendo e habilitando o teste no gerenciador.
  assert(app.includes('🧪 Habilitar teste de 3 dias'));
  assert(app.includes('textoAssinatura(u,admin)'), 'lista do gerenciador com a versao do administrador');
  assert(app.includes('✅ Acesso liberado até'), 'usuario em periodo liberado sem falar em teste');
  // Sem limite de paradas fora do card e do site (29/12 07:45).
  assert(!/sem limite de paradas/i.test(html + app), 'sem limite de paradas fora da tela');
});
teste('lembrar usuario guarda so o e-mail, nunca a senha', () => {
  assert(html.includes('id="lembrarUsuario"') && html.includes('Lembrar usuário'));
  assert(app.includes("CHAVE_LEMBRAR_USUARIO='levRota.lembrarUsuario.v1'"));
  assert(app.includes('aplicarLembrarUsuario()'), 'preenche ao abrir o login');
  assert(app.includes('gravarLembrarUsuario(email)'), 'grava ao entrar');
  assert(app.includes('localStorage.removeItem(CHAVE_LEMBRAR_USUARIO)'), 'desmarcar apaga');
  assert(!/localStorage\.setItem\([^)]*senha/i.test(app), 'senha nunca guardada');
});
console.log(`firebase: ${passando}/${total} passando`);
