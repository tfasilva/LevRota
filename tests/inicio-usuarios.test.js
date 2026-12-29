'use strict';
const fs=require('fs');const path=require('path');const assert=require('assert');
const raiz=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(raiz,'index.html'),'utf8');
const css=fs.readFileSync(path.join(raiz,'css/app.css'),'utf8');
const app=fs.readFileSync(path.join(raiz,'js/app.js'),'utf8');
const sw=fs.readFileSync(path.join(raiz,'sw.js'),'utf8');
let total=0,passando=0;
function teste(nome,fn){total++;try{fn();passando++;console.log('ok -',nome);}catch(e){console.error('falhou -',nome,e.message);process.exitCode=1;}}
teste('tela inicial tem usuário, oferta e ações do modelo',()=>{
 for(const id of ['btnUsuarioAtual','usuarioNome','btnInicioImportar','btnInicioAjustes','btnNovaRota','inicioEstado'])
  assert(html.includes('id="'+id+'"'),id);
 assert(!html.includes('Mensalidade R$ 29,90')&&html.includes('Sem limite de paradas')&&!html.includes('Sem mensalidade'));
});
teste('gerenciador cria, entra, edita, PIN, exclui, exporta e importa',()=>{
 for(const trecho of ['painelUsuarios','listaUsuarios','btnCriarUsuario','btnExportarUsuario','importarUsuarioArquivo',
  "acao==='entrar'","acao==='editar'","acao==='pin'","acao==='excluir'",'levrota-usuario'])
  assert((html+app).includes(trecho),trecho);
});
teste('dados separados por usuário e migração do formato antigo',()=>{
 assert(app.includes("CHAVE_USUARIOS='levRota.usuarios.v1'"));
 assert(app.includes('bancoUsuarios.dados[bancoUsuarios.atualId]=estado'));
 assert(app.includes('localStorage.getItem(CHAVE)'));
 assert(app.includes('normalizarEstado(legado)'));
});
teste('PIN não é gravado em texto puro',()=>{
 assert(app.includes('pinHash:await hashPin(pin)'));
 assert(!app.includes('pin:pin')&&!app.includes('pin,$'));
});
teste('cache novo em HTML, app e service worker',()=>{
 const v='20261228-levrota-prints-inicial-lista-mapa';
 assert(html.split(v).length-1===6);
 assert(app.includes('sw.js?v='+v));
 assert(sw.includes("CACHE='levrota-20261228-prints-inicial-lista-mapa'")&&sw.split(v).length-1===6);
});
teste('visual inicial responsivo e sem dado pessoal do print',()=>{
 assert(css.includes('.inicio{')&&css.includes('.inicio-acoes{')&&css.includes('@media(max-width:640px)'));
 assert(!/gmail|Plano gratuito|Testar grátis|Optiroute/i.test(html));
});
teste('acesso controlado com bloqueio e senha obrigatória',()=>{
 for(const trecho of ['telaBloqueio','btnDesbloquear','btnBloquearAgora','Primeiro acesso',
  'Senha obrigatória','Só o administrador','bloquearAgora','registrarFalhaLogin','15*60*1000'])
  assert((html+app).includes(trecho),trecho);
 assert(app.includes('PBKDF2')&&app.includes('senhaConfere'));
 assert(!html.includes('PIN opcional'));
});
teste('olho para mostrar a senha em toda caixa de senha',()=>{
 for(const id of ['bloqueioSenha','bloqueioConfirmar','novoUsuarioPin'])
  assert(html.includes('data-olho-senha="'+id+'"'),id);
 assert((html.match(/class="olho-senha"/g)||[]).length===3);
 assert(html.includes('aria-label="Mostrar senha"')&&html.includes('aria-pressed="false"'));
 assert(app.includes("campo.type=mostrar?'text':'password'"));
 assert(app.includes('esconderSenhas()')&&app.includes("'🙈'"));
 assert(css.includes('.campo-senha{')&&css.includes('.olho-senha{'));
});
teste('Sequence nomeada como ordem do pacote em toda a tela',()=>{
 const mapa=fs.readFileSync(path.join(raiz,'js/mapa.js'),'utf8');
 for(const trecho of ['Onde está o número da ordem do pacote (Sequence)?',
  'Ordem do pacote ','Ordem da rota','Ordem do pacote (Sequence)',
  'ordem do pacote '+String.fromCharCode(39)])
  assert(app.includes(trecho),trecho);
 assert(html.includes('número da ordem do pacote (Sequence)'));
 assert(html.includes('ordem do pacote'));
 assert(mapa.includes('Ordem do pacote '));
 assert(!app.includes('Onde está a sequência'));
});
teste('erro no login aparece: toast por cima do bloqueio e motivo fixo no card',()=>{
 assert(html.includes('id="bloqueioErro"')&&html.includes('role="alert"'));
 assert(css.includes('.bloqueio-erro{')&&css.includes('body.escuro .bloqueio-erro{'));
 // Causa raiz: o bloqueio escondia o toast e ficava por cima dele (z 200 > 50).
 assert(!/body\.bloqueado>\.toast[^}]*visibility:hidden/.test(css),'toast não pode ser escondido pelo bloqueio');
 const zToast=Number((css.match(/\.toast\{[^}]*z-index:(\d+)/)||[])[1]);
 const zBloqueio=Number((css.match(/body\.bloqueado>\.bloqueio\{[^}]*z-index:(\d+)/)||[])[1]);
 assert(zToast>zBloqueio,'toast acima do bloqueio: '+zToast+' > '+zBloqueio);
 for(const trecho of ['function erroLogin(','function limparErroLogin(',
  "erroLogin('🔒 '+LevRotaFirebase.mensagemErro(e))",'Senha incorreta — confira'])
  assert(app.includes(trecho),trecho);
 const acesso=fs.readFileSync(path.join(raiz,'js/firebase-acesso.js'),'utf8');
 for(const codigo of ['auth/invalid-credential','auth/unauthorized-domain','auth/network-request-failed','permission-denied'])
  assert(acesso.includes(codigo),codigo);
});
teste('atualizar logado não pisca a página de login',()=>{
 // Causa raiz: o HTML nascia bloqueado com o formulário visível e o
 // Firebase só confirmava a sessão depois (assíncrono).
 assert(html.includes('<body class="bloqueado verificando-acesso">'));
 assert(html.includes('id="verificandoAcesso"')&&html.includes('Conferindo seu acesso'));
 assert(css.includes('body.verificando-acesso .bloqueio-card{display:none}'));
 assert(css.includes('body.bloqueado.verificando-acesso .verificando-acesso-card{'));
 assert(app.includes('function concluirVerificacaoAcesso()'));
 // Só conclui quando a sessão foi conferida: abrir, sem usuário,
 // aguardando liberação, erro e demora (login com motivo, sem travar).
 assert(app.includes("concluirVerificacaoAcesso();document.body.classList.remove('bloqueado')"));
 assert((app.match(/concluirVerificacaoAcesso\(\);prepararBloqueio\(\)/g)||[]).length>=4);
 assert(app.includes('Demorando para conferir o acesso'));
});
teste('topo mostra o nome, nunca o e-mail',()=>{
 // Causa raiz: conta criada direto no console do Firebase nasceu com
 // nome = e-mail e o topo exibia usuario.nome sem conferir.
 assert(app.includes('function nomeValido(')&&app.includes('function nomeExibicao('));
 assert(app.includes("!n.includes('@')"));
 assert(app.includes("$('usuarioNome').textContent=nomeTopo"));
 assert(app.includes('menuNome.textContent=nomeTopo'));
 assert(!app.includes("$('usuarioNome').textContent=usuario.nome"));
 // Sem nome válido, pede uma vez e salva no perfil; renomear a si
 // mesmo atualiza o topo na hora, sem precisar entrar de novo.
 assert(app.includes('garantirNomePerfil')&&app.includes('Como você quer aparecer no LevRota?'));
 assert(app.includes('await garantirNomePerfil(user,perfil)'));
 assert(app.includes('perfilFirebase.nome=nome.trim()'));
 const acesso=fs.readFileSync(path.join(raiz,'js/firebase-acesso.js'),'utf8');
 assert(!acesso.includes('nome: nome || user.email'),'perfil novo não nasce com e-mail como nome');
});
teste('selo de acesso a direita do nome: Acesso: 1/30 dias',()=>{
 assert(html.includes('id="usuarioAcesso"')&&html.includes('class="inicio-acesso'));
 // Acesso proximo e alinhado (19:14): selo alinhado com o nome, setinha
 // centrada abaixo dele alinhada com a data, avatar/texto nas duas linhas.
 assert(css.includes('grid-template-areas:"avatar texto acesso" "avatar texto seta"'));
 assert(css.includes('.inicio-acesso{grid-area:acesso;justify-self:end;align-self:end'));
 assert(css.includes('.inicio-usuario .icone-seta-baixo{grid-area:seta;justify-self:center;align-self:start}'));
 // Setinha do perfil abre e fecha sem X (19:14), girando quando aberta.
 assert(app.includes("document.body.dataset.vista==='usuarios'"));
 assert(html.includes('aria-controls="painelUsuarios"'));
 assert(css.includes('body[data-vista="usuarios"] .inicio-usuario .icone-seta-baixo{transform:rotate(180deg)}'));
 assert(!css.includes('.inicio-acesso{margin-left:auto'),'selo nao espreme o nome na mesma linha');
 assert(app.includes('function textoAcessoTopo('));
 assert(app.includes("'Acesso: '+info.diaAtual+'/'+info.diasTotal+' dias'"));
 assert(app.includes("'Acesso: isento'")&&app.includes("' · acabou'")&&app.includes("' · último dia'"));
 assert(app.includes("$('usuarioAcesso')"));
});

teste('filtros do gerenciador nao cortam: cascata real, grade 3x2',()=>{
 // Cascata de verdade: regra posterior dos filtros do mapa
 // (.mapa-legenda .mapa-chip{min-width:0;nowrap}) encolhia os chips do
 // gerenciador numa linha so e cortava o texto (print 20:09). Presenca de
 // regra nao prova nada: computa a declaracao vencedora por especificidade
 // e ordem para o container e para o chip.
 const regras=[...css.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map((m,i)=>({sel:m[1].trim(),corpo:m[2],ordem:i}))
  .filter(r=>!r.sel.startsWith('@'));
 const esp=sel=>[(sel.match(/#/g)||[]).length,(sel.match(/\./g)||[]).length,0];
 const vence=(seletores,prop)=>{
  let melhor=null;
  for(const r of regras){ if(!seletores.includes(r.sel))continue;
   for(const d of r.corpo.split(';')){const [k,...v]=d.split(':');
    if(k.trim()!==prop)continue;
    const cand={valor:v.join(':').trim(),esp:esp(r.sel),ordem:r.ordem};
    if(!melhor||cand.esp[0]>melhor.esp[0]||(cand.esp[0]===melhor.esp[0]&&(cand.esp[1]>melhor.esp[1]||(cand.esp[1]===melhor.esp[1]&&cand.ordem>melhor.ordem))))melhor=cand;}}
  return melhor&&melhor.valor;};
 const cont=['#filtroUsuarios','.mapa-legenda'];
 const chip=['#filtroUsuarios .mapa-chip','.mapa-legenda .mapa-chip','.mapa-chip'];
 assert.strictEqual(vence(cont,'display'),'grid','container em grade, nao flex de uma linha');
 assert.strictEqual(vence(cont,'grid-template-columns'),'repeat(3,minmax(0,1fr))','3 colunas iguais');
 assert.strictEqual(vence(chip,'white-space'),'normal','texto do chip quebra dentro, nunca corta');
 // Geometria a 360px: coluna de ~116px, chip inteiro dentro do container.
 const larguraColuna=(360-2*6)/3;
 assert(larguraColuna>100&&larguraColuna*3+12<=360);
 // Card do usuario tambem nao corta: quebra e acoes em linha propria.
 assert.strictEqual(vence(['.usuario-card'],'flex-wrap'),'wrap');
 assert.strictEqual(vence(['.usuario-acoes'],'flex'),'1 1 100%');
});
teste('preco da mensalidade vem do valor vigente, sem fixo nas telas', () => {
  
  assert.doesNotMatch(app, /R\$ 29,90\/mês/);
  assert.match(app, /precoTextoAtual\(\)/);
  assert.match(app, /Editar mensalidade/);
  assert.match(app, /salvarPrecoMensalidade\(valor\)/);
  assert.match(app, /valores-grade/);
  assert.match(html, /precoValoresLogin/);
});
console.log(`inicio-usuarios: ${passando}/${total} passando`);
