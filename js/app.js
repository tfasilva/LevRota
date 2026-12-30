'use strict';
const $=id=>document.getElementById(id);
const CHAVE='levRota.v1';
const VERSAO_APP='30/12';
const rotuloVersao=()=>'Versão '+VERSAO_APP+' · otimizador '+(typeof RotaCore!=='undefined'?RotaCore.VERSAO_OTIMIZADOR:'?');
const CHAVE_USUARIOS='levRota.usuarios.v1';
const hoje=()=>new Date().toLocaleDateString('pt-BR');
// Nome da rota = dia dela (30/12 12:26): nasce com a data da rota em
// DD/MM/AAAA e o titulo e "Rota de DD/MM/AAAA" em todo lugar. Campo
// continua editavel; nome que e uma data sempre acompanha o dia da
// rota, nunca herda a data da rota anterior.
const ehDataBR=v=>/^\d{2}\/\d{2}\/\d{4}$/.test(String(v||'').trim());
// Mais de uma rota/arquivo no mesmo dia ganha versao (30/12 12:27):
// primeira do dia e a data pura, seguintes V2, V3... sem renomear
// as anteriores nem repetir versao.
const analisarNomeRota=nome=>{
 const m=String(nome||'').trim()
  .match(/^(?:Rota de )?(\d{2}\/\d{2}\/\d{4})(?:\s*·\s*V(\d+))?$/i);
 return m?{dia:m[1],versao:m[2]?parseInt(m[2],10):1}:null;};
const nomeComVersao=(dia,versao)=>dia+(versao>1?' · V'+versao:'');
const nomePadraoRota=data=>ehDataBR(data)?String(data).trim():hoje();
const tituloRota=(data,nome)=>{
 const dia=nomePadraoRota(data),n=String(nome||'').trim(),a=analisarNomeRota(n);
 if(a)return 'Rota de '+nomeComVersao(dia,a.versao);
 return n||'Rota de '+dia;};
// Proxima versao livre daquele dia, contando relatorios e rotas
// salvas daquele dia (e a rota atual, quando ela vai ser arquivada).
function proximaVersaoRota(dia,incluirAtual){
 let maior=0;
 const contar=nome=>{const a=analisarNomeRota(nome);
  if(a&&a.dia===dia)maior=Math.max(maior,a.versao);};
 Object.values((typeof estado!=='undefined'&&estado.historico)||{})
  .forEach(h=>{if(h&&h.data===dia)contar(h.nome||h.data);});
 Object.keys((typeof estado!=='undefined'&&estado.rotasSalvas)||{}).forEach(contar);
 if(incluirAtual&&typeof estado!=='undefined'&&estado.data===dia&&estado.paradas.length)
  contar(estado.nomeRota||estado.data);
 return maior+1;}
const nomeNovaRotaDoDia=(dia,incluirAtual)=>
 nomeComVersao(dia,proximaVersaoRota(dia,incluirAtual));
function padrao(){return{data:hoje(),nomeRota:hoje(),partida:{label:'',lat:null,lng:null},partidaPadrao:null,paradas:[],percorridoGpsKm:0,paradasPorSaco:10,otimizadaEm:null,otimizadorVersao:null,otimizacaoEsgotadaAssinatura:null,viradaPerguntadaEm:null,
 cfg:{velocidade:28,paradaMin:2,fator:1.3,voltar:false,cidade:'',pausaMin:0,pausaApos:0,combustivel:0,consumo:10,gpsPadrao:'maps',gpsPadraoEscolhido:false,avancoParada:'automatico',unidadeDistancia:'km',mapaSatelite:false,evitarPedagio:false,evitarBalsa:false,vibrar:true,telaLigada:false},historico:{},rotasSalvas:{},tema:'sistema'};}
function normalizarEstado(e){const d=padrao();if(!e||!Array.isArray(e.paradas))return d;
 const m=Object.assign(d,e);m.cfg=Object.assign({},d.cfg,e.cfg||{});
 // Rota aberta (28/12): inicio e fim em pontos distintos, sem voltar
 // ao comeco — nem se um estado antigo tiver isso ligado.
 m.cfg.voltar=false;
 // GPS padrao (28/12): Maps de padrao, Waze como 2a opcao. Estado antigo
 // sem escolha feita no menu nasce em Maps; depois que ele escolher no
 // menu (gpsPadraoEscolhido), a escolha dele fica valendo.
 if(!(e.cfg&&e.cfg.gpsPadraoEscolhido))m.cfg.gpsPadrao='maps';
 else m.cfg.gpsPadrao=e.cfg.gpsPadrao==='waze'?'waze':'maps';
 m.cfg.avancoParada=(e.cfg&&e.cfg.avancoParada==='manual')?'manual':'automatico';
 m.cfg.unidadeDistancia=(e.cfg&&e.cfg.unidadeDistancia==='milhas')?'milhas':'km';
 m.cfg.mapaSatelite=!!(e.cfg&&e.cfg.mapaSatelite);
 m.data=ehDataBR(e.data)?e.data:hoje();
 const nomeAnalisado=analisarNomeRota(e.nomeRota);
 m.nomeRota=nomeAnalisado?nomeComVersao(m.data,nomeAnalisado.versao)
  :(typeof e.nomeRota==='string'&&e.nomeRota.trim()?e.nomeRota.trim():m.data);
 // Otimizador novo nao herda o "ja otimizada" do antigo: rota salva
 // por versao anterior (ou sem versao) volta a poder reotimizar sem
 // reimportar, sem apagar rota nem entregas. Selo sai ate reotimizar.
 if(typeof RotaCore!=='undefined'&&m.otimizadorVersao!==RotaCore.VERSAO_OTIMIZADOR){
  m.otimizacaoEsgotadaAssinatura=null;
  if(m.paradas.length)m.otimizadaEm=null;}
 // Tema (video, Ajustes): Sistema acompanha o aparelho; claro/escuro
 // escolhidos antes continuam valendo, sem virar sozinho.
 m.tema=['sistema','claro','escuro'].includes(e.tema)?e.tema:'sistema';
 delete m.cfg.navegador;
 if(typeof RotaCore!=='undefined'&&RotaCore.agruparParadas)m.paradas=RotaCore.agruparParadas(m.paradas);
 // Foto de comprovante saiu do app (28/12): nao exibe nem guarda de novo.
 m.paradas.forEach(x=>delete x.foto);
 Object.values(e.historico||{}).forEach(h=>(h.paradas||[]).forEach(x=>delete x.foto));
 Object.values(e.rotasSalvas||{}).forEach(r=>(r.paradas||[]).forEach(x=>delete x.foto));
 m.paradasPorSaco=e.paradasPorSaco||e.pacotesPorSaco||10;delete m.pacotesPorSaco;
 m.historico=e.historico||{};m.rotasSalvas=e.rotasSalvas||{};
 // Partida padrao DESTE usuario: fica valendo (inclusive em rota nova/
 // dia novo) ate ele trocar manualmente. Migra a partida ja salva.
 if(!m.partidaPadrao&&m.partida&&m.partida.label&&typeof m.partida.lat==='number')
  m.partidaPadrao={...m.partida};
 if(m.partidaPadrao&&(!m.partida||!m.partida.label))m.partida={...m.partidaPadrao};
 return m;}
function novoIdUsuario(){return 'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
function carregarUsuarios(){
 try{const u=JSON.parse(localStorage.getItem(CHAVE_USUARIOS));
  if(u&&Array.isArray(u.usuarios)&&u.usuarios.length&&u.dados){
   if(!u.usuarios.some(x=>x.id===u.atualId))u.atualId=u.usuarios[0].id;
   u.usuarios.forEach(x=>{u.dados[x.id]=normalizarEstado(u.dados[x.id]);});
   return u;}}catch(_){}
 let legado=null;try{legado=JSON.parse(localStorage.getItem(CHAVE));}catch(_){}
 const id=novoIdUsuario();
 return{atualId:id,usuarios:[{id,nome:'Usuário principal',papel:'admin',pinHash:'',criadoEm:new Date().toISOString()}],
  dados:{[id]:normalizarEstado(legado)}};
}
let bancoUsuarios=carregarUsuarios();
// Firebase (Authentication + Firestore) quando a configuração pública do
// app web estiver preenchida; sem ela, vale o controle local deste aparelho.
const firebaseAtivo=!!(window.LevRotaFirebase&&LevRotaFirebase.configurado());
let perfilFirebase=null,usuariosFirebase=[],sessoesFirebase={},carregandoUsuariosFirebase=false,modoCadastroFirebase=false,filtroUsuariosFirebase='todos';
let sessaoFirebaseId=null,pararObservarSessao=null,batimentoSessao=null,avisoSessaoEncerrada='';
let temporizadorVerificacaoAcesso=null;
// A página nasce em verificando-acesso (tela neutra): o formulário de
// login só aparece depois que a sessão é conferida e não há login
// válido — atualizar logado abre direto na página inicial, sem piscar.
function concluirVerificacaoAcesso(){clearTimeout(temporizadorVerificacaoAcesso);temporizadorVerificacaoAcesso=null;
 document.body.classList.remove('verificando-acesso');}
let estado=bancoUsuarios.dados[bancoUsuarios.atualId];
function usuarioAtual(){return bancoUsuarios.usuarios.find(u=>u.id===bancoUsuarios.atualId)||bancoUsuarios.usuarios[0];}
function salvar(){bancoUsuarios.dados[bancoUsuarios.atualId]=estado;
 localStorage.setItem(CHAVE_USUARIOS,JSON.stringify(bancoUsuarios));
 localStorage.setItem(CHAVE,JSON.stringify(estado));}
async function hashPin(pin,salt){
 const texto=String(pin||'');if(!texto)return'';
 const sal=salt||[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,'0')).join('');
 if(window.crypto&&crypto.subtle&&crypto.getRandomValues){
  const chave=await crypto.subtle.importKey('raw',new TextEncoder().encode(texto),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(sal),iterations:120000,hash:'SHA-256'},chave,256);
  return sal+':'+[...new Uint8Array(bits)].map(b=>b.toString(16).padStart(2,'0')).join('');}
 let h=0;for(const c of sal+texto)h=((h<<5)-h+c.charCodeAt(0))|0;return sal+':local'+h;}
async function senhaConfere(usuario,senha){
 if(!usuario||!usuario.pinHash)return false;
 if(usuario.pinHash.includes(':'))return await hashPin(senha,usuario.pinHash.split(':')[0])===usuario.pinHash;
 // compatibilidade com PIN antigo guardado sem sal
 if(window.crypto&&crypto.subtle){const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('levrota:'+senha));
  return[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('')===usuario.pinHash;}
 return false;}
function senhaValida(senha){return String(senha||'').length>=6&&String(senha||'').length<=32;}
function iniciais(nome){return String(nome||'U').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'U';}
// Nome de exibição nunca é o e-mail: conta criada direto no console do
// Firebase nasceu com nome = e-mail (garantirPerfil sem nome). Nome válido
// é texto sem @ e diferente do e-mail; sem nome válido, o topo mostra
// 'Motorista' (e o app pede o nome uma vez, salvando no perfil).
function nomeValido(nome,email){const n=String(nome||'').trim();
 return n&&!n.includes('@')&&n.toLowerCase()!==String(email||'').trim().toLowerCase()?n:'';}
function nomeExibicao(nome,email,reserva){return nomeValido(nome,email)||nomeValido(reserva,email)||'Motorista';}
// Notificacao interativa (video analisado em 28/12 18:57): pilula que
// sobe com a situacao colorida (verde entregue, vermelho nao entregue)
// e botao Desfazer de verdade; tocar no texto leva a parada. Sem opcoes,
// continua o aviso simples de sempre.
function toast(msg,opcoes){
 const t=$('toast');const o=opcoes||{};
 // Aceita texto simples ou {titulo,detalhes:[[rotulo,valor]],rodape}:
 // numeros comparados em grade, nao espremidos numa frase (30/12 11:11).
 const estruturado=msg&&typeof msg==='object';
 t.className='toast'+(o.tipo?' '+o.tipo:'')+(estruturado?' toast-grade':'');
 t.innerHTML='';
 const corpo=document.createElement('div');corpo.className='toast-corpo';
 const texto=document.createElement(o.aoTocar?'button':'span');
 texto.className='toast-texto';texto.textContent=estruturado?msg.titulo:msg;
 if(o.aoTocar){texto.type='button';texto.title='Ver a parada';
  texto.onclick=()=>{t.classList.add('oculto');o.aoTocar();};}
 corpo.appendChild(texto);
 if(estruturado&&msg.detalhes&&msg.detalhes.length){
  const grade=document.createElement('div');grade.className='toast-detalhes';
  for(const[rotulo,valor]of msg.detalhes){
   const linha=document.createElement('div');linha.className='toast-linha';
   const r=document.createElement('span');r.textContent=rotulo;
   const v=document.createElement('strong');v.textContent=valor;
   linha.append(r,v);grade.appendChild(linha);}
  corpo.appendChild(grade);}
 if(estruturado&&msg.rodape){
  const rodape=document.createElement('small');rodape.className='toast-rodape';
  rodape.textContent=msg.rodape;corpo.appendChild(rodape);}
 t.appendChild(corpo);
 t.onclick=e=>{if(e.target===t||e.target===corpo)t.classList.add('oculto');};
 if(o.acaoRotulo&&o.acao){
  const btn=document.createElement('button');
  btn.type='button';btn.className='toast-acao';btn.textContent=o.acaoRotulo;
  btn.onclick=()=>{clearTimeout(t._h);t.classList.add('oculto');o.acao();};
  t.appendChild(btn);}
 t.classList.remove('oculto');
 clearTimeout(t._h);
 t._h=setTimeout(()=>t.classList.add('oculto'),o.acao?6000:(estruturado?9000:3400));
}
function fotoParada(p){return{status:p.status,doneAt:p.doneAt,entregueEm:p.entregueEm,
 duracaoMinReal:p.duracaoMinReal,recebedor:p.recebedor,motivoFalha:p.motivoFalha};}
function restaurarParada(p,foto){Object.assign(p,foto);}
// "Parada N: entregue/nao entregue/reaberta" + Desfazer restaurando o
// estado anterior exato (situacao, horario, duracao, recebedor, motivo).
function notificarParada(p,anterior,voltarParaFicha){
 const n=estado.paradas.indexOf(p)+1;
 const rotulo=p.status==='entregue'?'✅ Parada '+n+': entregue'
  :p.status==='falhou'?'✕ Parada '+n+': não entregue'
  :'↩ Parada '+n+': reaberta';
 toast(rotulo,{tipo:p.status==='entregue'?'entregue':p.status==='falhou'?'falhou':'',
  acaoRotulo:'Desfazer',
  acao:()=>{restaurarParada(p,anterior);render();
   if(voltarParaFicha&&window.MapaRota)MapaRota.selecionar(p.id);
   toast('↩ Desfeito — parada '+n+' voltou como estava.');},
  aoTocar:()=>{if(window.MapaRota&&temPonto(p)){MapaRota.abrirTelaCheia();MapaRota.selecionar(p.id);}
   else{const el=document.querySelector('[data-parada-id="'+p.id+'"]');
    if(el)el.scrollIntoView({behavior:'smooth',block:'center'});}}});
}
// Erro no login: motivo fixo no card (não some sozinho) + toast por cima do bloqueio.
function erroLogin(msg){const e=$('bloqueioErro');if(e){e.textContent=msg;e.classList.remove('oculto');}toast(msg);}
function limparErroLogin(){const e=$('bloqueioErro');if(e){e.textContent='';e.classList.add('oculto');}}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const temPonto=p=>typeof RotaCore!=='undefined'&&RotaCore.pontoValido?RotaCore.pontoValido(p):!!(p&&typeof p.lat==='number'&&typeof p.lng==='number'&&isFinite(p.lat)&&isFinite(p.lng));
function codigosParada(p){const lista=[...(p.codes||[]),p.code,...(p.pedidos||[]).map(x=>x.code)].filter(Boolean);
 return [...new Set(lista)];}
function ordensPacoteParada(p){return RotaCore.ordensPacote?RotaCore.ordensPacote(p):(p.sequencias||[]);}
function rotuloOrdemPacote(p){const ordens=ordensPacoteParada(p);
 return ordens.length?'Ordem '+ordens.map(n=>'#'+n).join(', '):'';} // chip: icone + Ordem + numero (print 08:18)
// Um card separado para cada pacote da parada. Se a parada tem mais de
// um, os cards ficam agrupados nela, cada um com a ordem do pacote
// (Sequence) e o ID/código dele. Sem código na lista, diz sem código —
// ID não se inventa. Quantidade da parada manda no total de cards.
function pacotesDaParada(p){
 const pedidos=(p.pedidos&&p.pedidos.length)?p.pedidos
  :[{code:p.code||'',sequence:p.ordemPacote??null,packages:Math.max(1,+p.packages||1)}];
 const expandidos=[];
 pedidos.forEach(ped=>{
  const qtd=Math.max(1,+ped.packages||1);
  const complemento=RotaCore.complementoEndereco
   ?RotaCore.complementoEndereco(ped.address||'',ped.bairro||p.bairro,ped.city||p.cidade):'';
  for(let k=0;k<qtd;k++)expandidos.push({code:ped.code||'',sequence:ped.sequence??null,complemento});
 });
 const total=Math.max(expandidos.length,Math.max(1,+p.packages||1));
 while(expandidos.length<total)expandidos.push({code:'',sequence:null});
 return expandidos.map((pacote,j)=>({...pacote,indice:j+1,total:expandidos.length}));
}
function rotuloStatus(p){return p.status==='entregue'?'✅ Entregue':p.status==='falhou'?'✕ Não entregue':p.status==='devolvido'?'🏭 Devolvido Galpão':'⏳ Pendente';}
function classeStatus(p){return p.status==='entregue'?'ok':(p.status==='falhou'||p.status==='devolvido')?'erro':'pend';}
function cardsPacotes(p,posicaoRota){
 const pacotes=pacotesDaParada(p);
 const grupo=pacotes.length>1
  ?`<p class="pacote-grupo-cab">📦 ${pacotes.length} pacotes nesta parada — um card para cada pacote</p>`:'';
 // Card enxuto (28/12): ordem, ID e saco numa faixa so, sem repetir
 // no cabecalho da parada. Rotulos completos ficam no title/aria.
 return grupo+'<div class="pacote-cards">'+pacotes.map(pacote=>`
  <article class="pacote-card" aria-label="Pacote ${pacote.indice} de ${pacote.total}, Ordem do pacote ${pacote.sequence!=null?'#'+pacote.sequence:'sem ordem'}, ID / código ${pacote.code?esc(pacote.code):'Sem código na lista'}">
    <span class="pacote-card-icone" aria-hidden="true">📦</span>
    <span class="pacote-card-corpo">
      <strong>${pacote.sequence!=null?'Ordem #'+pacote.sequence:'Sem ordem'}${pacote.total>1?' · Pacote '+pacote.indice+' de '+pacote.total:''}</strong>
      <small title="ID / código">${pacote.code?esc(pacote.code):'Sem código na lista'}</small>
      ${pacote.complemento?'<small class="pacote-complemento">📍 '+esc(pacote.complemento)+'</small>':''}
    </span>
    ${p._sacoNumero?`<span class="selo saco">🧺 Saco ${p._sacoNumero}</span>`:''}
  </article>`).join('')+'</div>';
}
function textoBuscaParada(p){return [p.address,p.name,p.paradaOriginal,p.rotaId,...codigosParada(p),
 ...ordensPacoteParada(p).flatMap(n=>[String(n),'#'+n,'ordem do pacote '+n,'sequence '+n]),
 ...(p.pedidos||[]).flatMap(x=>[x.address,x.bairro,x.city,x.zip])].filter(Boolean).join(' ').toLowerCase();}

const normTexto=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// Localizacao correta (28/12): NAO aceita o primeiro resultado no escuro.
// Confere rua/nome, numero (quando o resultado traz), cidade e CEP;
// ambiguo ou divergente fica SEM ponto (navega pelo endereco) em vez de
// mandar o motorista para o lugar errado.
async function geocodificar(endereco,contexto){
  const coords=RotaCore.parseCoords(endereco);if(coords)return coords;
  const ctx=contexto||{};
  const cidadeEsperada=normTexto(ctx.cidade||ctx.city||(estado.cfg.cidade||'').split('-')[0]);
  const cepEsperado=String(ctx.cep||ctx.zip||'').replace(/\D/g,'');
  const q=estado.cfg.cidade&&!endereco.toLowerCase().includes(estado.cfg.cidade.split('-')[0].trim().toLowerCase())
    ?endereco+', '+estado.cfg.cidade:endereco;
  const url='https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=1&countrycodes=br&q='+encodeURIComponent(q);
  const r=await fetch(url,{headers:{'Accept-Language':'pt-BR'}});
  if(!r.ok)throw new Error('busca de endereço falhou ('+r.status+')');
  const j=await r.json();
  if(!Array.isArray(j)||!j.length)return null;
  const semTipo=new Set(['rua','avenida','av','travessa','alameda','estrada','rodovia','praca','logradouro','de','da','do','das','dos','e']);
  const partePrincipal=normTexto(String(endereco).split(',')[0]);
  const tokensNome=partePrincipal.split(' ').filter(t=>t.length>2&&!semTipo.has(t)&&!/^\d+$/.test(t));
  const numeroPedido=(String(endereco).match(/,\s*(\d{1,6})\b/)||[])[1]||'';
  const candidatos=[];
  for(const x of j){
    const ponto=RotaCore.corrigirPonto(parseFloat(x.lat),parseFloat(x.lon));
    if(!ponto)continue;
    const det=x.address||{};
    const cidadeResultado=normTexto(det.city||det.town||det.municipality||det.village||'');
    if(cidadeEsperada&&cidadeResultado&&cidadeResultado!==cidadeEsperada
       &&!cidadeResultado.includes(cidadeEsperada)&&!cidadeEsperada.includes(cidadeResultado))continue;
    const cepResultado=String(det.postcode||'').replace(/\D/g,'');
    if(cepEsperado.length>=5&&cepResultado.length>=5
       &&cepResultado.slice(0,5)!==cepEsperado.slice(0,5))continue;
    if(numeroPedido&&det.house_number&&String(det.house_number).replace(/\D/g,'')!==numeroPedido)continue;
    const textoResultado=normTexto((det.road||'')+' '+(x.name||'')+' '+(x.display_name||''));
    const tokensOk=tokensNome.filter(t=>textoResultado.split(' ').includes(t)).length;
    if(tokensNome.length&&tokensOk<Math.ceil(tokensNome.length/2))continue;
    let pontos=tokensOk*2;
    if(cidadeEsperada&&cidadeResultado===cidadeEsperada)pontos+=3;
    if(cepEsperado&&cepResultado===cepEsperado)pontos+=3;
    if(numeroPedido&&det.house_number)pontos+=3;
    if(det.road)pontos+=1;
    candidatos.push({ponto,pontos});
  }
  if(!candidatos.length)return null;
  candidatos.sort((a,b)=>b.pontos-a.pontos);
  const melhor=candidatos[0];
  // Empate entre lugares longe um do outro = ambiguo: nao chuta.
  const rival=candidatos.find(c=>c!==melhor&&c.pontos>=melhor.pontos
    &&RotaCore.haversineKm(c.ponto,melhor.ponto)>1);
  if(rival)return null;
  return melhor.ponto;
}
const espera=ms=>new Promise(r=>setTimeout(r,ms));
// Pesquisavel de endereco: ao digitar, busca e MOSTRA os resultados
// para tocar (antes so localizava no Salvar, sem mostrar nada — print
// de 28/12 16:53). Debounce + sequencia: resposta velha nao sobrescreve.
async function buscarEnderecos(termo){
  const q=String(termo||'').trim();if(q.length<3)return[];
  const coords=RotaCore.parseCoords(q);
  if(coords)return[{label:q,detalhe:'Coordenadas digitadas',lat:coords.lat,lng:coords.lng}];
  const url='https://nominatim.openstreetmap.org/search?format=json&limit=6&addressdetails=1&countrycodes=br&q='+encodeURIComponent(q);
  const r=await fetch(url,{headers:{'Accept-Language':'pt-BR'}});
  if(!r.ok)throw new Error('busca de endereço falhou ('+r.status+')');
  const j=await r.json();
  return (Array.isArray(j)?j:[]).map(x=>{
    const partes=String(x.display_name||'').split(',').map(s=>s.trim()).filter(Boolean);
    return{label:partes.slice(0,3).join(', ')||q,detalhe:partes.slice(3).join(', '),
      lat:parseFloat(x.lat),lng:parseFloat(x.lon)};})
   .map(x=>{const p=RotaCore.corrigirPonto(x.lat,x.lng);return p?{...x,lat:p.lat,lng:p.lng}:null;})
   .filter(Boolean);}
function ligarBuscaEndereco(inputId,resultadosId,aoEscolher){
  const input=$(inputId),caixa=$(resultadosId);if(!input||!caixa)return;
  let temporizador=null,sequencia=0,ultimos=[];
  const fechar=()=>{caixa.classList.add('oculto');caixa.innerHTML='';};
  const mostrar=(html)=>{caixa.innerHTML=html;caixa.classList.remove('oculto');};
  input.addEventListener('input',()=>{
    const termo=input.value.trim();const minha=++sequencia;
    clearTimeout(temporizador);
    if(termo.length<3){ultimos=[];fechar();return;}
    mostrar('<p class="busca-endereco-estado">🔎 Buscando “'+esc(termo)+'”…</p>');
    temporizador=setTimeout(async()=>{
      try{
        const resultados=await buscarEnderecos(termo);
        if(minha!==sequencia||input.value.trim()!==termo)return;
        ultimos=resultados;
        mostrar(resultados.length
          ?resultados.map((r,i)=>`<button type="button" class="busca-endereco-item" data-busca-endereco="${i}"><strong>📍 ${esc(r.label)}</strong>${r.detalhe?`<small>${esc(r.detalhe)}</small>`:''}</button>`).join('')
          :'<p class="busca-endereco-estado">Nenhum resultado para “'+esc(termo)+'” — confira o nome/rua ou use o GPS.</p>');
      }catch(err){
        if(minha!==sequencia)return;
        mostrar('<p class="busca-endereco-estado">⚠️ Não consegui buscar agora ('+esc(err.message)+') — confira a internet e continue digitando.</p>');
      }
    },450);});
  caixa.addEventListener('click',e=>{
    const btn=e.target.closest('[data-busca-endereco]');if(!btn)return;
    const escolhido=ultimos[+btn.dataset.buscaEndereco];if(!escolhido)return;
    fechar();aoEscolher(escolhido);});
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&ultimos.length&&!caixa.classList.contains('oculto')){
      e.preventDefault();const escolhido=ultimos[0];fechar();aoEscolher(escolhido);}
    if(e.key==='Escape')fechar();});
  input.addEventListener('blur',()=>setTimeout(fechar,250));}
// Definir a partida (busca, Salvar ou GPS) grava tambem como PADRAO
// deste usuario: fica ate ele trocar manualmente, rota nova e dia
// novo ja nascem com ela. Cada usuario tem a sua (estado separado).
function definirPartida(label,lat,lng){
  estado.partida={label,lat,lng};
  if(typeof lat==='number'&&typeof lng==='number'){
    estado.partidaPadrao={label,lat,lng};
    // Ponte segura: particularidade deste usuario no perfil dele no
    // Firebase (vale em qualquer aparelho; so ele grava a dele).
    if(firebaseAtivo&&perfilFirebase){
      perfilFirebase.partidaPadrao={label,lat,lng};
      LevRotaFirebase.salvarPartidaPadrao(perfilFirebase.uid,estado.partidaPadrao)
        .catch(e=>toast('📍 Partida salva neste aparelho; na sua conta não gravou: '+LevRotaFirebase.mensagemErro(e)));
    }}
  render();}

function fmtDist(km){return RotaCore.fmtKm(km,estado.cfg.unidadeDistancia);}
// Plural profissional (prints 20:11): nada de plural entre parenteses.
function palavraPlural(n,palavra){return palavra+(n===1?'':'s');}
function plural(n,palavra){return n+' '+palavraPlural(n,palavra);}
function mesesTexto(n){return n+(n===1?' mês':' meses');}
// Chegada que vira o dia diz o dia (print: Chegada 00:45 sem dizer amanha).
function fmtChegada(d){
  const hora=d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  const dia=new Date(d.getFullYear(),d.getMonth(),d.getDate());
  const hojeDia=new Date();hojeDia.setHours(0,0,0,0);
  const dif=Math.round((dia-hojeDia)/86400000);
  if(dif===0)return hora;
  if(dif===1)return hora+' (amanhã)';
  return hora+' ('+d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+')';}
function resumo(){
  return RotaCore.summarize(temPonto(estado.partida)?estado.partida:null,estado.paradas,
    {roadFactor:estado.cfg.fator,speedKmh:estado.cfg.velocidade,stopMinutes:estado.cfg.paradaMin,returnToStart:false});
}
function temaEscuroAtivo(){
  return estado.tema==='escuro'
   ||(estado.tema==='sistema'&&typeof matchMedia!=='undefined'
      &&matchMedia('(prefers-color-scheme: dark)').matches);}
function render(){
  document.body.classList.toggle('escuro',temaEscuroAtivo());
  $('btnTema').innerHTML=estado.tema==='sistema'?'🌗 <span><strong>Tema</strong><small>Sistema (acompanha o aparelho)</small></span>'
   :estado.tema==='escuro'?'🌙 <span><strong>Tema</strong><small>Escuro</small></span>'
   :'☀️ <span><strong>Tema</strong><small>Claro</small></span>';
  $('dataHoje').textContent='Entregas de '+estado.data+(estado.data!==hoje()?' · hoje é '+hoje():'');
  const tituloHoje=$('tituloRotaHoje');
  if(tituloHoje)tituloHoje.textContent='🚚 '+tituloRota(estado.data,estado.nomeRota);
  const usuario=usuarioAtual();
  const nomeTopo=nomeExibicao(usuario.nome,usuario.email,perfilFirebase&&perfilFirebase.nome);
  $('usuarioNome').textContent=nomeTopo;const menuNome=$('menuUsuarioNome');if(menuNome)menuNome.textContent=nomeTopo;
  const seloAcesso=$('usuarioAcesso');
  if(seloAcesso){const textoAcesso=perfilFirebase?textoAcessoTopo(perfilFirebase):'';
   seloAcesso.textContent=textoAcesso;seloAcesso.classList.toggle('oculto',!textoAcesso);}
  const menuAss=$('menuAssinatura');
  if(menuAss)menuAss.textContent=perfilFirebase?textoAssinatura(perfilFirebase):'';
  $('usuarioAvatar').textContent=iniciais(nomeTopo);
  const r=resumo();
  const semPonto=estado.paradas.filter(p=>!temPonto(p)).length;
  // Página inicial em dois estados: sem rota do dia, só importar ou
  // inserir manualmente; com rota, cards no topo, organização dos
  // pacotes, próxima parada, mapa com a rota e os cards na ordem.
  const temRota=estado.paradas.length>0;
  document.body.classList.toggle('tem-rota',temRota);
  document.body.classList.toggle('sem-rota',!temRota);
  if(!document.body.dataset.vista)document.body.dataset.vista='inicio';
  // Cards por assunto, na ordem de cima para baixo (print 29/12 08:24):
  // coluna 1 paradas, coluna 2 tempo, coluna 3 distancia, igual ao
  // resumo rapido acima. O que duplicava saiu (percurso total = km que
  // falta no inicio; tempo total = restante no inicio) e entrou o que
  // faz diferenca: entregues x nao entregues, media de tempo por
  // parada que falta e quanto do percurso ja foi percorrido.
  const entregues=estado.paradas.filter(p=>p.status==='entregue').length;
  const naoEntregues=estado.paradas.filter(p=>p.status==='falhou').length;
  const devolvidos=estado.paradas.filter(p=>p.status==='devolvido').length;
  const pctPercurso=r.totalKm?Math.round(r.doneKm/r.totalKm*100):0;
  $('cardsResumo').innerHTML=[
    ['✅ Concluídas',r.done+' de '+r.totalStops,
     entregues+' entregues · '+naoEntregues+' não entregues'
      +(devolvidos?' · '+devolvidos+' devolvidos':'')],
    ['⏱️ Tempo restante',RotaCore.fmtMin(r.remainMin),
     r.pending?'média de '+fmtMin1(r.remainMin/r.pending)+' por parada':'rota concluída'],
    ['🛣️ Já percorridos',fmtDist(r.doneKm),pctPercurso+'% do percurso total']
  ].map(([t,v,sub])=>`<div class="card"><span>${t}</span><b>${v}</b><small>${sub}</small></div>`).join('');
  const rotuloOrdem=estado.otimizadaEm?'✨ ordem otimizada':'ordem atual — toque em Otimizar';
  ['seloOrdemMapa','seloOrdemLista'].forEach(id=>{const el=$(id);
    if(el){el.textContent=rotuloOrdem;el.className='selo '+(estado.otimizadaEm?'ok':'pend');}});
  atualizarBotaoOtimizar();
  const avisoNova=$('avisoOtimizacaoNova');
  if(avisoNova){const pendentesNova=estado.paradas.filter(p=>p.status==='pendente');
   const mostrar=pendentesNova.length>=2&&estado.otimizadorVersao!==RotaCore.VERSAO_OTIMIZADOR;
   avisoNova.classList.toggle('oculto',!mostrar);
   const txt=$('avisoOtimizacaoNovaTexto');
   if(txt)txt.textContent='Confira a ordem de hoje com a '+rotuloVersao().toLowerCase()+'.';}
  const vm=$('versaoAppMenu');if(vm)vm.textContent=rotuloVersao()+' · tocar para atualizar';
  const vr=$('versaoAppRodape');if(vr)vr.textContent='LevRota · '+rotuloVersao();
  $('barraProgresso').style.width=(r.totalStops?Math.round(r.done/r.totalStops*100):0)+'%';
  // Tela inicial facilitada: o essencial do dia aparece sem abrir o + —
  // quantas faltam, chegada estimada e km que falta, numa linha só.
  $('inicioResumoRapido').innerHTML=r.totalStops
    ?(r.pending
      ?`<span>⏳ Faltam <strong>${r.pending} paradas</strong> (${r.packagesPending} pacotes)</span><span>🏁 Chegada <strong>${fmtChegada(r.eta)}</strong></span><span>🛣️ Faltam <strong>${fmtDist(r.remainingKm)}</strong></span>`
      :`<span>🎉 <strong>Rota concluída</strong> — ${r.done}/${r.totalStops} paradas concluídas</span>`)
    :'<span>📋 Importe a lista do dia ou insira as paradas manualmente.</span>';
  $('contadorParadas').textContent=estado.paradas.length?`— ${estado.paradas.length} no dia`+(semPonto?` · ${semPonto} sem ponto no mapa`:''):'';
  if(document.activeElement!==$('partida'))$('partida').value=estado.partida.label||'';
  $('partidaInfo').textContent=temPonto(estado.partida)
   ?'✅ Partida localizada — a otimização e os km partem daqui. 📌 É a partida padrão deste usuário: fica até você trocar manualmente.'
   :'⚠️ Sem ponto de partida localizado: digite e toque num resultado da busca, ou use 🎯 Meu GPS.';
  $('cfgVelocidade').value=estado.cfg.velocidade;$('cfgParada').value=estado.cfg.paradaMin;
  $('cfgFator').value=estado.cfg.fator;$('cfgCidade').value=estado.cfg.cidade||'';
  $('cfgGpsPadrao').value=gpsPadrao();$('cfgAvancoParada').value=estado.cfg.avancoParada==='manual'?'manual':'automatico';$('cfgEvitarPedagio').checked=!!estado.cfg.evitarPedagio;$('cfgEvitarBalsa').checked=!!estado.cfg.evitarBalsa;$('cfgVibrar').checked=estado.cfg.vibrar!==false;$('cfgTelaLigada').checked=!!estado.cfg.telaLigada;
  if($('cfgTema'))$('cfgTema').value=estado.tema;
  if($('cfgUnidadeDistancia'))$('cfgUnidadeDistancia').value=estado.cfg.unidadeDistancia==='milhas'?'milhas':'km';
  $('cfgPausa').value=estado.cfg.pausaMin||0;$('cfgPausaApos').value=estado.cfg.pausaApos||0;$('cfgCombustivel').value=estado.cfg.combustivel||'';$('cfgConsumo').value=estado.cfg.consumo||10;
  // Sem frase repetindo o resumo rapido e os cards: com rota, aqui so
  // aparece o aviso que falta (sem ponto de partida); senao fica vazio.
  $('inicioEstado').innerHTML=r.totalStops
    ?(temPonto(estado.partida)?'':'⚠️ <strong>Sem ponto de partida</strong>: os km contam só entre as paradas. Defina em ☰ → 📍 Ponto de partida e GPS para incluir o deslocamento até a primeira.')
    :'Sem rota para hoje: importe a lista do dia ou insira as paradas manualmente. Ao importar, a rota já nasce otimizada.';
  renderDashboard(r);renderProxima(r);
  const badge=(nome,valor)=>{const el=document.querySelector('[data-badge="'+nome+'"]');if(el)el.textContent=valor;};
  badge('inicio',r.pending?r.pending+' faltam':'');
  badge('paradas',r.totalStops||'');badge('pendentes',r.pending||'');
  badge('entregues',r.totalStops?r.done+'/'+r.totalStops:'');
  badge('partida',temPonto(estado.partida)?'✅':'⚠️');
  renderLista(r);renderHistorico();renderUsuarios();salvar();if(window.MapaRota)MapaRota.atualizar(estado);
  if(!$('organizacaoPacotes').classList.contains('oculto'))renderOrganizacao();
}
function gpsPadrao(){return estado.cfg.gpsPadrao==='waze'?'waze':'maps';}
function evitarMaps(){const a=[];if(estado.cfg.evitarPedagio)a.push('tolls');if(estado.cfg.evitarBalsa)a.push('ferries');return a.length?'&avoid='+a.join('|'):'';}
function linksParada(p){
  // Pesquisa por endereco, nao pela coordenada (pode nao bater).
  const destino=encodeURIComponent(RotaCore.enderecoBusca(p,estado.cfg.cidade));
  return{
    waze:`https://waze.com/ul?q=${destino}&navigate=yes`,
    maps:`https://www.google.com/maps/dir/?api=1&destination=${destino}&travelmode=driving${evitarMaps()}`};
}

// Próxima parada na frente, limpa e prática: navegar e confirmar em um toque,
// sem caçar na lista. É a tela do motorista entregador — agilidade e fluidez.
// Duração real da entrega: da entrega do pacote anterior até clicar na
// entrega do atual. Fica na parada e reflete no relatório (dashboard/CSV).
function registrarEntrega(p){
  const agora=Date.now();
  const anteriores=estado.paradas.filter(x=>x!==p&&x.entregueEm).map(x=>x.entregueEm);
  p.entregueEm=agora;
  p.duracaoMinReal=anteriores.length?Math.round((agora-Math.max(...anteriores))/6000)/10:null;
  p.status='entregue';p.motivoFalha='';
  p.doneAt='Entregue '+new Date(agora).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
}
function reabrirParada(p){
  p.status='pendente';p.doneAt='';p.entregueEm=null;p.duracaoMinReal=null;
  p.recebedor='';p.motivoFalha='';
}
// Card prático do entregador (vídeo analisado em 28/12): só três botões
// grandes, só ícone, sempre na mesma ordem — Mapa, Entregue, Não entregue.
// Mapa direciona ao GPS padrão escolhido no menu (Maps de padrão, Waze
// como segunda opção); o nome vai no aria-label/title, sem texto no botão.
// Entregue/Não entregue acendem no estado atual e, tocando de novo no
// mesmo, reabrem a parada — correção em um toque, sem caçar botão.
const ICONES_CARD={
 mapa:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z"/><path d="M9 4v14M15 6v14"/></svg>',
 entregue:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 8 11 3.8 18.5 8v6.5L11 18.7 3.5 14.5V8Z"/><path d="m3.5 8 7.5 4.2L18.5 8M11 12.2v6.5"/><circle class="selo-icone" cx="17.5" cy="17.5" r="5.2"/><path class="selo-marca" d="m14.9 17.5 1.8 1.8 3.4-3.6"/></svg>',
 naoEntregue:'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 8 11 3.8 18.5 8v6.5L11 18.7 3.5 14.5V8Z"/><path d="m3.5 8 7.5 4.2L18.5 8M11 12.2v6.5"/><circle class="selo-icone" cx="17.5" cy="17.5" r="5.2"/><path class="selo-marca" d="m15.4 15.4 4.2 4.2M19.6 15.4l-4.2 4.2"/></svg>'};
function botoesCardPraticos(p,links,modo){
  const gps=gpsPadrao()==='waze'?'Waze':'Google Maps';
  const href=gpsPadrao()==='waze'?links.waze:links.maps;
  const attr=modo==='proxima'?'data-proxima':'data-acao';
  const entregue=p.status==='entregue',falhou=p.status==='falhou';
  return `<a class="btn acao-icone acao-mapa" target="_blank" rel="noopener" href="${href}"
      aria-label="Mapa — navegar no ${gps}" title="Mapa — navegar no ${gps}">${ICONES_CARD.mapa}</a>
    <button type="button" class="btn acao-icone acao-entregue${entregue?' ativa':''}" ${attr}="entregue" data-id="${p.id}"
      aria-pressed="${entregue}" aria-label="${entregue?'Entregue — tocar para reabrir':'Entregue'}"
      title="${entregue?'Entregue — tocar para reabrir':'Entregue'}">${ICONES_CARD.entregue}</button>
    <button type="button" class="btn acao-icone acao-nao-entregue${falhou?' ativa':''}" ${attr}="falhou" data-id="${p.id}"
      aria-pressed="${falhou}" aria-label="${falhou?'Não entregue — tocar para reabrir':'Não entregue'}"
      title="${falhou?'Não entregue — tocar para reabrir':'Não entregue'}">${ICONES_CARD.naoEntregue}</button>`;
}
function textoDuracaoReal(p){
  return p.duracaoMinReal!=null?'⏱️ '+String(p.duracaoMinReal).replace('.',',')+' min desde a entrega anterior':'';
}
function renderProxima(r){
  const caixa=$('proximaParada');if(!caixa)return;
  const i=estado.paradas.findIndex(p=>p.status==='pendente');
  if(i<0){
    caixa.innerHTML=estado.paradas.length
      ?`<div class="proxima-feita">🎉 <strong>Rota concluída!</strong><span>Todas as paradas foram concluídas. Ao encerrar, ela vai para os relatórios e a página inicial fica livre para uma nova importação.</span>
        <span class="proxima-acoes"><button class="btn" data-proxima="relatorio">📊 Ver relatório</button>
        <button class="btn primario" data-proxima="concluir">✅ Encerrar rota e liberar nova importação</button></span></div>`
      :'<div class="proxima-feita">🧭 <strong>Nenhuma rota ainda</strong><span>Importe a lista do dia para a próxima parada aparecer aqui.</span></div>';
    return;
  }
  const p=estado.paradas[i],links=linksParada(p);
  const anterior=i>0?estado.paradas[i-1]:(temPonto(estado.partida)?estado.partida:null);
  const km=(anterior&&temPonto(anterior)&&temPonto(p))?RotaCore.haversineKm(anterior,p)*estado.cfg.fator:null;
  const eta=km!=null?new Date(Date.now()+km/estado.cfg.velocidade*3600000):null;
  caixa.innerHTML=`
   <button type="button" class="proxima-cab" data-proxima="ficha" data-id="${p.id}"
     aria-label="Ver a próxima parada no mapa" title="Ver no mapa — lado da rua">
     <span class="proxima-num">${i+1}</span>
     <div class="proxima-texto"><small>▶️ Próxima parada · ${i+1} de ${estado.paradas.length}</small>
     <strong>${esc(p.enderecoBase||p.address)}</strong>
     <span>${esc([p.bairro,p.cidade].filter(Boolean).join(' - '))}${p.name?' · 👤 '+esc(p.name):''}</span></div></button>
   <div class="proxima-meta">
     <span>📦 ${p.packages||1} pacote${(p.packages||1)>1?'s':''}</span>
     ${p.tipo==='coleta'?'<span>🔙 Coleta</span>':''}
     ${km!=null?`<span>🚗 ${fmtDist(km)}</span>`:''}
     ${eta?`<span>🏁 ${fmtChegada(eta)}</span>`:''}
     ${p.window?`<span>🕐 ${esc(p.window)}</span>`:''}
     ${rotuloOrdemPacote(p)?`<span>🏷️ ${esc(rotuloOrdemPacote(p))}</span>`:''}
   </div>
   ${p.note?`<p class="proxima-obs">📝 ${esc(p.note)}</p>`:''}
   <div class="proxima-acoes acoes-praticas">${botoesCardPraticos(p,links,'proxima')}</div>`;
}
$('proximaParada').addEventListener('click',e=>{
  const btn=e.target.closest('[data-proxima]');if(!btn)return;
  if(btn.dataset.proxima==='relatorio'){abrirVista('dashboard','📊 Dashboard e relatórios');return;}
  if(btn.dataset.proxima==='concluir'){arquivarRotaAtual('concluida');return;}
  const p=estado.paradas.find(x=>x.id===btn.dataset.id);if(!p)return;
  if(btn.dataset.proxima==='ficha'){
    if(window.MapaRota){MapaRota.abrirTelaCheia();MapaRota.selecionar(p.id);}
    return;
  }
  if(btn.dataset.proxima==='entregue'){
    const anterior=fotoParada(p);
    if(estado.cfg.vibrar!==false&&navigator.vibrate)navigator.vibrate(80);
    p.recebedor=prompt('Quem recebeu? (opcional — comprovante de entrega)','')||'';
    registrarEntrega(p);
    render();notificarParada(p,anterior);return;
  }
  if(btn.dataset.proxima==='falhou'){
    const anterior=fotoParada(p);
    p.motivoFalha=prompt('Motivo de não entregar (ex.: ausente, endereço errado):','')||'';
    p.status='falhou';p.doneAt='Não entregue '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    render();notificarParada(p,anterior);
  }
});
// A ficha da parada no mapa avisa quando muda algo: salva e recalcula aqui.
document.addEventListener('levrota:atualizar',()=>render());
// Marcacao feita na ficha do mapa: mesma notificacao interativa, e o
// Desfazer volta para a ficha da parada restaurada.
document.addEventListener('levrota:notificacao-parada',e=>{
 const p=estado.paradas.find(x=>x.id===(e.detail||{}).id);
 if(p)notificarParada(p,e.detail.anterior,true);
});
// Ficha do mapa: alterar endereco relocaliza com conferencia (endereco
// manda; sem ponto certo, nao chuta) e excluir tem Desfazer na posicao.
document.addEventListener('levrota:alterar-endereco',async e=>{
 const p=estado.paradas.find(x=>x.id===(e.detail||{}).id);if(!p)return;
 const novo=(prompt('Alterar endereço desta parada:',p.enderecoBase||p.address)||'').trim();
 if(!novo||novo===(p.enderecoBase||p.address))return;
 p.address=novo;p.enderecoBase=novo;p.bairro='';p.cidade='';p.cep='';
 p.lat=null;p.lng=null;estado.otimizadaEm=null;render();
 await localizarSemPonto([p]);
 render();if(window.MapaRota)MapaRota.selecionar(p.id);
});
document.addEventListener('levrota:excluir-parada',e=>{
 const i=estado.paradas.findIndex(x=>x.id===(e.detail||{}).id);if(i<0)return;
 const [removida]=estado.paradas.splice(i,1);estado.otimizadaEm=null;render();
 toast('🗑️ Parada '+(i+1)+' excluída.',{acaoRotulo:'Desfazer',
  acao:()=>{estado.paradas.splice(Math.min(i,estado.paradas.length),0,removida);
   render();if(window.MapaRota)MapaRota.selecionar(removida.id);
   toast('↩ Desfeito — parada voltou na mesma posição.');}});
});
document.addEventListener('levrota:localizar',()=>{
  if(window.MapaRota&&window.MapaRota.fecharTelaCheia)MapaRota.fecharTelaCheia();
  abrirVista('adicionar','➕ Adicionar paradas');$('btnLocalizarPacote').click();
});

function renderLista(r){
  const filtro=$('filtro').value,busca=$('busca').value.trim().toLowerCase();
  const ol=$('listaParadas');ol.innerHTML='';
  let visiveis=0;
  // ETA acumulado das pendentes, na ordem da rota, com pausa programada
  const etaPorId={};let relogio=Date.now(),pendentesVistas=0,anterior=temPonto(estado.partida)?estado.partida:null;
  estado.paradas.forEach(p=>{if(p.status!=='pendente')return;
    if(anterior&&temPonto(p)){const km=RotaCore.haversineKm(anterior,p)*estado.cfg.fator;relogio+=km/estado.cfg.velocidade*3600000;}
    etaPorId[p.id]=new Date(relogio);pendentesVistas++;
    relogio+=(p.duracaoMin!=null?p.duracaoMin:estado.cfg.paradaMin)*60000;
    if(estado.cfg.pausaMin&&estado.cfg.pausaApos&&pendentesVistas===estado.cfg.pausaApos)relogio+=estado.cfg.pausaMin*60000;
    if(temPonto(p))anterior=p;});
  const sacoPorId={};
  RotaCore.organizarSacos(estado.paradas,estado.paradasPorSaco||10)
    .forEach(saco=>saco.itens.forEach(item=>{sacoPorId[item.parada.id]=saco.numero;}));
  const geoIdxPorId={};let geoConta=0;
  estado.paradas.forEach(p=>{if(temPonto(p))geoIdxPorId[p.id]=geoConta++;});
  estado.paradas.forEach((p,i)=>{
    if(filtro==='entrega'||filtro==='coleta'){if((p.tipo||'entrega')!==filtro)return;}
    else if(filtro==='nao-carregado'){if(p.carregado||p.status!=='pendente')return;}
    else if(filtro!=='todas'&&p.status!==filtro)return;
    if(busca&&!textoBuscaParada(p).includes(busca))return;
    visiveis++;
    const gi=geoIdxPorId[p.id];
    const leg=(r.legs&&gi!=null)?(temPonto(estado.partida)?r.legs[gi]:(gi>0?r.legs[gi-1]:null)):null;
    const legRotulo=gi===0&&temPonto(estado.partida)?'da partida':'da anterior';
    const selo='<span class="selo '+classeStatus(p)+'">'+rotuloStatus(p)+'</span>';
    const prio=['🔴 Alta','🟡 Normal','🟢 Baixa'][p.priority??1];
    const li=document.createElement('li');li.className='parada '+p.status;li.dataset.paradaId=p.id;li.title='Toque para ver no mapa';
    const links=linksParada(p);
    li.innerHTML=`<div class="cab"><div class="num" title="Posição na rota">${i+1}</div><div>
      <div class="end">${esc(p.enderecoBase||p.address)}</div>${(p.bairro||p.cidade||p.cep)?'<div class="meta">'+esc([p.bairro,p.cidade,p.cep].filter(Boolean).join(' - '))+'</div>':''}
      <div class="parada-chips">${selo}${p.tipo==='coleta'?'<span class="selo coleta">🔙 Coleta</span>':''}${p.carregado?'<span class="selo ok">✅ Carregado</span>':''}${p.name?'<span class="parada-chip">👤 '+esc(p.name)+'</span>':''}${etaPorId[p.id]?'<span class="parada-chip">🏁 '+fmtChegada(etaPorId[p.id])+'</span>':''}${alertaJanela(p,etaPorId[p.id])}${p.window?'<span class="parada-chip">🕐 '+esc(p.window)+'</span>':''}${leg!=null?'<span class="parada-chip">🚗 '+fmtDist(leg)+' '+legRotulo+(p.paradaOriginal?' · Stop '+esc(p.paradaOriginal):'')+'</span>':(p.paradaOriginal?'<span class="parada-chip">📍 Stop '+esc(p.paradaOriginal)+'</span>':'')}${(p.priority??1)!==1?'<span class="parada-chip">'+prio+'</span>':''}</div>
      ${!temPonto(p)?'<p class="parada-aviso">⚠️ Endereço ainda sem ponto — use “Localizar endereços sem ponto”.</p>':''}
      ${p.note?'<p class="parada-obs">📝 '+esc(p.note)+'</p>':''}${p.doneAt?'<p class="parada-obs">🕐 '+esc(p.doneAt)+(textoDuracaoReal(p)?' · '+textoDuracaoReal(p):'')+'</p>':''}${p.recebedor?'<p class="parada-obs">✍️ Recebido por: '+esc(p.recebedor)+'</p>':''}${p.motivoFalha?'<p class="parada-obs">⚠️ Motivo: '+esc(p.motivoFalha)+'</p>':''}</div></div>
      ${cardsPacotes({...p,_sacoNumero:sacoPorId[p.id]},i+1)}
      <div class="acoes">
        <div class="acoes-praticas">${botoesCardPraticos(p,links,'lista')}</div>
        <details class="acoes-mais">
          <summary aria-label="Mais ações desta parada" title="Mais ações">•••</summary>
          <div class="acoes-secundarias">
          ${gpsPadrao()==='maps'
            ?`<a class="btn" target="_blank" rel="noopener" href="${links.waze}">Waze</a>`
            :`<a class="btn" target="_blank" rel="noopener" href="${links.maps}">Maps</a>`}
          ${p.phone?`<a class="btn" target="_blank" rel="noopener" href="https://wa.me/55${p.phone.replace(/\D/g,'').replace(/^55/,'')}">💬 WhatsApp</a>`:''}
          ${p.phone&&p.status==='pendente'?`<a class="btn" target="_blank" rel="noopener" href="https://wa.me/55${p.phone.replace(/\D/g,'').replace(/^55/,'')}?text=${encodeURIComponent('Olá! Estou a caminho da sua entrega'+(etaPorId[p.id]?' — chegada estimada às '+etaPorId[p.id].toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'')+'.')}">📣 Avisar</a>`:''}
          <button class="btn" data-acao="proxima" data-id="${p.id}">⏭️ Próxima</button>
          <span class="acoes-mini">
          <button class="btn mini" data-acao="subir" data-id="${p.id}" title="Subir" aria-label="Subir parada">⬆️</button>
          <button class="btn mini" data-acao="descer" data-id="${p.id}" title="Descer" aria-label="Descer parada">⬇️</button>
          <button class="btn mini" data-acao="excluir" data-id="${p.id}" title="Excluir" aria-label="Excluir parada">🗑️</button>
          </span>
          </div>
        </details>
      </div>`;
    ol.appendChild(li);
  });
  // Cabecalho do planejamento (video): nome da rota ou dia da semana,
  // paradas e distancia, Editar planejamento e a Partida na linha do
  // tempo, tocavel para trocar — sem cacar no menu.
  const tituloPlan=$('planejamentoTitulo');
  if(tituloPlan){
    const m=String(estado.data||'').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const diaSemana=m?new Date(+m[3],+m[2]-1,+m[1])
      .toLocaleDateString('pt-BR',{weekday:'long'}):'';
    tituloPlan.textContent=tituloRota(estado.data,estado.nomeRota);
    $('planejamentoResumo').textContent=estado.paradas.length
      ?plural(estado.paradas.length,'parada')+' · '+fmtDist(r.totalKm):'';
    const linhaPartida=$('partidaLinhaTempo');
    if(linhaPartida)linhaPartida.innerHTML='📍 <span><strong>Partida</strong><small>'
      +esc(estado.partida.label||'Sem partida definida — toque para definir')
      +'</small></span><strong>›</strong>';
  }
  // Pesquisar e adicionar (video): nao achou na rota, o texto digitado
  // vira parada nova em um toque, localizada com conferencia.
  const btnAddBusca=$('btnAdicionarBusca');
  if(btnAddBusca){
    const textoBusca=$('busca').value.trim();
    const mostrar=!!textoBusca&&!visiveis;
    btnAddBusca.classList.toggle('oculto',!mostrar);
    if(mostrar)btnAddBusca.textContent='➕ Adicionar "'+textoBusca+'" como parada';
  }
  const resumoLista=$('listaResumo');
  if(resumoLista)resumoLista.textContent=estado.paradas.length
   ?plural(r.pending,'pendente')+' · '+plural(r.done,'concluída'):'';
  const btnFinalizar=$('btnFinalizarRota');
  if(btnFinalizar)btnFinalizar.classList.toggle('oculto',!estado.paradas.length);
  $('listaVazia').style.display=visiveis?'none':'block';
  if(estado.paradas.length&&!visiveis)$('listaVazia').textContent='Nenhuma parada neste filtro/busca.';
}
$('btnFinalizarRota').onclick=()=>{
 if(!estado.paradas.length)return;
 const pendentes=estado.paradas.filter(x=>x.status==='pendente').length;
 if(!confirm(pendentes
  ?'Finalizar a rota com '+plural(pendentes,'parada')+' ainda '+palavraPlural(pendentes,'pendente')+'? Ela vai para os relatórios do jeito que está e a página inicial fica livre.'
  :'Finalizar a rota? Ela vai para os relatórios e a página inicial fica livre para uma nova importação.'))return;
 arquivarRotaAtual('finalizada');
};
function htmlHistorico(){
  const dias=Object.entries(estado.historico||{}).reverse().slice(0,30);
  if(!dias.length)return'';
  // Rotas anteriores agrupadas por mes (video: lista por mes/dia).
  let mesAtual='';
  return '<h3>📅 Relatórios de rotas anteriores</h3>'+dias.map(([d,h])=>{
    const mm=String(h.data||d).match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    const mes=mm?new Date(+mm[3],+mm[2]-1,1)
      .toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):'';
    const cabMes=mes&&mes!==mesAtual
      ?'<p class="ajustes-grupo">'+esc(mes[0].toUpperCase()+mes.slice(1))+'</p>':'';
    mesAtual=mes||mesAtual;
    const detalhe=(h.paradas&&h.paradas.length)
      ?`<details class="historico-detalhe"><summary>Ver paradas (${h.paradas.length})</summary><ol>${h.paradas.map((x,i)=>
        `<li>${i+1}. ${esc(x.enderecoBase||x.address)} — ${rotuloStatus(x)} · 📦 ${plural(x.packages||1,'pacote')}${x.doneAt?' · '+esc(x.doneAt):''}</li>`).join('')}</ol></details>`:'';
    return cabMes+`<div class="historico-rota"><p><strong>${esc(tituloRota(h.data||d,h.nome))}</strong> — ${h.entregues}/${h.total} entregues`
      +(h.naoEntregues?` · ${h.naoEntregues} não entregues`:'')
      +(h.devolvidos?` · 🏭 ${h.devolvidos} devolvidos ao galpão`:'')
      +` · ${fmtDist(h.km)} · GPS ${fmtDist(h.gpsKm||0)}</p>${detalhe}</div>`;}).join('');
}
function renderHistorico(){const el=$('historico');if(el)el.innerHTML=htmlHistorico();}
// Arquiva a rota atual nos relatórios (histórico detalhado) e libera a
// página inicial para uma nova importação.
function arquivarRotaAtual(motivo){
  if(!estado.paradas.length){estado.data=hoje();estado.nomeRota=nomeNovaRotaDoDia(hoje(),false);render();abrirVista('inicio');return;}
  const r=resumo();
  const chave=estado.historico[estado.data]
    ?estado.data+' '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
    :estado.data;
  estado.historico[chave]={data:estado.data,nome:tituloRota(estado.data,estado.nomeRota),total:r.totalStops,
    entregues:estado.paradas.filter(x=>x.status==='entregue').length,
    naoEntregues:estado.paradas.filter(x=>x.status==='falhou').length,
    devolvidos:estado.paradas.filter(x=>x.status==='devolvido').length,
    pacotes:r.packages,km:r.totalKm,gpsKm:estado.percorridoGpsKm||0,
    motivo:motivo||'encerrada',encerradaEm:new Date().toISOString(),
    paradas:estado.paradas.map(x=>({...x}))};
  estado.data=hoje();estado.paradas=[];estado.nomeRota=nomeNovaRotaDoDia(hoje(),false);estado.percorridoGpsKm=0;estado.otimizadaEm=null;
  if(estado.partidaPadrao)estado.partida={...estado.partidaPadrao};
  estado.viradaPerguntadaEm=null;
  render();abrirVista('inicio');
  toast(motivo==='devolvidos-galpao'
    ?'🏭 Não entregues fechados como Devolvidos Galpão. Rota nos relatórios — página inicial livre para nova importação.'
    :'✅ Rota guardada nos relatórios — página inicial livre para uma nova importação.');
}
// Virada do dia ao entrar no app: rota anterior concluída vai sozinha
// para os relatórios; se começou e não terminou, pergunta se continua
// ou devolve os não entregues ao galpão.
function dataAnterior(dataTexto){
  const m=String(dataTexto||'').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!m)return false;
  const d=new Date(+m[3],+m[2]-1,+m[1]);const h=new Date();h.setHours(0,0,0,0);
  return d<h;
}
function verificarViradaDia(){
  if(document.body.classList.contains('bloqueado'))return;
  if(!estado.paradas.length||!dataAnterior(estado.data))return;
  const pendentes=estado.paradas.filter(x=>x.status==='pendente');
  if(!pendentes.length){arquivarRotaAtual('concluida');return;}
  if(estado.viradaPerguntadaEm===hoje())return;
  const pacotesPendentes=pendentes.reduce((a,x)=>a+(+x.packages||1),0);
  // Na janela só o fato e os botões; os detalhes do procedimento
  // ficam no ⓘ do título, fechados até ele tocar.
  $('viradaDiaTexto').innerHTML=`A rota de <strong>${esc(estado.data)}</strong> começou e não terminou: faltam <strong>${plural(pendentes.length,'parada')}</strong> (${plural(pacotesPendentes,'pacote')}).`;
  $('viradaDiaDetalhes').classList.add('oculto');
  $('btnViradaDiaInfo').setAttribute('aria-expanded','false');
  $('viradaDia').classList.remove('oculto');
}
$('btnViradaDiaInfo').onclick=()=>{
  const detalhes=$('viradaDiaDetalhes');
  const abrir=detalhes.classList.contains('oculto');
  detalhes.classList.toggle('oculto',!abrir);
  $('btnViradaDiaInfo').setAttribute('aria-expanded',String(abrir));
};
$('btnContinuarRotaAnterior').onclick=()=>{
  estado.viradaPerguntadaEm=hoje();
  $('viradaDia').classList.add('oculto');render();abrirVista('inicio');
  toast('▶️ Continuando a rota anterior — fluxo mantido.');
};
$('btnDevolverGalpao').onclick=()=>{
  const hora=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  estado.paradas.forEach(x=>{if(x.status==='pendente'){
    x.status='devolvido';x.doneAt='Devolvido Galpão '+hora;}});
  $('viradaDia').classList.add('oculto');
  arquivarRotaAtual('devolvidos-galpao');
};

function alertaJanela(p,eta){if(!eta||!p.window)return'';const m=String(p.window).match(/(\d{1,2})[:h](\d{2})?/);if(!m)return'';
  const limite=new Date(eta);limite.setHours(+m[1],+(m[2]||0),0,0);
  return eta>limite?' <span class="selo erro">⚠️ Atraso estimado</span>':'';}
function novaParada(d){return Object.assign({id:uid(),name:'',address:'',phone:'',packages:1,priority:1,window:'',note:'',code:'',codes:[],pedidos:[],paradaOriginal:'',ordemPacote:null,sequencias:[],rotaId:'',enderecoBase:'',bairro:'',cidade:'',cep:'',lat:null,lng:null,status:'pendente',doneAt:'',tipo:'entrega',carregado:false,recebedor:'',motivoFalha:'',duracaoMin:null},d);}
async function adicionarParadas(lista,origem,resumoImportacao){
  const codigosExistentes=new Set(estado.paradas.flatMap(codigosParada).map(c=>c.toLowerCase()));
  const pacotesRepetidos=lista.reduce((a,p)=>a+codigosParada(p).filter(c=>codigosExistentes.has(c.toLowerCase())).length,0);
  const enderecosExistentes=new Set(estado.paradas.map(p=>p.address.trim().toLowerCase()));
  const enderecosRepetidos=lista.filter(p=>p.address&&enderecosExistentes.has(p.address.trim().toLowerCase())).length;
  if(pacotesRepetidos&&!confirm(plural(pacotesRepetidos,'pacote')+' deste arquivo já estão na rota (mesmo código). Adicionar mesmo assim?'))return;
  if(!pacotesRepetidos&&enderecosRepetidos&&!confirm(plural(enderecosRepetidos,'endereço')+(enderecosRepetidos===1?' já está':' já estão')+' na rota. Adicionar mesmo assim?'))return;
  const novas=lista.filter(p=>p.address).map(novaParada);
  if(!novas.length){toast('Nada para adicionar — confira o endereço/lista.');return;}
  const paradasAntes=estado.paradas.length;
  if(origem==='manual'&&novas.length===1&&temPonto(novas[0])
     &&estado.paradas.some(p=>p.status==='pendente'&&temPonto(p))){
    // Parada nova no meio do dia: entra na posicao de menor desvio.
    const feitas=estado.paradas.filter(p=>p.status!=='pendente');
    const pendentes=estado.paradas.filter(p=>p.status==='pendente');
    const inicio=(ultimoPonto&&temPonto(ultimoPonto))?ultimoPonto:estado.partida;
    estado.paradas=feitas.concat(RotaCore.inserirMelhorPosicao(inicio,pendentes,novas[0],
      {roadFactor:estado.cfg.fator}));
  }else estado.paradas.push(...novas);
  if(RotaCore.agruparParadas)estado.paradas=RotaCore.agruparParadas(estado.paradas);
  const paradasEntraram=estado.paradas.length-paradasAntes;
  const importacao=origem!=='manual';
  if(!importacao&&paradasAntes===0)estado.otimizadaEm=null;
  render();
  const pacotes=resumoImportacao?.pacotes??novas.reduce((a,p)=>a+(+p.packages||1),0);
  const totalPacotes=estado.paradas.reduce((a,p)=>a+(+p.packages||1),0);
  const info=`✅ ${plural(paradasEntraram,'parada')} ${palavraPlural(paradasEntraram,'nova')} · ${plural(pacotes,'pacote')} ${palavraPlural(pacotes,'importado')}${resumoImportacao?.rotaId?' · rota '+resumoImportacao.rotaId:''}. Total do dia: ${plural(estado.paradas.length,'parada')} · ${plural(totalPacotes,'pacote')}.`;
  const el=$('importInfo');if(el)el.textContent=info;
  toast(info);
  if(importacao){
    // Rota importada já nasce otimizada: mapa e cards na melhor ordem.
    // Sem ponto ainda, otimiza assim que localizar os endereços.
    abrirVista('inicio');
    const pendentesComPonto=estado.paradas.filter(p=>p.status==='pendente'&&temPonto(p)).length;
    if(pendentesComPonto>=2){
      toast('✨ Otimizando a rota importada…');
      setTimeout(()=>{const stats=otimizarRota();render();
        if(stats)toast(textoOtimizacao(stats));
        if(window.MapaRota)requestAnimationFrame(()=>MapaRota.enquadrar());},40);
    }else estado.aguardandoOtimizacao=true;
  }
  localizarSemPonto(novas,importacao);
}
// Analise do arquivo: endereco x localizacao. Confere cada parada
// importada com ponto pesquisando o ENDERECO; se nao bater (>1 km),
// o ponto passa a ser o do endereco. Em segundo plano, sem travar a
// rota; corrigiu alguma, reotimiza as pendentes e avisa quantas.
async function conferirEnderecoArquivo(paradas){
  const lista=(paradas||[]).filter(p=>temPonto(p)&&(p.enderecoBase||p.address));
  if(!lista.length)return 0;
  toast('🔎 Conferindo se o endereço bate com a localização de '+plural(lista.length,'parada')+'…');
  const cache=new Map();let corrigidas=0,naoConferidas=0;
  for(const p of lista){
    const chave=RotaCore.enderecoBusca(p,estado.cfg.cidade).toLowerCase();
    try{
      if(!cache.has(chave))cache.set(chave,await geocodificar(p.address,p));
      const peloEndereco=cache.get(chave);
      if(!peloEndereco){naoConferidas++;p.enderecoNaoConferido=true;}
      else{
        const decisao=RotaCore.decidirPontoEndereco(p,peloEndereco);
        if(decisao.corrigiu){p.lat=decisao.ponto.lat;p.lng=decisao.ponto.lng;
          p.pontoPeloEndereco=true;corrigidas++;}
        delete p.enderecoNaoConferido;
      }
    }catch(_){naoConferidas++;}
    await espera(1100); // limite do servico gratuito de enderecos
  }
  if(corrigidas){
    toast('📍 '+plural(corrigidas,'parada')+' com localização que não batia com o endereço — considerei o endereço e reotimizei.');
    const stats=otimizarRota();if(stats)toast(textoOtimizacao(stats));
  }else toast('✅ Endereço × localização conferidos: '+(lista.length-naoConferidas)+' batendo'
    +(naoConferidas?'; '+naoConferidas+' sem conferência certa (navegação pelo endereço).':'.'));
  render();
  if(window.MapaRota)requestAnimationFrame(()=>MapaRota.enquadrarSeSemMovimento?MapaRota.enquadrarSeSemMovimento():MapaRota.enquadrar());
  return corrigidas;
}
async function localizarSemPonto(alvo,conferirArquivo){
  if(conferirArquivo)await conferirEnderecoArquivo(alvo);
  const lista=(alvo||estado.paradas).filter(p=>!temPonto(p));
  if(!lista.length){if(!alvo)toast('Todas as paradas já têm ponto no mapa. ✅');return;}
  let ok=0;
  for(const p of lista){
    try{const c=await geocodificar(p.address,p);if(c){p.lat=c.lat;p.lng=c.lng;ok++;}}catch(_){}
    render();await espera(1100); // respeita o limite do serviço gratuito de endereços
  }
  const semPonto=lista.length-ok;
  toast(ok?`🗺️ ${plural(ok,'endereço')} ${palavraPlural(ok,'localizado')} com conferência.${semPonto?' '+semPonto+' sem ponto certo (não chutei — navega pelo endereço).':''}`
    :'Não localizei com certeza — confira o endereço/cidade padrão em ⚙️. Sem ponto certo, não chutei.');
  if(ok&&estado.aguardandoOtimizacao){
    estado.aguardandoOtimizacao=false;
    const stats=otimizarRota();
    if(stats)toast(textoOtimizacao(stats));
  }
  render();
  if(window.MapaRota)requestAnimationFrame(()=>MapaRota.enquadrar());
}

$('btnAdicionar').onclick=()=>{
  const address=$('fEndereco').value.trim();if(!address){toast('Digite o endereço da parada.');return;}
  const campoEnd=$('fEndereco');
  const pontoBusca=campoEnd.dataset.lat?{lat:+campoEnd.dataset.lat,lng:+campoEnd.dataset.lng}:{};
  adicionarParadas([{address,...pontoBusca,name:$('fNome').value.trim(),phone:$('fTelefone').value.trim(),
    packages:Math.max(1,+$('fPacotes').value||1),priority:+$('fPrioridade').value,
    window:$('fJanela').value.trim(),note:$('fObs').value.trim(),tipo:$('fTipo').value}],'manual');
  ['fEndereco','fNome','fTelefone','fJanela','fObs'].forEach(id=>$(id).value='');
  delete campoEnd.dataset.lat;delete campoEnd.dataset.lng;delete campoEnd.dataset.rotulo;
  $('fPacotes').value=1;$('fEndereco').focus();
};
$('fEndereco').addEventListener('keydown',e=>{if(e.key==='Enter')$('btnAdicionar').click();});
$('btnImportar').onclick=()=>{const r=RotaCore.parseImportDetalhado($('importTexto').value);adicionarParadas(r.paradas,'lista colada',r);$('importTexto').value='';};

$('btnPartida').onclick=async()=>{
  const label=$('partida').value.trim();if(!label){toast('Digite o endereço de partida ou use o GPS.');return;}
  toast('Localizando partida…');
  try{const c=await geocodificar(label);
    if(c){definirPartida(label,c.lat,c.lng);
      toast('✅ Partida localizada e salva como padrão deste usuário.');}
    else toast('Não localizei esse endereço com certeza — toque num resultado da busca para confirmar o lugar certo.');
  }catch(err){toast('Erro ao localizar: '+err.message);}
};
$('btnGps').onclick=()=>{
  if(!navigator.geolocation){toast('Este aparelho/navegador não liberou GPS.');return;}
  toast('Pegando sua localização…');
  navigator.geolocation.getCurrentPosition(pos=>{
    definirPartida('Minha localização (GPS)',pos.coords.latitude,pos.coords.longitude);
    toast('🎯 Partida definida pelo GPS e salva como padrão deste usuário.');
  },()=>toast('Não consegui o GPS — permita a localização no navegador.'),{enableHighAccuracy:true,timeout:15000});
};

ligarBuscaEndereco('partida','partidaResultados',r=>{
  definirPartida(r.label,r.lat,r.lng);
  toast('📍 Partida padrão deste usuário: '+r.label);});
ligarBuscaEndereco('fEndereco','enderecoResultados',r=>{
  const campo=$('fEndereco');campo.value=r.label;
  campo.dataset.lat=r.lat;campo.dataset.lng=r.lng;campo.dataset.rotulo=r.label;
  toast('📍 Endereço localizado: '+r.label);});
$('fEndereco').addEventListener('input',()=>{
  const campo=$('fEndereco');
  if(campo.value.trim()!==campo.dataset.rotulo){delete campo.dataset.lat;delete campo.dataset.lng;delete campo.dataset.rotulo;}});
let rastreio=null,ultimoPonto=null;
$('btnRastrear').onclick=()=>{
  if(rastreio){navigator.geolocation.clearWatch(rastreio);rastreio=null;ultimoPonto=null;
    $('btnRastrear').textContent='▶️ Iniciar percurso (GPS)';toast('Percurso pausado. Km pelo GPS guardado.');render();return;}
  if(!navigator.geolocation){toast('GPS não disponível neste navegador.');return;}
  rastreio=navigator.geolocation.watchPosition(pos=>{
    const p={lat:pos.coords.latitude,lng:pos.coords.longitude};
    if(ultimoPonto){const d=RotaCore.haversineKm(ultimoPonto,p);
      if(d>0.02&&d<2)estado.percorridoGpsKm=(estado.percorridoGpsKm||0)+d;}
    ultimoPonto=p;if(window.MapaRota)MapaRota.posicao(p);
    $('percursoInfo').textContent='🛰️ Percorrendo… '+fmtDist(estado.percorridoGpsKm||0)+' pelo GPS';
    render();
  },()=>toast('GPS interrompido — permita a localização.'),{enableHighAccuracy:true,maximumAge:5000});
  $('btnRastrear').textContent='⏸️ Pausar percurso';
};

// Botao Otimizar (28/12 19:00): "enquanto tiver otimizacao o botao
// fica liberado, quando nao tiver mais ele bloqueia". A assinatura
// guarda o cenario em que otimizar nao achou mais melhoria (pendentes,
// pontos e partida); qualquer mudanca nesse cenario — entregar, nao
// entregar, adicionar, excluir, reordenar, trocar a partida — muda a
// assinatura e o botao libera sozinho, sem ficar travado para sempre.
function assinaturaOtimizacao(){
 const pendentes=estado.paradas.filter(p=>p.status==='pendente');
 const ponto=p=>temPonto(p)?p.lat.toFixed(5)+','+p.lng.toFixed(5):'sem-ponto';
 return ['otimizador-v'+(typeof RotaCore!=='undefined'?RotaCore.VERSAO_OTIMIZADOR:0),
  temPonto(estado.partida)?ponto(estado.partida):'sem-partida',
  estado.cfg.fator,...pendentes.map(p=>p.id+'@'+ponto(p))].join('|');
}
function atualizarBotaoOtimizar(){
 const botao=$('btnOtimizar');if(!botao)return;
 const pendentes=estado.paradas.filter(p=>p.status==='pendente');
 const semOtimizacao=pendentes.length<2
  ||(!pendentes.some(temPonto)&&!temPonto(estado.partida));
 const esgotada=!semOtimizacao&&estado.otimizacaoEsgotadaAssinatura
  &&estado.otimizacaoEsgotadaAssinatura===assinaturaOtimizacao();
 // Botao NUNCA morto (30/12 11:05): apagado e so visual (classe);
 // disabled de verdade nao dispara clique e a resposta com numeros
 // nunca chegava. Clicar sempre roda a conferencia e responde.
 botao.disabled=false;
 botao.classList.toggle('apagado',!!(semOtimizacao||esgotada));
 // So o icone no botao (29/12 08:08); o estado vai no title/aria-label.
 botao.innerHTML='<span aria-hidden="true">✨</span>';
 botao.setAttribute('aria-label',esgotada?'Rota já otimizada':'Otimizar rota');
 botao.title=esgotada?'Rota já otimizada — toque para conferir de novo com os números'
  :semOtimizacao?'Precisa de pelo menos 2 paradas pendentes com ponto para otimizar'
  :'Otimizar a ordem das paradas pendentes';
 botao.setAttribute('aria-disabled','false');
}
// Otimiza as pendentes e marca a ordem como otimizada (selo no mapa e
// na lista, sacos na ordem nova). Retorna as estatísticas ou null.
function otimizarRota(){
  const pendentes=estado.paradas.filter(p=>p.status==='pendente');
  const feitas=estado.paradas.filter(p=>p.status!=='pendente');
  // No meio do dia, reotimiza de onde ele ESTA (GPS ligado ou ultima
  // entrega), nao do galpao: rota aberta, inicio e fim distintos,
  // sem voltar para tras desnecessariamente.
  const ultimaFeita=[...feitas].filter(temPonto)
    .sort((a,b)=>(b.entregueEm||0)-(a.entregueEm||0))[0];
  const partidaEfetiva=(ultimoPonto&&temPonto(ultimoPonto))?ultimoPonto
    :(ultimaFeita||(temPonto(estado.partida)?estado.partida:pendentes.find(temPonto)));
  if(!partidaEfetiva||pendentes.length<2)return null;
  const resumoOpts={roadFactor:estado.cfg.fator,returnToStart:false,
    inicioEm:Date.now(),velocidadeKmh:estado.cfg.velocidade,paradaMin:estado.cfg.paradaMin};
  const antes=RotaCore.analisarOrdem(partidaEfetiva,pendentes,resumoOpts);
  const inicioOtimizacao=Date.now();
  const ordenadas=RotaCore.optimize(partidaEfetiva,pendentes,resumoOpts);
  const tempoMs=Date.now()-inicioOtimizacao;
  const depois=RotaCore.analisarOrdem(partidaEfetiva,ordenadas,resumoOpts);
  // Aceita ganho de km ou, sem piora material de km, menos
  // voltas/retornos/cruzamentos. Sem ganho medido mantem a ordem
  // atual: trocar so por trocar mantinha o botao liberado para
  // sempre, sem nunca bloquear.
  const decisao=RotaCore.decidirAceitarOtimizacao(antes,depois);
  const melhorou=decisao.melhorou;
  if(decisao.aceitar)estado.paradas=feitas.concat(ordenadas);
  estado.otimizadaEm=Date.now();
  estado.otimizadorVersao=RotaCore.VERSAO_OTIMIZADOR;
  // Melhorou: botao continua liberado para tentar mais. Nao achou
  // mais nada: bloqueia neste cenario (assinatura acima).
  estado.otimizacaoEsgotadaAssinatura=melhorou?null:assinaturaOtimizacao();
  return{antes,depois,melhorou,tempoMs};
}
function textoOtimizacao(stats){
  const economiaKm=stats.antes.km-stats.depois.km;
  const segundos=stats.tempoMs!=null
    ?(stats.tempoMs/1000).toFixed(1).replace('.',',')+' s':null;
  const detalhes=[
    ['Km',fmtDist(stats.antes.km)+' → '+fmtDist(stats.depois.km)],
    ['Voltas à mesma rua',stats.antes.revisitasRua+' → '+stats.depois.revisitasRua],
    ['Retornos',(stats.antes.retornos||0)+' → '+(stats.depois.retornos||0)],
    ['Cruzamentos',(stats.antes.cruzamentos||0)+' → '+(stats.depois.cruzamentos||0)]];
  const rodape=(segundos?'Conferido em '+segundos+' · ':'')+rotuloVersao();
  if(economiaKm>0.01){
    const economiaMin=economiaKm/(estado.cfg.velocidade||28)*60;
    return{titulo:'✨ Rota otimizada — economia de '+fmtDist(economiaKm)
      +' (~'+RotaCore.fmtMin(economiaMin)+' a menos)',detalhes,rodape};
  }
  if(stats.melhorou)
    return{titulo:'✨ Rota reorganizada seguindo em frente',detalhes,rodape};
  // Honesto: "melhor encontrada nesta conferencia", sem vender como
  // perfeita quando ainda restam retornos/cruzamentos.
  const restam=(stats.depois.retornos||0)+(stats.depois.cruzamentos||0);
  return{titulo:'✨ Conferi e não achei ordem melhor que a atual'
    +(restam?' — ainda restam '+(stats.depois.retornos||0)+' retornos e '
      +(stats.depois.cruzamentos||0)+' cruzamentos':''),
    detalhes,rodape};
}
const btnAgora=$('btnOtimizarAgora');if(btnAgora)btnAgora.onclick=()=>acionarOtimizar();
// Verificar atualizacao de verdade: limpa o cache do app e recarrega
// buscando a versao nova, SEM apagar rota, entregas nem login (ficam
// no aparelho, fora do cache de arquivos).
const btnAtualizar=$('btnVerificarAtualizacao');
if(btnAtualizar)btnAtualizar.onclick=async()=>{
 toast('🔄 Verificando atualização… sua rota e seu login ficam guardados.');
 try{
  if('serviceWorker' in navigator){
   const regs=await navigator.serviceWorker.getRegistrations();
   await Promise.all(regs.map(r=>r.update().catch(()=>{})));
   await Promise.all(regs.map(r=>r.unregister().catch(()=>false)));}
  if(window.caches){const chaves=await caches.keys();
   await Promise.all(chaves.map(k=>caches.delete(k)));}
 }catch(e){}
 const url=new URL(location.href);url.searchParams.set('atualizar',Date.now());
 location.replace(url.toString());};
function acionarOtimizar(){
  const pendentes=estado.paradas.filter(p=>p.status==='pendente');
  if(!pendentes.some(temPonto)&&!temPonto(estado.partida)){
    toast('Nenhuma parada com ponto para otimizar — localize os endereços ou defina a partida (🎯 Meu GPS).');return;}
  if(pendentes.length<2){toast('Precisa de pelo menos 2 paradas pendentes para otimizar.');return;}
  const botao=$('btnOtimizar'),textoBotao=botao.innerHTML;
  botao.disabled=true;botao.innerHTML='<span aria-hidden="true">⏳</span>';botao.title='Otimizando rota…';botao.setAttribute('aria-label','Otimizando rota');
  toast('✨ Otimizando… conferindo a melhor ordem, leva alguns segundos.');
  // Deixa a tela mostrar o aviso antes da conta pesada (100+ paradas).
  setTimeout(()=>{
    try{const stats=otimizarRota();render();
      if(stats)toast(textoOtimizacao(stats));
      if(window.MapaRota)requestAnimationFrame(()=>MapaRota.enquadrar());
    }finally{botao.innerHTML=textoBotao;render();}
  },30);
}
$('btnOtimizar').onclick=acionarOtimizar;
$('btnGeocodificar').onclick=()=>localizarSemPonto();
$('btnMapsTudo').onclick=()=>{
  const pend=estado.paradas.filter(p=>p.status==='pendente');
  if(!pend.length){toast('Nenhuma parada pendente.');return;}
  const ponto=p=>encodeURIComponent(RotaCore.enderecoBusca(p,estado.cfg.cidade));
  const destino=ponto(pend[pend.length-1]);
  const meio=pend.slice(0,-1).slice(0,9).map(ponto).join('|');
  const origem=temPonto(estado.partida)?'&origin='+estado.partida.lat+','+estado.partida.lng:'';
  window.open(`https://www.google.com/maps/dir/?api=1${origem}&destination=${destino}${meio?'&waypoints='+meio:''}&travelmode=driving${evitarMaps()}`,'_blank');
  if(pend.length>10)toast('O Maps aceita 10 paradas por vez — abri as 10 primeiras; depois abra de novo para as próximas.');
};
$('btnCompartilhar').onclick=()=>{
  const r=resumo();
  const linhas=[`🧭 *LevRota — ${estado.data}*`,
    `📦 Paradas: ${r.done}/${r.totalStops} · faltam ${r.pending}`,
    `🛣️ Distância total (est.): ${fmtDist(r.totalKm)} · percorreu ${fmtDist(r.doneKm)} · falta ${fmtDist(r.remainingKm)}`,
    `⏱️ Tempo que falta: ${RotaCore.fmtMin(r.remainMin)} · chegada est. ${fmtChegada(r.eta)}`,'',
    ...(estado.paradas.some(p=>p.duracaoMinReal!=null)?[`⏱️ Duração média entre entregas: ${String(Math.round(estado.paradas.filter(p=>p.duracaoMinReal!=null).reduce((s,p)=>s+p.duracaoMinReal,0)/estado.paradas.filter(p=>p.duracaoMinReal!=null).length*10)/10).replace('.',',')} min`]:[]),
    `🧾 Relatório: ${r.done}/${r.totalStops} paradas · distância do percurso ${fmtDist(r.totalKm)}`+
    (estado.paradas.some(p=>p.duracaoMinReal!=null)
      ?` · duração total ${fmtMin1(estado.paradas.filter(p=>p.duracaoMinReal!=null).reduce((s,p)=>s+p.duracaoMinReal,0))} · média ${fmtMin1(estado.paradas.filter(p=>p.duracaoMinReal!=null).reduce((s,p)=>s+p.duracaoMinReal,0)/estado.paradas.filter(p=>p.duracaoMinReal!=null).length)} por entrega`:''),
    ...estado.paradas.map((p,i)=>`${p.status==='entregue'?'✅':p.status==='falhou'?'✕':p.status==='devolvido'?'🏭':'⏳'} ${i+1}. ${p.address}${rotuloOrdemPacote(p)?' · 📦 '+rotuloOrdemPacote(p):''}${p.duracaoMinReal!=null?' · ⏱️ '+fmtMin1(p.duracaoMinReal):''}`)];
  window.open('https://wa.me/?text='+encodeURIComponent(linhas.join('\n')),'_blank');
};

// Preço vigente da mensalidade (editável pelo administrador): fonte
// única em LevRotaFirebase.precoTexto; sem Firebase, o padrão.
// Causa do travamento em "Conferindo seu acesso…" (20:32): esta função
// era chamada na entrada sem estar definida — o erro parava o script
// antes de registrar a conferência de acesso e o temporizador.
function precoTextoAtual(){return (window.LevRotaFirebase&&LevRotaFirebase.precoTexto)||'R$ 29,90';}
function atualizarPrecoValoresLogin(){const el=$('precoValoresLogin');if(el)el.textContent=precoTextoAtual()+'/mês por pessoa';}
const btnValoresLogin=$('btnValoresLogin');
if(btnValoresLogin)btnValoresLogin.onclick=()=>{const pv=$('painelValoresLogin');const abrir=pv.classList.contains('oculto');
 pv.classList.toggle('oculto',!abrir);btnValoresLogin.setAttribute('aria-expanded',String(abrir));};
const btnValores=$('btnValores');
if(btnValores)btnValores.onclick=()=>{const pv=$('painelValores');const abrir=pv.classList.contains('oculto');
 pv.classList.toggle('oculto',!abrir);btnValores.setAttribute('aria-expanded',String(abrir));};
$('listaParadas').onclick=e=>{
  const btn=e.target.closest('[data-acao]');
  if(!btn){
    // Tocar no item da rota (ex.: o número 1) abre o mapa já na ficha dela.
    if(e.target.closest('a,button,input,label,select,textarea,details,summary'))return;
    const item=e.target.closest('[data-parada-id]');if(!item)return;
    if(window.MapaRota){MapaRota.abrirTelaCheia();MapaRota.selecionar(item.dataset.paradaId);}
    return;
  }
  const i=estado.paradas.findIndex(p=>p.id===btn.dataset.id);if(i<0)return;
  const p=estado.paradas[i],acao=btn.dataset.acao;
  const anterior=fotoParada(p);let notificar=false,excluida=null;
  if(acao==='proxima'){estado.otimizadaEm=null;estado.paradas.splice(i,1);const j=estado.paradas.findIndex(x=>x.status==='pendente');estado.paradas.splice(j<0?estado.paradas.length:j,0,p);toast('⏭️ Parada colocada como próxima.');}
  else if(acao==='entregue'){notificar=true;
    if(p.status==='entregue')reabrirParada(p);
    else{if(estado.cfg.vibrar!==false&&navigator.vibrate)navigator.vibrate(80);p.recebedor=prompt('Quem recebeu? (opcional — comprovante de entrega)','')||'';registrarEntrega(p);}}
  else if(acao==='falhou'){notificar=true;
    if(p.status==='falhou')reabrirParada(p);
    else{p.motivoFalha=prompt('Motivo de não entregar (ex.: ausente, endereço errado):','')||'';p.status=acao;p.entregueEm=null;p.duracaoMinReal=null;p.recebedor='';p.doneAt='Não entregue '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});}}
  else if(acao==='reabrir'){notificar=true;reabrirParada(p);}
  else if(acao==='excluir'){if(!confirm('Excluir esta parada?'))return;
    excluida={parada:p,posicao:i};estado.paradas.splice(i,1);}
  else if(acao==='subir'&&i>0){estado.otimizadaEm=null;[estado.paradas[i-1],estado.paradas[i]]=[estado.paradas[i],estado.paradas[i-1]];}
  else if(acao==='descer'&&i<estado.paradas.length-1){estado.otimizadaEm=null;[estado.paradas[i+1],estado.paradas[i]]=[estado.paradas[i],estado.paradas[i+1]];}
  render();
  if(notificar)notificarParada(p,anterior);
  if(excluida)toast('🗑️ Parada '+(excluida.posicao+1)+' excluída',{tipo:'falhou',
   acaoRotulo:'Desfazer',
   acao:()=>{estado.paradas.splice(Math.min(excluida.posicao,estado.paradas.length),0,excluida.parada);
    render();toast('↩ Desfeito — parada restaurada.');}});
};
$('filtro').onchange=render;$('busca').oninput=render;
$('btnTema').onclick=()=>{
  estado.tema=estado.tema==='sistema'?'claro':estado.tema==='claro'?'escuro':'sistema';
  render();
  toast('🌗 Tema: '+(estado.tema==='sistema'?'sistema (acompanha o aparelho)':estado.tema)+'.');};
if(typeof matchMedia!=='undefined'){
  const mqTema=matchMedia('(prefers-color-scheme: dark)');
  if(mqTema.addEventListener)mqTema.addEventListener('change',()=>{
    if(estado.tema==='sistema')render();});}

$('btnEtiqueta').onclick=async()=>{
  if(!('BarcodeDetector' in window)||!navigator.mediaDevices){
    const code=prompt('Leitura de código não disponível neste navegador. Digite/cole o código da etiqueta:');
    if(code)tratarCodigo(code.trim());return;}
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
    const video=$('camera');video.srcObject=stream;video.classList.remove('oculto');await video.play();
    const detector=new BarcodeDetector();toast('📷 Aponte para a etiqueta…');
    const timer=setInterval(async()=>{
      try{const codes=await detector.detect(video);
        if(codes.length){clearInterval(timer);stream.getTracks().forEach(t=>t.stop());video.classList.add('oculto');tratarCodigo(codes[0].rawValue);}
      }catch(_){}
    },500);
    setTimeout(()=>{clearInterval(timer);stream.getTracks().forEach(t=>t.stop());video.classList.add('oculto');},60000);
  }catch(_){toast('Câmera não liberada — permita o acesso ou digite o código.');}
};
function tratarCodigo(code){
  const existente=estado.paradas.find(p=>codigosParada(p).some(c=>c.toLowerCase()===String(code).toLowerCase()));
  if(existente){const saco=RotaCore.organizarSacos(estado.paradas,estado.paradasPorSaco||10)
     .find(s=>s.itens.some(item=>item.parada.id===existente.id));
    toast('🏷️ Pacote localizado'+(rotuloOrdemPacote(existente)?' ('+rotuloOrdemPacote(existente)+')':'')
     +(saco?' · 🧺 Saco '+saco.numero:'')+': '+existente.address
     +' — marque carregado na Organização dos Sacos.');return;}
  const address=prompt('Código '+code+' lido. Qual o endereço desta entrega?');
  if(address)adicionarParadas([{address,code}],'etiqueta');
}

// Escolheu no menu, mudou na hora: o botao Mapa do card (e da proxima
// parada/ficha) ja muda e direciona para o GPS escolhido, sem Salvar.
$('cfgGpsPadrao').onchange=e=>{
  estado.cfg.gpsPadrao=e.target.value==='waze'?'waze':'maps';
  estado.cfg.gpsPadraoEscolhido=true;
  render();
  toast('🧭 GPS padrão: '+(gpsPadrao()==='waze'?'Waze':'Google Maps')
   +' — o botão Mapa já direciona para ele.');
};
$('cfgAvancoParada').onchange=e=>{
  estado.cfg.avancoParada=e.target.value==='manual'?'manual':'automatico';
  render();
  toast(estado.cfg.avancoParada==='manual'
   ?'⏭️ Avanço manual: ao marcar, a ficha fica na parada.'
   :'⏭️ Avanço automático: ao marcar, a ficha vai para a próxima pendente.');
};
$('cfgTema').onchange=e=>{
  estado.tema=['sistema','claro','escuro'].includes(e.target.value)?e.target.value:'sistema';
  render();toast('🌗 Tema: '+(estado.tema==='sistema'?'sistema (acompanha o aparelho)':estado.tema)+'.');};
$('cfgUnidadeDistancia').onchange=e=>{
  estado.cfg.unidadeDistancia=e.target.value==='milhas'?'milhas':'km';
  render();toast('📏 Unidade de distância: '+(estado.cfg.unidadeDistancia==='milhas'?'milhas':'quilômetros')+'.');};
$('btnSairAjustes').onclick=()=>$('btnBloquearAgora').click();
$('btnExcluirContaSolicitar').onclick=()=>{
  if(!confirm('Solicitar a exclusão da sua conta e dos seus dados? O administrador confirma com você antes de excluir.'))return;
  const quem=perfilFirebase?((perfilFirebase.nome||'')+' ('+(perfilFirebase.email||'')+')'):(usuarioAtual().nome||'');
  const texto='Olá! Quero solicitar a exclusão da minha conta do LevRota e dos meus dados.'+(quem?' Sou '+quem+'.':'');
  window.open('https://wa.me/5567992544080?text='+encodeURIComponent(texto),'_blank','noopener');};
$('btnSalvarCfg').onclick=()=>{
  estado.cfg={velocidade:Math.min(90,Math.max(5,+$('cfgVelocidade').value||28)),
    paradaMin:Math.min(60,Math.max(0,+$('cfgParada').value||0)),
    fator:Math.min(1.6,Math.max(1,+$('cfgFator').value||1.3)),
    voltar:false,cidade:$('cfgCidade').value.trim(),pausaMin:+$('cfgPausa').value||0,pausaApos:+$('cfgPausaApos').value||0,combustivel:+$('cfgCombustivel').value||0,consumo:+$('cfgConsumo').value||10,gpsPadrao:$('cfgGpsPadrao').value==='waze'?'waze':'maps',gpsPadraoEscolhido:true,avancoParada:$('cfgAvancoParada').value==='manual'?'manual':'automatico',unidadeDistancia:$('cfgUnidadeDistancia').value==='milhas'?'milhas':'km',mapaSatelite:!!estado.cfg.mapaSatelite,evitarPedagio:$('cfgEvitarPedagio').checked,evitarBalsa:$('cfgEvitarBalsa').checked,vibrar:$('cfgVibrar').checked,telaLigada:$('cfgTelaLigada').checked};
  aplicarTelaLigada();
  render();toast('⚙️ Ajustes salvos — km e tempo recalculados.');
};
function baixar(nome,conteudo,tipo){const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([conteudo],{type:tipo}));a.download=nome;a.click();URL.revokeObjectURL(a.href);}
$('btnBackup').onclick=()=>baixar('levrota-backup.json',JSON.stringify(estado,null,2),'application/json');
$('restaurarArquivo').onchange=async e=>{const f=e.target.files[0];if(!f)return;
  try{const dados=JSON.parse(await f.text());if(!Array.isArray(dados.paradas))throw new Error('formato');
    estado=normalizarEstado(dados);render();toast('♻️ Backup restaurado.');}
  catch(_){toast('Arquivo de backup inválido.');}e.target.value='';};
$('btnExportarCsv').onclick=()=>{
  const linhas=[['Ordem da rota','Ordem do pacote (Sequence)','Stop original','Rota','Endereco','Nome','Telefone','Pacotes','Prioridade','Janela','Codigos','Situacao','Km da anterior','Entregue em','Duracao desde a entrega anterior (min)'].join(';')];
  const r=resumo();
  let geoCsv=0;estado.paradas.forEach((p,i)=>{const gi=temPonto(p)?geoCsv++:null;
    const leg=(r.legs&&gi!=null)?(temPonto(estado.partida)?r.legs[gi]:(gi>0?r.legs[gi-1]:null)):null;
    linhas.push([i+1,ordensPacoteParada(p).join(' | '),p.paradaOriginal||'',p.rotaId||'',p.address,p.name||'',p.phone||'',p.packages||1,['Alta','Normal','Baixa'][p.priority??1],p.window||'',codigosParada(p).join(' | '),rotuloStatus(p),leg==null?'':leg.toFixed(2).replace('.',','),p.entregueEm?new Date(p.entregueEm).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'',p.duracaoMinReal!=null?String(p.duracaoMinReal).replace('.',','):''].map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';'));});
  const durCsv=estado.paradas.filter(p=>p.duracaoMinReal!=null).map(p=>p.duracaoMinReal);
  linhas.push('','"Resumo do dia"');
  linhas.push('"Dia";"'+estado.data+'"');
  linhas.push('"Quantidade de paradas";"'+r.done+'/'+r.totalStops+' ('+r.pending+' faltam)"');
  linhas.push('"Km do percurso";"'+r.totalKm.toFixed(2).replace('.',',')+'"');
  linhas.push('"Duracao total (min)";"'+(durCsv.length?String(Math.round(durCsv.reduce((s,x)=>s+x,0)*10)/10).replace('.',','):'')+'"');
  linhas.push('"Media de tempo por entrega (min)";"'+(durCsv.length?String(Math.round(durCsv.reduce((s,x)=>s+x,0)/durCsv.length*10)/10).replace('.',','):'')+'"');
  baixar('levrota-'+estado.data.replace(/\//g,'-')+'.csv','\ufeff'+linhas.join('\n'),'text/csv');
};
$('btnImprimir').onclick=()=>window.print();
$('btnNovoDia').onclick=()=>{
  if(!confirm('Encerrar o dia? A rota vai para os relatórios e a página inicial fica livre para uma nova importação.'))return;
  arquivarRotaAtual('encerrada');
};

let promptInstalar=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstalar=e;$('btnInstalar').classList.remove('oculto');});
$('btnInstalar').onclick=async()=>{if(promptInstalar){promptInstalar.prompt();await promptInstalar.userChoice;promptInstalar=null;$('btnInstalar').classList.add('oculto');}};
if('serviceWorker' in navigator){
 const jaControlado=!!navigator.serviceWorker.controller;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  if(!jaControlado)return;
  try{if(sessionStorage.getItem('levrotaAtualizou')==='20261230-levrota-nome-dia')return;
   sessionStorage.setItem('levrotaAtualizou','20261230-levrota-nome-dia');}catch(e){}
  location.reload();
 });
 navigator.serviceWorker.register('sw.js?v=20261230-levrota-nome-dia',{updateViaCache:'none'})
  .then(reg=>reg.update()).catch(()=>{});
}
render();

// --- Diferenciais pesquisados (Spoke/Circuit, Optiroute, Routific) ---
function ouvirEndereco(campoId,depois){
  const Rec=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Rec){toast('Voz não disponível neste navegador — digite o endereço.');return;}
  const rec=new Rec();rec.lang='pt-BR';toast('🎤 Fale o endereço…');
  rec.onresult=e=>{const texto=e.results[0][0].transcript;$(campoId).value=texto;
    toast('🎤 Ouvi: '+texto);if(depois)depois();};
  rec.onerror=()=>toast('Não consegui ouvir — tente de novo ou digite.');
  rec.start();}
$('btnVoz').onclick=()=>ouvirEndereco('fEndereco');
$('btnBuscaVoz').onclick=()=>ouvirEndereco('busca',render);
$('btnAdicionarBusca').onclick=()=>{
  const texto=$('busca').value.trim();if(!texto)return;
  $('busca').value='';$('filtro').value='todas';
  adicionarParadas([{address:texto}],'manual');};
$('btnEditarPlanejamento').onclick=()=>abrirVista('adicionar','📋 Montar a rota');
$('partidaLinhaTempo').onclick=()=>abrirVista('partida','📍 Ponto de partida');
$('btnModelo').onclick=()=>baixar('levrota-modelo.csv',
  '\ufeffNome;Endereco;Telefone;Pacotes\nMaria Silva;Rua das Flores 123 Centro;67999998888;2\n','text/csv');
$('btnLocalizarPacote').onclick=()=>{
  const termo=(prompt('Código da etiqueta, número da ordem do pacote (Sequence) ou nome/endereço:')||'').trim().toLowerCase();
  if(!termo)return;
  const i=estado.paradas.findIndex(p=>codigosParada(p).some(c=>c.toLowerCase()===termo)||textoBuscaParada(p).includes(termo));
  if(i<0){toast('🔦 Pacote não encontrado na rota de hoje.');return;}
  $('busca').value='';$('filtro').value='todas';render();
  const el=$('listaParadas').children[i];
  if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.style.outline='3px solid var(--marca)';setTimeout(()=>el.style.outline='',2500);}
  toast('🔦 '+(rotuloOrdemPacote(estado.paradas[i])||'Pacote')+' é a parada '+(i+1)+' da rota: '+estado.paradas[i].address);
};
function renderRotasSalvas(){
  const nomes=Object.keys(estado.rotasSalvas||{});
  $('rotasSalvas').innerHTML=nomes.map(n=>{
   const rota=estado.rotasSalvas[n]||{};
   const qtd=(rota.paradas||[]).length;
   return `<span class="rota-salva"><button class="btn" data-rota="${esc(n)}" title="Carregar (reiniciar) esta rota">🗂️ ${esc(n)} · ${plural(qtd,'parada')}</button>`
    +`<button class="btn mini" data-rota-acao="renomear" data-rota-nome="${esc(n)}" title="Renomear" aria-label="Renomear rota ${esc(n)}">✏️</button>`
    +`<button class="btn mini" data-rota-acao="duplicar" data-rota-nome="${esc(n)}" title="Duplicar" aria-label="Duplicar rota ${esc(n)}">📄</button>`
    +`<button class="btn mini" data-rota-acao="compartilhar" data-rota-nome="${esc(n)}" title="Compartilhar" aria-label="Compartilhar rota ${esc(n)}">📤</button>`
    +`<button class="btn mini perigo" data-rota-acao="excluir" data-rota-nome="${esc(n)}" title="Excluir" aria-label="Excluir rota ${esc(n)}">🗑️</button></span>`;
  }).join(' ');
}
$('btnSalvarRota').onclick=()=>{
  let nome=(prompt('Nome da rota (padrão: o dia dela):',tituloRota(estado.data,estado.nomeRota))||'').trim();if(!nome)return;
  if(estado.rotasSalvas[nome]&&analisarNomeRota(nome)){
   const a=analisarNomeRota(nome);let v=Math.max(a.versao+1,proximaVersaoRota(a.dia,false));
   nome='Rota de '+nomeComVersao(a.dia,v);
   while(estado.rotasSalvas[nome])nome='Rota de '+nomeComVersao(a.dia,++v);}
  estado.rotasSalvas[nome]=JSON.parse(JSON.stringify({data:estado.data,partida:estado.partida,paradas:estado.paradas}));
  render();renderRotasSalvas();toast('🗂️ Rota "'+nome+'" salva com '+estado.paradas.length+' paradas.');
};
$('rotasSalvas').onclick=async e=>{
  const acaoBtn=e.target.closest('[data-rota-acao]');
  if(acaoBtn){
   const nome=acaoBtn.dataset.rotaNome,rota=estado.rotasSalvas[nome];if(!rota)return;
   const acao=acaoBtn.dataset.rotaAcao;
   if(acao==='renomear'){
    const novo=(prompt('Novo nome da rota:',nome)||'').trim();
    if(!novo||novo===nome)return;
    if(estado.rotasSalvas[novo]){toast('⚠️ Já existe rota salva com esse nome.');return;}
    estado.rotasSalvas[novo]=rota;delete estado.rotasSalvas[nome];
    render();renderRotasSalvas();toast('✏️ Rota renomeada para "'+novo+'".');return;}
   if(acao==='duplicar'){
    let copia=nome+' (cópia)',k=2;
    while(estado.rotasSalvas[copia])copia=nome+' (cópia '+k+++')';
    estado.rotasSalvas[copia]=JSON.parse(JSON.stringify(rota));
    render();renderRotasSalvas();toast('📄 Rota duplicada: "'+copia+'".');return;}
   if(acao==='excluir'){
    if(!confirm('Excluir a rota salva "'+nome+'"? A rota do dia não muda.'))return;
    delete estado.rotasSalvas[nome];
    render();renderRotasSalvas();toast('🗑️ Rota salva excluída.');return;}
   if(acao==='compartilhar'){
    const texto='🗂️ Rota LevRota: '+nome+'\n'+(rota.paradas||[]).map((p,i)=>
     (i+1)+'. '+(p.enderecoBase||p.address)).join('\n');
    try{
     if(navigator.share)await navigator.share({title:'Rota '+nome,text:texto});
     else{await navigator.clipboard.writeText(texto);toast('📤 Rota copiada — cole onde quiser compartilhar.');}
    }catch(_){/* cancelou o compartilhamento: nada muda */}
    return;}
   return;}
  const btn=e.target.closest('[data-rota]');if(!btn)return;
  const rota=estado.rotasSalvas[btn.dataset.rota];if(!rota)return;
  if(!confirm('Carregar a rota "'+btn.dataset.rota+'" no lugar da lista atual?'))return;
  estado.partida=rota.partida;
  estado.paradas=rota.paradas.map(p=>novaParada({...p,status:'pendente',doneAt:'',carregado:false}));
  estado.data=hoje();
  estado.nomeRota=analisarNomeRota(btn.dataset.rota)?nomeNovaRotaDoDia(hoje(),false):btn.dataset.rota;render();toast('🗂️ Rota carregada — paradas reabertas para hoje.');
};
// Importação Excel (.xlsx) e ODS sem biblioteca: lê o zip e extrai as células
async function lerZipTexto(arquivo,filtro){
  const buf=new Uint8Array(await arquivo.arrayBuffer());
  const saida={};
  const quer=nome=>Array.isArray(filtro)?filtro.includes(nome):filtro(nome);
  for(const e of RotaCore.entradasZip(buf)){
    if(!quer(e.nome))continue;
    const dados=buf.slice(e.inicio,e.inicio+e.tamComp);
    if(e.metodo===0)saida[e.nome]=new TextDecoder().decode(dados);
    else if(e.metodo===8&&window.DecompressionStream){
      const stream=new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      saida[e.nome]=await new Response(stream).text();
    }
  }
  return saida;
}
function decodificarXml(v){const t=document.createElement('textarea');t.innerHTML=String(v??'');return t.value;}
async function lerPlanilhaRows(arquivo){
  const nome=arquivo.name.toLowerCase();
  const cabeca=new Uint8Array(await arquivo.slice(0,4).arrayBuffer());
  const ehZip=cabeca[0]===0x50&&cabeca[1]===0x4b; // "PK": xlsx/ods mesmo renomeado
  if(nome.endsWith('.xlsx')||(ehZip&&!nome.endsWith('.ods'))){
    const partes=await lerZipTexto(arquivo,n=>n.startsWith('xl/')&&(n.endsWith('.xml')||n.endsWith('.rels')));
    // Primeira aba de verdade (nem sempre é sheet1.xml): workbook + relacionamentos.
    let caminhoAba='xl/worksheets/sheet1.xml';
    const wb=partes['xl/workbook.xml']||'',rels=partes['xl/_rels/workbook.xml.rels']||'';
    const rid=(wb.match(/<sheet\b[^>]*\br:id="([^"]+)"/)||[])[1];
    if(rid){const rel=[...rels.matchAll(/<Relationship\b([^>]*)\/>/g)]
      .find(m=>new RegExp('\\bId="'+rid+'"').test(m[1]));
      const alvo=rel&&(rel[1].match(/\bTarget="([^"]+)"/)||[])[1];
      if(alvo)caminhoAba=alvo.startsWith('/')?alvo.slice(1):(alvo.startsWith('xl/')?alvo:'xl/'+alvo.replace(/^\.\//,''));}
    return RotaCore.parseXlsxRows(partes['xl/sharedStrings.xml']||'',partes[caminhoAba]||'');
  }
  if(nome.endsWith('.ods')||ehZip){
    const partes=await lerZipTexto(arquivo,['content.xml']);
    const rows=[...(partes['content.xml']||'').matchAll(/<table:table-row\b[^>]*>([\s\S]*?)<\/table:table-row>/g)].map(m=>{
      const row=[];
      for(const c of m[1].matchAll(/<table:table-cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-cell>)/g)){
        const repetidas=Math.min(50,+(c[1].match(/number-columns-repeated="(\d+)"/)||[])[1]||1);
        const val=[...(c[2]||'').matchAll(/<text:p[^>]*>([\s\S]*?)<\/text:p>/g)]
          .map(t=>decodificarXml(t[1].replace(/<[^>]+>/g,''))).join(' ');
        for(let k=0;k<repetidas;k++)row.push(val);
      }
      return row;}).filter(r=>r.some(v=>String(v).trim()!==''));
    return rows;
  }
  return RotaCore.parseCsvRows(await arquivo.text());
}
// Mapeamento manual da planilha: mostra todas as colunas (letra, título e
// exemplos) e o usuário indica onde está cada informação. As colunas
// conhecidas já vêm pré-selecionadas só para conferir/ajustar.
const CAMPOS_MAPEAMENTO=[
 ['address','Onde está o endereço da parada? *'],['bairro','Onde está o bairro?'],
 ['city','Onde está a cidade?'],['zip','Onde está o CEP?'],
 ['code','Onde está o código do pacote (etiqueta)?'],['stop','Onde está o número da parada (Stop)?'],
 ['sequence','Onde está o número da ordem do pacote (Sequence)?'],['lat','Onde está a latitude?'],
 ['lng','Onde está a longitude?'],['name','Onde está o nome de quem vai receber?'],
 ['phone','Onde está o telefone de quem vai receber?'],['packages','Onde está a quantidade de pacotes?'],
 ['window','Onde está o horário/janela da parada?'],['note','Onde estão as observações da parada?'],
 ['rotaId','Onde está o código da rota (AT ID)?']];
let mapeamentoPendente=null;
function letraColuna(j){let l='';j++;while(j>0){const r=(j-1)%26;l=String.fromCharCode(65+r)+l;j=Math.floor((j-1)/26);}return l;}
function abrirMapeamento(rows,nomeArquivo){
  const detectado=RotaCore.detectarColunas(rows);
  if(!detectado||rows.length<2){toast('Não achei paradas nesse arquivo — confira a planilha.');return;}
  // Mesmo formato de planilha de novo: reaproveita o mapeamento que ele já indicou.
  const assinatura=detectado.cabecalhos.join('|');
  try{const salvo=JSON.parse(localStorage.getItem('levrota-mapeamento-'+assinatura)||'null');
    if(salvo)detectado.mapa=salvo;}catch(_){}
  mapeamentoPendente={rows,nomeArquivo,headerIdx:detectado.headerIdx,assinatura};
  const totalColunas=Math.max(...rows.map(r=>Array.isArray(r)?r.length:0));
  $('mapeamentoCampos').innerHTML=CAMPOS_MAPEAMENTO.map(([campo,pergunta])=>{
    const opcoes=['<option value="">Não tenho essa informação</option>'];
    for(let j=0;j<totalColunas;j++){
      const titulo=detectado.cabecalhos[j]||('Coluna '+letraColuna(j));
      const exemplos=rows.slice(detectado.headerIdx+1).map(r=>String((r||[])[j]??'').trim())
        .filter(Boolean).slice(0,2).join(' · ');
      opcoes.push(`<option value="${j}"${detectado.mapa[campo]===j?' selected':''}>${letraColuna(j)} · ${esc(titulo)}${exemplos?' — '+esc(exemplos.slice(0,60)):''}</option>`);
    }
    return `<label class="campo-mapeamento">${esc(pergunta)}<select data-campo-mapeamento="${campo}">${opcoes.join('')}</select></label>`;
  }).join('');
  $('painelMapeamento').classList.remove('oculto');
  $('painelMapeamento').scrollIntoView({behavior:'smooth',block:'start'});
  toast('Confira onde está cada informação e toque em Importar paradas.');
}
$('btnCancelarMapeamento').onclick=()=>{mapeamentoPendente=null;$('painelMapeamento').classList.add('oculto');};
$('btnConfirmarMapeamento').onclick=()=>{
  if(!mapeamentoPendente)return;
  const mapa={};
  document.querySelectorAll('[data-campo-mapeamento]').forEach(sel=>{
    if(sel.value!=='')mapa[sel.dataset.campoMapeamento]=+sel.value;});
  const r=RotaCore.parseImportRows(mapeamentoPendente.rows,mapa);
  if(!r||!r.paradas.length){toast('Indique a coluna do endereço (ou latitude e longitude) para importar.');return;}
  try{localStorage.setItem('levrota-mapeamento-'+mapeamentoPendente.assinatura,JSON.stringify(mapa));}catch(_){}
  const nome=mapeamentoPendente.nomeArquivo;mapeamentoPendente=null;
  $('painelMapeamento').classList.add('oculto');
  adicionarParadas(r.paradas,'arquivo '+nome,r);
};
async function processarArquivoImportacao(f){
  if(!f)return;
  const escolhido=$('arquivoEscolhido');
  if(escolhido)escolhido.textContent='📄 '+f.name+' — lendo…';
  try{abrirMapeamento(await lerPlanilhaRows(f),f.name);
    if(escolhido)escolhido.textContent='📄 '+f.name;}
  catch(_){if(escolhido)escolhido.textContent='';
    toast('Não consegui ler esse arquivo — tente Excel, CSV, ODS ou cole a lista.');}
}
$('importArquivo').onchange=async e=>{
  await processarArquivoImportacao(e.target.files[0]);e.target.value='';};
const zonaUpload=$('zonaUpload');
if(zonaUpload){
 ['dragenter','dragover'].forEach(ev=>zonaUpload.addEventListener(ev,e=>{
  e.preventDefault();zonaUpload.classList.add('arrastando');}));
 ['dragleave','drop'].forEach(ev=>zonaUpload.addEventListener(ev,e=>{
  e.preventDefault();zonaUpload.classList.remove('arrastando');}));
 zonaUpload.addEventListener('drop',e=>{
  const f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];
  if(f)processarArquivoImportacao(f);});
}
renderRotasSalvas();

// Manter a tela ligada durante a rota (ajuste)
let travaTela=null;
async function aplicarTelaLigada(){
  try{
    if(estado.cfg.telaLigada&&'wakeLock' in navigator&&document.visibilityState==='visible'){
      if(!travaTela){travaTela=await navigator.wakeLock.request('screen');
        travaTela.addEventListener('release',()=>{travaTela=null;});}
    }else if(travaTela){await travaTela.release();travaTela=null;}
  }catch(_){/* navegador sem suporte: segue sem travar */}
}
document.addEventListener('visibilitychange',aplicarTelaLigada);
aplicarTelaLigada();

// --- Tela inicial e gerenciador de usuários ---
function irPara(id){const el=$(id);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});}
// --- Primeira página objetiva + menu lateral (☰): detalhes fora da primeira página ---
function fecharMenu(){const m=$('menuLateral');if(!m)return;m.classList.remove('aberto');
 m.setAttribute('aria-hidden','true');$('menuFundo').classList.add('oculto');
 $('btnMenu').setAttribute('aria-expanded','false');document.body.classList.remove('menu-aberto');}
function abrirMenu(){const m=$('menuLateral');if(!m)return;armarHistorico();m.classList.add('aberto');
 m.setAttribute('aria-hidden','false');$('menuFundo').classList.remove('oculto');
 $('btnMenu').setAttribute('aria-expanded','true');document.body.classList.add('menu-aberto');}
function abrirVista(nome,titulo){
 if(nome!=='inicio')armarHistorico();
 fecharMenu();
 // Trocar de vista fecha a folha da parada (fixa na tela): nada da
 // tela anterior fica por cima da proxima (19:08).
 if(window.MapaRota&&window.MapaRota.fecharFicha)MapaRota.fecharFicha();
 document.body.dataset.vista=nome;
 const btnPerfil=$('btnUsuarioAtual');if(btnPerfil)btnPerfil.setAttribute('aria-expanded',nome==='usuarios'?'true':'false');
 document.querySelectorAll('.vista-detalhe').forEach(el=>el.classList.toggle('oculto',el.dataset.vistaNome!==nome));
 const detalhe=nome!=='inicio';
 document.querySelectorAll('.vista-inicio,.inicio-acoes').forEach(el=>el.classList.toggle('oculto',detalhe));
 $('vistaBarra').classList.toggle('oculto',!detalhe);
 if(detalhe)$('vistaTitulo').textContent=titulo||'';
 window.scrollTo({top:0,behavior:'smooth'});
 if(!detalhe&&window.MapaRota)requestAnimationFrame(()=>MapaRota.enquadrarSeSemMovimento?MapaRota.enquadrarSeSemMovimento():MapaRota.enquadrar());
}
// Botao voltar do celular (29/12 07:57): sem tratar o historico, o
// voltar caia no padrao do navegador: rolava para o inicio da
// pagina ou saia do app para a pesquisa antiga de antes de entrar
// (07:58). Agora uma entrada sentinela (armada no primeiro toque e
// ao abrir camada, para o Chrome nao pular) faz o voltar fechar a
// camada de cima e, na inicial, ficar no app: nunca joga para a
// pesquisa anterior.
let historicoArmado=false;
function armarHistorico(){
 if(historicoArmado)return;historicoArmado=true;
 try{history.pushState({levrota:1},'');}catch(_){historicoArmado=false;}
}
window.armarHistoricoLevRota=armarHistorico;
function fecharCamadaSuperior(){
 const menu=$('menuLateral');
 if(menu&&menu.classList.contains('aberto')){fecharMenu();return true;}
 const org=$('organizacaoPacotes');
 if(org&&!org.classList.contains('oculto')){fecharOrganizacao();return true;}
 const ajuda=$('mapaAjuda');
 if(ajuda&&!ajuda.classList.contains('oculto')){ajuda.classList.add('oculto');
  const info=$('btnMapaInfo');if(info)info.setAttribute('aria-expanded','false');return true;}
 const ficha=$('mapaCard');
 if(ficha&&!ficha.classList.contains('oculto')&&window.MapaRota&&window.MapaRota.fecharFicha){
  window.MapaRota.fecharFicha();return true;}
 const painel=$('mapaPainel');
 if(painel&&painel.classList.contains('tela-cheia')&&window.MapaRota&&window.MapaRota.fecharTelaCheia){
  window.MapaRota.fecharTelaCheia();return true;}
 if(document.body.dataset.vista&&document.body.dataset.vista!=='inicio'){
  abrirVista('inicio');return true;}
 return false;
}
window.addEventListener('popstate',()=>{
 historicoArmado=false;
 fecharCamadaSuperior();
 // Sempre rearma: na inicial o voltar fica no app, sem cair na
 // pesquisa antiga de antes de entrar na pagina.
 armarHistorico();
});
// Primeiro toque ja arma a sentinela: depois de mexer no app, o
// voltar do celular nao sai mais para a pesquisa anterior.
window.addEventListener('pointerdown',armarHistorico,{once:true});
$('btnMenu').onclick=abrirMenu;
$('btnFecharMenu').onclick=fecharMenu;
$('menuFundo').onclick=fecharMenu;
$('btnVoltarInicio').onclick=()=>abrirVista('inicio');
document.querySelectorAll('.menu-item[data-vista]').forEach(btn=>{
 btn.onclick=()=>abrirVista(btn.dataset.vista,btn.dataset.titulo);});
document.querySelectorAll('.menu-item[data-acao]').forEach(btn=>{
 btn.onclick=()=>{fecharMenu();
  if(btn.dataset.acao==='mapa'){abrirVista('inicio');
    setTimeout(()=>$('btnMapaTelaCheia').click(),80);}
  if(btn.dataset.acao==='editar-rota')$('btnInicioImportar').click();
  if(btn.dataset.acao==='adicionar-manual')$('btnInicioAdicionar').click();
  if(btn.dataset.acao==='bloquear')$('btnBloquearAgora').click();};});
document.querySelectorAll('[data-atalho]').forEach(btn=>{
 btn.onclick=()=>{const alvo=$(btn.dataset.atalho);if(alvo)alvo.click();};});
document.addEventListener('keydown',e=>{if(e.key==='Escape')fecharMenu();});
function fmtMin1(v){return String(Math.round(v*10)/10).replace('.',',')+' min';}
// Relatório do dia: dia, quantidade de paradas, km do percurso, duração
// total, média de tempo e a duração de cada parada (real entre entregas).
function relatorioDia(r,duracoes){
 const entreguesEm=estado.paradas.filter(p=>p.entregueEm).map(p=>p.entregueEm);
 const duracaoTotal=duracoes.reduce((s,x)=>s+x,0);
 const media=duracoes.length?duracaoTotal/duracoes.length:null;
 const linhas=estado.paradas.map((p,i)=>`<tr>
   <td>${i+1}</td><td>${esc(p.enderecoBase||p.address)}</td>
   <td>${p.packages||1}</td>
   <td>${p.status==='entregue'?'✅':p.status==='falhou'?'✕':p.status==='devolvido'?'🏭':'⏳'}</td>
   <td>${p.entregueEm?new Date(p.entregueEm).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'—'}</td>
   <td>${p.duracaoMinReal!=null?fmtMin1(p.duracaoMinReal):(p.status==='entregue'?'1ª entrega':'—')}</td></tr>`).join('');
 return `<div class="relatorio-dia">
  <h3>🧾 Relatório do dia — ${esc(estado.data)}</h3>
  <div class="relatorio-resumo">
   <span>📅 Dia <strong>${esc(estado.data)}</strong></span>
   <span>📦 Paradas <strong>${r.done}/${r.totalStops}</strong> (${r.pending} faltam)</span>
   <span>🛣️ Distância do percurso <strong>${fmtDist(r.totalKm)}</strong> (percorreu ${fmtDist(r.doneKm)} · falta ${fmtDist(r.remainingKm)}${estado.percorridoGpsKm?' · GPS '+fmtDist(estado.percorridoGpsKm):''})</span>
   <span>⏱️ Duração total <strong>${duracoes.length?fmtMin1(duracaoTotal):'—'}</strong></span>
   <span>📊 Média de tempo <strong>${media!=null?fmtMin1(media)+' por entrega':'—'}</strong></span>
   ${entreguesEm.length>1?`<span>🕐 Da 1ª à última entrega <strong>${fmtMin1((Math.max(...entreguesEm)-Math.min(...entreguesEm))/60000)}</strong></span>`:''}
  </div>
  ${estado.paradas.length?`<div class="relatorio-tabela-caixa"><table class="relatorio-tabela">
   <thead><tr><th>#</th><th>Parada</th><th>Pac.</th><th>✓</th><th>Entregue</th><th>Duração</th></tr></thead>
   <tbody>${linhas}</tbody></table></div>
   <p class="muted">Duração = da entrega do pacote anterior até clicar na entrega do atual.</p>`
   :'<p class="muted">Nenhuma parada neste dia ainda.</p>'}
 </div>`;
}
function renderDashboard(r){
 const caixa=$('dashboardCards');if(!caixa)return;
 const entregues=estado.paradas.filter(p=>p.status==='entregue').length;
 const falhou=estado.paradas.filter(p=>p.status==='falhou').length;
 const devolvidos=estado.paradas.filter(p=>p.status==='devolvido').length;
 const coletas=estado.paradas.filter(p=>p.tipo==='coleta').length;
 const duracoes=estado.paradas.filter(p=>p.duracaoMinReal!=null).map(p=>p.duracaoMinReal);
 const carregados=estado.paradas.filter(p=>p.carregado).length;
 const semPonto=estado.paradas.filter(p=>!temPonto(p)).length;
 const custo=estado.cfg.combustivel&&estado.cfg.consumo?'R$ '+(r.totalKm/estado.cfg.consumo*estado.cfg.combustivel).toFixed(2).replace('.',','):'—';
 caixa.innerHTML=[
  ['📦 Paradas',r.done+' / '+r.totalStops],['⏳ Faltam',r.pending,'pendentes'],
  ['✅ Entregues',entregues,'entregues'],['✕ Não entregues',falhou,'nao-entregues'],['🏭 Devolvidos Galpão',devolvidos],
  ['🛣️ Distância total (est.)',fmtDist(r.totalKm)],
  ['✅ Já percorreu (est.)',fmtDist(r.doneKm)],
  ['🎯 Distância que falta',fmtDist(r.remainingKm)],
  ['🛰️ Distância pelo GPS',fmtDist(estado.percorridoGpsKm||0)],
  ['⏱️ Tempo que falta',RotaCore.fmtMin(r.remainMin)],
  ['🏁 Chegada estimada',r.pending?fmtChegada(r.eta):'—'],
  ['📦 Pacotes',r.packagesDone+' / '+r.packages],
  ['⏱️ Duração média/entrega',duracoes.length?String(Math.round(duracoes.reduce((s,x)=>s+x,0)/duracoes.length*10)/10).replace('.',',')+' min':'—'],
  ['⛽ Combustível (est.)',custo]
 ].map(([t,v,classe])=>`<div class="card${classe?' '+classe:''}"><span>${t}</span><b>${v}</b></div>`).join('');
 $('dashboardDetalhe').innerHTML=
  `<p>🚚 <strong>${r.totalStops-coletas}</strong> ${palavraPlural(r.totalStops-coletas,'entrega')} · 🔙 <strong>${coletas}</strong> ${palavraPlural(coletas,'coleta')} · 📦 <strong>${carregados}</strong> ${palavraPlural(carregados,'pacote')}/${palavraPlural(carregados,'parada')} ${palavraPlural(carregados,'carregado')}`+
  (semPonto?` · ⚠️ <strong>${semPonto}</strong> ${palavraPlural(semPonto,'parada')} sem ponto no mapa (use 🧭 Ações da rota → Localizar endereços sem ponto)`:' · ✅ todas as paradas com ponto no mapa')+`.</p>`+
  (duracoes.length?`<p>⏱️ <strong>Duração real entre entregas</strong> (da entrega anterior até clicar na atual): média de <strong>${String(Math.round(duracoes.reduce((s,x)=>s+x,0)/duracoes.length*10)/10).replace('.',',')} min</strong> em ${plural(duracoes.length,'entrega')}, total de <strong>${String(Math.round(duracoes.reduce((s,x)=>s+x,0)*10)/10).replace('.',',')} min</strong>.</p>`:'')+
  relatorioDia(r,duracoes)+
  `<p>🗂️ Rotas salvas ficam em <strong>⚙️ Configurações</strong>, no menu ☰. Relatórios: resumo no WhatsApp, CSV e impressão nos botões abaixo.</p>`+
  htmlHistorico();
}
// --- Organização dos pacotes em sacos (janela própria, com Sair) ---
let filtroOrganizacao='todos';
const sacosAbertos=new Set(); // sacos nascem fechados; + abre o detalhe
function renderOrganizacao(){
 const caixa=$('listaSacos');if(!caixa)return;
 const porSaco=Math.max(1,Math.min(100,+estado.paradasPorSaco||10));
 estado.paradasPorSaco=porSaco;
 const seletor=$('separacaoSacos'),campo=$('paradasPorSaco');
 if(seletor&&[...seletor.options].some(o=>+o.value===porSaco))seletor.value=String(porSaco);
 if(campo&&document.activeElement!==campo)campo.value=porSaco;
 const sacos=RotaCore.organizarSacos(estado.paradas,porSaco);
 const totalPacotes=estado.paradas.reduce((a,x)=>a+(+x.packages||1),0);
 const pendentes=estado.paradas.filter(x=>x.status==='pendente');
 const carregados=pendentes.filter(x=>x.carregado).length;
 const sacosVariados=sacos.filter(s=>s.ordensVariadas).length;
 $('organizacaoResumo').innerHTML=estado.paradas.length
  ?`🧺 <strong>${plural(sacos.length,'saco')}</strong> de até <strong>${porSaco} paradas</strong> · <strong>${estado.paradas.length} paradas</strong> · <strong>${totalPacotes} pacotes</strong>`
   +` · ✅ carregados <strong>${carregados}/${pendentes.length}</strong> paradas pendentes`
   +(estado.otimizadaEm?' · ✨ ordem otimizada':' · ⚠️ ordem atual — otimize antes de separar')
   +(sacosVariados?`<br>⚠️ <strong>${plural(sacosVariados,'saco')} com ordens do pacote variadas</strong> — confira a ordem e o ID de cada pacote antes de fechar o saco, para não colocar pacote em saco errado.`:'')
  :'Nenhum pacote ainda — importe a lista do dia primeiro.';
 caixa.innerHTML=sacos.map(saco=>{
  const itens=saco.itens.filter(item=>filtroOrganizacao==='todos'||item.parada.status==='pendente');
  if(!itens.length)return'';
  const pacotesVisiveis=itens.reduce((a,item)=>a+item.pacotes,0);
  const aberto=sacosAbertos.has(saco.numero);
  const faixa=(a,b)=>a===b?String(a):a+' a '+b;
  const ordens=saco.ordensPacote.map(n=>'#'+n).join(', ');
  const avisoOrdens=saco.ordensVariadas
   ?`<p class="saco-alerta" role="alert">⚠️ <strong>Ordens do pacote variadas neste saco:</strong> ${ordens}. Não separe só pelo número da ordem — confira a ordem e o ID de cada pacote para não colocar em saco errado.</p>`
   :saco.ordensPacote.length
    ?`<p class="saco-ordens-ok">✅ Ordens do pacote em sequência: ${ordens}.</p>`
    :`<p class="saco-alerta" role="alert">⚠️ <strong>Sem ordem do pacote na lista</strong> — confira pelo ID/endereço para não colocar em saco errado.</p>`;
  // Carregado EM LOTE por saco (18:32): Saco 1 tem o botao dele,
  // Saco 2 o dele, e assim sucessivamente — um toque marca todas as
  // paradas pendentes do saco; tocando de novo, desmarca o lote.
  const pendentesSaco=saco.itens.map(item=>item.parada).filter(x=>x.status==='pendente');
  const carregadasSaco=pendentesSaco.filter(x=>x.carregado).length;
  const sacoCarregado=pendentesSaco.length>0&&carregadasSaco===pendentesSaco.length;
  return `<article class="saco-card${aberto?' aberto':''}${sacoCarregado?' carregado':''}">
   <header class="saco-cab"><span class="saco-titulo"><span class="saco-num">🧺 Saco ${saco.numero} / Ordem ${faixa(saco.pacoteInicial,saco.pacoteFinal)} | Paradas ${faixa(saco.posicaoInicial,saco.posicaoFinal)}</span>
    <span class="saco-meta">${plural(saco.pacotes,'pacote')}${pendentesSaco.length?' · ✅ '+carregadasSaco+'/'+pendentesSaco.length+' paradas carregadas':''}${filtroOrganizacao==='pendente'?' · '+plural(pacotesVisiveis,'pendente')+' neste filtro':''}</span></span>
    <span class="saco-acoes">${pendentesSaco.length?`<button class="btn saco-lote${sacoCarregado?' feito':''}" data-saco-lote="${saco.numero}" aria-pressed="${sacoCarregado}">${sacoCarregado?'✅ Carregado':'🚚 Carregar saco'}</button>`:''}
    <button class="btn saco-alternar" data-saco-alternar="${saco.numero}" aria-expanded="${aberto}" aria-label="${aberto?'Fechar':'Abrir'} pacotes do Saco ${saco.numero}">${aberto?'−':'+'}</button></span></header>
   ${avisoOrdens}
   <ol class="saco-itens"${aberto?'':' hidden'}>${itens.map(item=>{
     const x=item.parada;
     const ordens=rotuloOrdemPacote(x),codigos=codigosParada(x);
     return `<li class="saco-item ${x.status}">
      <span class="num">${item.posicao}</span>
      <span class="saco-item-texto"><strong>${esc(x.enderecoBase||x.address)}</strong>
       <small>${esc([x.bairro,x.cidade].filter(Boolean).join(' - '))}${x.name?' · 👤 '+esc(x.name):''}</small>
       <small>📦 ${plural(item.pacotes,'pacote')} nesta parada${x.status!=='pendente'?' · '+rotuloStatus(x):''}</small>
       <span class="saco-pacotes">${pacotesDaParada(x).map(pacote=>
         `<span class="saco-pacote-card"><strong>📦 Pacote ${pacote.indice} de ${pacote.total}</strong>`
         +`<small>Ordem do pacote: ${pacote.sequence!=null?'#'+pacote.sequence:'—'} · ID: ${pacote.code?esc(pacote.code):'sem código na lista'}</small></span>`).join('')}</span></span>
      ${x.status==='pendente'
        ?`<button class="btn saco-carregado${x.carregado?' feito':''}" data-saco-carregado="${x.id}">${x.carregado?'✅ Carregado':'🚚 Carregar'}</button>`
        :''}
     </li>`;}).join('')}</ol>
  </article>`;}).join('')||'<p class="muted">Nenhum pacote neste filtro.</p>';
}
function abrirOrganizacao(){
 if(!estado.paradas.length){toast('Importe a lista do dia primeiro para organizar os sacos.');return;}
 sacosAbertos.clear(); // toda abertura: sacos fechados, + detalha
 armarHistorico();
 renderOrganizacao();
 $('organizacaoPacotes').classList.remove('oculto');
 document.body.classList.add('organizacao-aberta');
 $('organizacaoPacotes').scrollTop=0;
}
function fecharOrganizacao(){
 $('organizacaoPacotes').classList.add('oculto');
 document.body.classList.remove('organizacao-aberta');
 abrirVista('inicio');
}
$('btnOrganizacao').onclick=abrirOrganizacao;
$('btnSairOrganizacao').onclick=fecharOrganizacao;
$('btnSairOrganizacaoFim').onclick=fecharOrganizacao;
$('separacaoSacos').onchange=e=>{estado.paradasPorSaco=+e.target.value||10;sacosAbertos.clear();render();};
$('paradasPorSaco').onchange=e=>{
 const v=Math.max(1,Math.min(100,Math.floor(+e.target.value)||10));
 estado.paradasPorSaco=v;sacosAbertos.clear();render();toast('🧺 Separação: de '+v+' em '+v+' paradas por saco.');};
$('filtroOrganizacao').addEventListener('click',e=>{
 const btn=e.target.closest('[data-filtro-organizacao]');if(!btn)return;
 filtroOrganizacao=btn.dataset.filtroOrganizacao;
 document.querySelectorAll('[data-filtro-organizacao]').forEach(x=>x.classList.toggle('ativa',x===btn));
 renderOrganizacao();});
$('listaSacos').addEventListener('click',e=>{
 const alternar=e.target.closest('[data-saco-alternar]');
 if(alternar){const n=+alternar.dataset.sacoAlternar;
  if(sacosAbertos.has(n))sacosAbertos.delete(n);else sacosAbertos.add(n);
  renderOrganizacao();return;}
 const lote=e.target.closest('[data-saco-lote]');
 if(lote){const n=+lote.dataset.sacoLote;
  const saco=RotaCore.organizarSacos(estado.paradas,estado.paradasPorSaco||10)
   .find(s=>s.numero===n);if(!saco)return;
  const pendentes=saco.itens.map(item=>item.parada).filter(x=>x.status==='pendente');
  const alvo=!pendentes.every(x=>x.carregado);
  pendentes.forEach(x=>{x.carregado=alvo;});
  render();toast(alvo?'🧺 Saco '+n+' carregado em lote: '+plural(pendentes.length,'parada')+'.'
   :'🧺 Saco '+n+' desmarcado em lote.');return;}
 const btn=e.target.closest('[data-saco-carregado]');if(!btn)return;
 const parada=estado.paradas.find(x=>x.id===btn.dataset.sacoCarregado);if(!parada)return;
 parada.carregado=!parada.carregado;render();});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('organizacaoPacotes').classList.contains('oculto'))fecharOrganizacao();});

// Informações da rota de hoje nascem fechadas; a setinha (igual a do
// card do perfil) aponta para baixo fechada e para cima aberta.
$('btnAlternarRotaHoje').onclick=()=>{
 const detalhes=$('rotaHojeDetalhes'),abrir=detalhes.hidden;
 detalhes.hidden=!abrir;
 const btn=$('btnAlternarRotaHoje');
 btn.setAttribute('aria-expanded',String(abrir));
 const rotulo=(abrir?'Recolher':'Expandir')+' informações da rota de hoje';
 btn.setAttribute('aria-label',rotulo);btn.title=rotulo;
};
$('btnInicioImportar').onclick=()=>{abrirVista('adicionar','📋 Montar a rota');
 setTimeout(()=>$('zonaUpload').scrollIntoView({behavior:'smooth',block:'center'}),80);};
$('btnInicioAdicionar').onclick=()=>{abrirVista('adicionar','📋 Montar a rota');
 setTimeout(()=>{$('manualCard').scrollIntoView({behavior:'smooth',block:'start'});
  $('fEndereco').focus();},120);};
$('btnInicioAjustes').onclick=()=>{$('ajustesDetalhes').open=true;abrirVista('ajustes','⚙️ Configurações');};
$('btnMenuGpsPadrao').onclick=()=>{$('ajustesDetalhes').open=true;abrirVista('ajustes','🧭 GPS padrão');
 setTimeout(()=>{$('cfgGpsPadrao').scrollIntoView({behavior:'smooth',block:'center'});$('cfgGpsPadrao').focus();},120);};
// Nova rota: nome nasce com o dia dela (hoje), editavel se quiser
// trocar — nunca com a data da rota anterior.
$('btnNovaRota').onclick=()=>{
 fecharMenu();
 $('novaRotaNome').value=nomeNovaRotaDoDia(hoje(),true);
 $('novaRotaTempo').value=estado.cfg.paradaMin??2;
 $('novaRotaAviso').textContent=estado.paradas.length
  ?'A rota atual ('+plural(estado.paradas.length,'parada')+') vai para os relatórios e a página inicial fica livre para a nova rota.'
  :'O nome da rota é o dia dela — segunda do dia vira V2, terceira V3. Pode trocar se quiser.';
 $('novaRotaDialogo').classList.remove('oculto');
 setTimeout(()=>$('novaRotaNome').focus(),60);
};
$('btnCancelarNovaRota').onclick=()=>$('novaRotaDialogo').classList.add('oculto');
$('btnConfirmarNovaRota').onclick=()=>{
 const nome=$('novaRotaNome').value.trim()||hoje();
 const tempo=Math.max(0,Math.min(60,parseInt($('novaRotaTempo').value,10)||0));
 $('novaRotaDialogo').classList.add('oculto');
 if(estado.paradas.length)arquivarRotaAtual('encerrada');
 estado.nomeRota=analisarNomeRota(nome)?nomeNovaRotaDoDia(hoje(),false):nome;
 estado.cfg.paradaMin=tempo;estado.data=hoje();
 render();abrirVista('inicio');
 toast('🆕 '+tituloRota(estado.data,estado.nomeRota)+' pronta — importe a lista ou insira as paradas. Tempo nas paradas: '+tempo+' min.');
};
function papelTexto(papel){return papel==='admin'?'🛠️ Administrador':'🚚 Motorista';}
function renderUsuarios(){
 const caixa=$('listaUsuarios');if(!caixa)return;
 if(firebaseAtivo){renderUsuariosFirebase(caixa);return;}
 caixa.innerHTML=bancoUsuarios.usuarios.map(u=>{
  const dados=bancoUsuarios.dados[u.id]||padrao();
  const atual=u.id===bancoUsuarios.atualId;
  return `<div class="usuario-card${atual?' atual':''}">
   <span class="usuario-foto">${esc(iniciais(u.nome))}</span>
   <span class="usuario-info"><strong>${esc(u.nome)}${atual?' · atual':''}</strong>
   <small>${papelTexto(u.papel)} · ${plural(dados.paradas.length,'parada')} hoje${u.pinHash?' · 🔒 Senha ativa':' · ⚠️ Sem senha'}</small></span>
   <span class="usuario-acoes">
    ${atual?'':`<button class="btn primario" data-usuario-acao="entrar" data-usuario-id="${u.id}">Entrar</button>`}
    ${usuarioAtual().papel==='admin'?`<button class="btn" data-usuario-acao="editar" data-usuario-id="${u.id}">Editar</button>`:''}
    ${(usuarioAtual().papel==='admin'||atual)?`<button class="btn" data-usuario-acao="pin" data-usuario-id="${u.id}">${u.pinHash?'Trocar senha':'Definir senha'}</button>`:''}
    ${usuarioAtual().papel==='admin'?`<button class="btn perigo" data-usuario-acao="excluir" data-usuario-id="${u.id}">Excluir</button>`:''}
   </span></div>`;}).join('');
 const admin=usuarioAtual().papel==='admin';
 $('novoUsuarioDetalhes').classList.toggle('oculto',!admin);
 $('btnExportarUsuario').classList.toggle('oculto',!admin);
 const rotuloImportar=document.querySelector('label:has(#importarUsuarioArquivo)');if(rotuloImportar)rotuloImportar.classList.toggle('oculto',!admin);
}
async function carregarUsuariosFirebase(){
 const [lista,sessoes]=await Promise.all([LevRotaFirebase.listarUsuarios(),
  LevRotaFirebase.listarSessoes().catch(()=>({}))]);
 usuariosFirebase=lista;sessoesFirebase=sessoes;}
function dataBR(d){return d?d.toLocaleDateString('pt-BR'):'—';}
// Selo a direita do nome no topo: Acesso: 1/30 dias, subindo dia a dia
// dentro do prazo contratado; completou o total, acabou (bloqueia).
function textoAcessoTopo(u){
 const info=LevRotaFirebase.assinaturaInfo(u);
 if(info.situacao==='isento')return 'Acesso: isento';
 if(info.situacao==='analise')return 'Acesso: em análise';
 if(info.situacao==='bloqueado')return 'Acesso: bloqueado';
 if(info.situacao==='sem-vencimento')return 'Acesso: sem vencimento';
 if(info.diaAtual&&info.diasTotal){
  const base='Acesso: '+info.diaAtual+'/'+info.diasTotal+' dias';
  if(info.situacao==='vencida'||info.situacao==='teste-vencido')return base+' · acabou';
  if(info.diaAtual>=info.diasTotal)return base+' · último dia';
  return base;}
 return '';}
function textoAssinatura(u,paraAdmin){
 const info=LevRotaFirebase.assinaturaInfo(u);
 if(info.situacao==='isento')return '💳 Isento de mensalidade';
 if(info.situacao==='analise')return '⏳ Em análise'+(paraAdmin?(info.testeUsado?' · teste já usado':' · teste de 3 dias disponível'):'');
 if(info.situacao==='bloqueado')return '🔒 Bloqueado pelo administrador';
 if(info.situacao==='teste')return paraAdmin?'🧪 Em teste até '+dataBR(info.ate)+' ('+plural(info.diasRestantes,'dia')+')':'✅ Acesso liberado até '+dataBR(info.ate)+' ('+plural(info.diasRestantes,'dia')+')';
 if(info.situacao==='teste-vencido')return paraAdmin?'🧪 Teste de 3 dias acabou em '+dataBR(info.ate)+' · aguardando pagamento':'💳 Aguardando pagamento · acesso acabou em '+dataBR(info.ate);
 if(info.situacao==='sem-vencimento')return '💳 Liberado · sem vencimento definido (vire pago para iniciar os 30 dias)';
 if(info.situacao==='vencida')return '💳 Aguardando pagamento · mensalidade venceu em '+dataBR(info.ate)+' · '+precoTextoAtual()+'/mês';
 return '✅ Pago até '+dataBR(info.ate)+' ('+plural(info.diasRestantes,'dia')+')';}
function historicoPagamentosHTML(u){
 const historico=LevRotaFirebase.historicoPagamentos(u);
 if(u.papel==='administrador')return '';
 if(!historico.length)return '<details class="historico-pagamentos"><summary>🧾 Histórico de pagamentos</summary><p class="muted">Nenhum pagamento registrado ainda.</p></details>';
 return '<details class="historico-pagamentos"><summary>🧾 Histórico de pagamentos ('+historico.length+')</summary><ul>'
  +historico.map(item=>'<li>Virou pago em <strong>'+dataBR(item.pagoEm)+'</strong> · válido até '+dataBR(item.ate)+' · R$ '+item.valor.toFixed(2).replace('.',',')+'</li>').join('')
  +'</ul></details>';}
function renderUsuariosFirebase(caixa){
 const admin=perfilFirebase&&perfilFirebase.papel==='administrador'&&perfilFirebase.liberado;
 $('usuariosExplicacao').textContent=admin
  ?'Cadastro novo nasce em análise: habilite o teste de 3 dias ou, ao receber o pagamento (Pix manual), toque em Virar pago e escolha o prazo que a pessoa pagou, de 1 mês até 1 ano — a contagem começa no dia em que você alterar para pago e fica no histórico de pagamentos. Acabou o teste ou venceu a mensalidade, o acesso bloqueia até a pessoa pagar e você virar pago de novo. Bloquear corta o acesso de longe. Cada usuário tem limite de logins simultâneos (padrão 1; aumente em 🔢 Limite de logins se ele comprar mais acessos) — passar do limite derruba o login mais antigo. A rota de cada um continua neste aparelho.'
    :'Acesso com e-mail e senha, liberado pelo administrador. Com o pagamento em dia, o acesso continua liberado; vencido, fale com o administrador no WhatsApp para renovar. Limite de logins simultâneos definido pelo administrador (padrão 1 aparelho por vez). A sua rota continua neste aparelho.';
 $('novoUsuarioDetalhes').classList.add('oculto');
 $('btnExportarUsuario').classList.add('oculto');
 const rotuloImportar=document.querySelector('label:has(#importarUsuarioArquivo)');
 if(rotuloImportar)rotuloImportar.classList.add('oculto');
 if(!admin){
  $('usuariosAdmin').classList.add('oculto');
  caixa.innerHTML=perfilFirebase?`<div class="usuario-card atual">
   <span class="usuario-foto">${esc(iniciais(nomeExibicao(perfilFirebase.nome,perfilFirebase.email)))}</span>
   <span class="usuario-info"><strong>${esc(nomeExibicao(perfilFirebase.nome,perfilFirebase.email))} · atual</strong>
   <small>🚚 Motorista · ${esc(perfilFirebase.email||'')} · ${esc(textoAssinatura(perfilFirebase))}</small></span></div>`:'';
  return;}
 if(!usuariosFirebase.length&&!carregandoUsuariosFirebase){
  carregandoUsuariosFirebase=true;
  carregarUsuariosFirebase().then(()=>renderUsuarios())
   .catch(e=>toast('👥 '+LevRotaFirebase.mensagemErro(e)))
   .finally(()=>{carregandoUsuariosFirebase=false;});}
 $('usuariosAdmin').classList.remove('oculto');
 const situacaoU=u=>LevRotaFirebase.assinaturaInfo(u).situacao;
 const emAnalise=usuariosFirebase.filter(u=>situacaoU(u)==='analise').length;
 const emTeste=usuariosFirebase.filter(u=>situacaoU(u)==='teste').length;
 const vencidas=usuariosFirebase.filter(u=>['vencida','teste-vencido'].includes(situacaoU(u))).length;
 const pagantes=usuariosFirebase.filter(u=>situacaoU(u)==='pago').length;
 $('usuariosCards').innerHTML=[
  ['👥 Usuários',usuariosFirebase.length],['⏳ Em análise',emAnalise],
  ['🧪 Em teste',emTeste],['✅ Pagos',pagantes],
  ['💳 Aguardando pagamento',vencidas],
  ['🛠️ Administradores',usuariosFirebase.filter(u=>u.papel==='administrador').length]
 ].map(([titulo,valor])=>`<div class="card"><span>${titulo}</span><b>${valor}</b></div>`).join('');
 const pv=$('painelValores');
 if(pv){pv.innerHTML='<div class="valores-grade">'
  +'<div class="valor-destaque"><span>💳 Mensalidade</span><b>'+precoTextoAtual()+'<small>/mês</small></b><small>por motorista · administrador isento</small></div>'
  +'<div class="valor-destaque"><span>💰 Receita mensal</span><b>R$ '+(pagantes*LevRotaFirebase.precoMensalidade).toFixed(2).replace('.',',')+'</b><small>'+plural(pagantes,'assinatura')+' '+palavraPlural(pagantes,'ativa')+'</small></div>'
  +'</div>'
  +'<button class="btn primario btn-editar-mensalidade" type="button">✏️ Editar mensalidade</button>'
  +'<details class="info-i"><summary aria-label="Como funciona a mensalidade">ⓘ Como funciona</summary><p>Teste de 3 dias habilitado pelo administrador na análise; depois, só com pagamento. Ao receber (Pix manual), toque em Virar pago no card do usuário e escolha o prazo pago, de 1 mês até 1 ano: a contagem começa no dia da alteração e o pagamento fica no histórico. Editar a mensalidade muda o preço para todos (login, 💰 Valores e próximos pagamentos); quem já pagou mantém o valor do histórico.</p></details>';
  const btnEditar=pv.querySelector('.btn-editar-mensalidade');
  if(btnEditar)btnEditar.onclick=async()=>{
   const atual=LevRotaFirebase.precoMensalidade.toFixed(2).replace('.',',');
   const resposta=prompt('Nova mensalidade por motorista (R$):',atual);
   if(resposta===null)return;
   const limpo=String(resposta).replace(/[^0-9,.]/g,'');
   const valor=Number(limpo.includes(',')?limpo.replace(/\./g,'').replace(',','.'):limpo);
   if(!(valor>0)||valor>1000){toast('💳 Valor inválido — digite como 39,90.');return;}
   if(!confirm('Mudar a mensalidade de '+precoTextoAtual()+' para R$ '+valor.toFixed(2).replace('.',',')+'/mês para todos?'))return;
   try{await LevRotaFirebase.salvarPrecoMensalidade(valor);
    atualizarPrecoValoresLogin();renderUsuarios();
    toast('💳 Mensalidade atualizada para '+precoTextoAtual()+'/mês.');}
   catch(e){toast('💳 '+LevRotaFirebase.mensagemErro(e)+' Se as regras novas ainda não foram publicadas no Firestore, publique firestore.rules uma vez.');}};}
 const buscaU=($('buscaUsuario').value||'').trim().toLowerCase();
 const visiveis=usuariosFirebase
  .filter(u=>filtroUsuariosFirebase==='todos'
    ||(filtroUsuariosFirebase==='analise'&&situacaoU(u)==='analise')
    ||(filtroUsuariosFirebase==='teste'&&situacaoU(u)==='teste')
    ||(filtroUsuariosFirebase==='pago'&&situacaoU(u)==='pago')
    ||(filtroUsuariosFirebase==='vencidas'&&['vencida','teste-vencido'].includes(situacaoU(u)))
    ||(filtroUsuariosFirebase==='administradores'&&u.papel==='administrador'))
  .filter(u=>!buscaU||String(u.nome||'').toLowerCase().includes(buscaU)||String(u.email||'').toLowerCase().includes(buscaU))
  .sort((x,y)=>{const peso=u=>{const st=situacaoU(u);return st==='analise'?0:(['vencida','teste-vencido'].includes(st)?1:(st==='teste'?2:3));};
   return peso(x)-peso(y);});
 caixa.innerHTML=usuariosFirebase.length?(visiveis.length?visiveis.map(u=>{
  const atual=perfilFirebase&&u.uid===perfilFirebase.uid;
  const situacao=textoAssinatura(u,admin);
  const sessoesU=sessoesFirebase[u.uid]||[];
  const limiteU=LevRotaFirebase.limiteSessoes(u);
  const logadosU=sessoesU.filter(x=>atual||(x.vistoEm&&x.vistoEm.toDate&&Date.now()-x.vistoEm.toDate().getTime()<15*60*1000)).length;
  return `<div class="usuario-card${atual?' atual':''}">
   <span class="usuario-foto">${esc(iniciais(nomeExibicao(u.nome,u.email)))}</span>
   <span class="usuario-info"><strong>${esc(nomeExibicao(u.nome,u.email))}${atual?' · atual':''}</strong>
   <small>${u.papel==='administrador'?'🛠️ Administrador':'🚚 Motorista'} · ${esc(u.email||'')} · ${situacao} · ${logadosU?'📱 Logado agora em '+plural(logadosU,'aparelho'):'⚪ Sem login agora'} · 🔢 Limite: ${plural(limiteU,'login')} ${palavraPlural(limiteU,'simultâneo')}</small></span>
   ${historicoPagamentosHTML(u)}
   <span class="usuario-acoes">
    ${u.papel!=='administrador'&&situacaoU(u)==='analise'&&!LevRotaFirebase.assinaturaInfo(u).testeUsado
      ?`<button class="btn" data-firebase-acao="teste" data-firebase-id="${u.uid}">🧪 Habilitar teste de 3 dias</button>`:''}
    ${u.papel!=='administrador'
      ?`<button class="btn primario" data-firebase-acao="pago" data-firebase-id="${u.uid}">✅ Virar pago</button>`:''}
    ${u.liberado&&!atual?`<button class="btn perigo" data-firebase-acao="bloquear" data-firebase-id="${u.uid}">Bloquear</button>`:''}
    ${u.papel!=='administrador'?`<button class="btn" data-firebase-acao="vencimento" data-firebase-id="${u.uid}">📅 Vencimento</button>`:''}
    ${atual?'':`<button class="btn" data-firebase-acao="papel" data-firebase-id="${u.uid}">${u.papel==='administrador'?'Virar motorista':'Virar administrador'}</button>`}
    <button class="btn" data-firebase-acao="renomear" data-firebase-id="${u.uid}">✏️ Nome</button>
    <button class="btn" data-firebase-acao="senha" data-firebase-id="${u.uid}">🔑 Redefinir senha</button>
    <button class="btn" data-firebase-acao="limite" data-firebase-id="${u.uid}">🔢 Limite de logins: ${limiteU}</button>
    ${sessoesU.length&&!atual?`<button class="btn" data-firebase-acao="sessao" data-firebase-id="${u.uid}">📱 Encerrar sessão</button>`:''}
    ${atual?'':`<button class="btn perigo" data-firebase-acao="excluir" data-firebase-id="${u.uid}">🗑️ Excluir</button>`}
   </span></div>`;}).join('')
  :'<p class="muted">Nenhum usuário neste filtro/busca.</p>')
  :'<p class="muted">Carregando usuários…</p>';
}
async function acaoUsuarioFirebase(btn){
 const u=usuariosFirebase.find(x=>x.uid===btn.dataset.firebaseId);if(!u)return;
 const acao=btn.dataset.firebaseAcao;
 if(perfilFirebase&&u.uid===perfilFirebase.uid&&['bloquear','papel','excluir'].includes(acao)){
  toast('🔒 Você não bloqueia, exclui nem muda o próprio papel.');return;}
 try{
  if(acao==='teste'){
   if(!confirm('Habilitar o teste de 3 dias para '+(u.nome||u.email)+'? Depois do teste, o acesso continua só com o pagamento.'))return;
   const ate=await LevRotaFirebase.habilitarTeste(u.uid);
   toast('🧪 '+(u.nome||u.email)+' em teste até '+dataBR(ate)+'.');}
  else if(acao==='pago'){
   const resposta=prompt('Quantos meses '+(u.nome||u.email)+' pagou? De 1 a 12 meses (1 mês = 30 dias, '+precoTextoAtual()+'; 12 meses = 1 ano, R$ '+(12*LevRotaFirebase.precoMensalidade).toFixed(2).replace('.',',')+'). A contagem começa hoje.','1');
   if(resposta==null)return;
   const meses=Math.floor(Number(String(resposta).replace(',','.')));
   if(!Number.isFinite(meses)||meses<1||meses>12){toast('✅ Prazo precisa ser de 1 a 12 meses.');return;}
   const valor=(meses*LevRotaFirebase.precoMensalidade).toFixed(2).replace('.',',');
   const atePrevista=new Date(Date.now()+meses*30*86400000);
   if(!confirm('Virar pago: '+(u.nome||u.email)+' pagou '+mesesTexto(meses)+' (R$ '+valor+'), válido até '+dataBR(atePrevista)+'? O pagamento fica no histórico.'))return;
   const ate=await LevRotaFirebase.marcarPago(u.uid,u,meses);
   toast('✅ '+(u.nome||u.email)+' pago por '+mesesTexto(meses)+', até '+dataBR(ate)+'.');}
  else if(acao==='vencimento'){
   const info=LevRotaFirebase.assinaturaInfo(u);
   const resposta=prompt('Vencimento da mensalidade de '+(u.nome||u.email)+' (DD/MM/AAAA):',info.ate?dataBR(info.ate):'');
   if(resposta==null)return;
   const m=resposta.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
   const data=m?new Date(+m[3],+m[2]-1,+m[1],23,59,59):null;
   if(!data||isNaN(data.getTime())||data.getDate()!==+m[1]){toast('📅 Data inválida — use DD/MM/AAAA.');return;}
   await LevRotaFirebase.definirVencimento(u.uid,data);
   toast('📅 Vencimento de '+(u.nome||u.email)+' ajustado para '+dataBR(data)+'.');}
  else if(acao==='bloquear'){if(!confirm('Bloquear '+(u.nome||u.email)+'? O acesso dele corta na hora.'))return;
   await LevRotaFirebase.atualizarUsuario(u.uid,{liberado:false});
   await LevRotaFirebase.encerrarSessaoUsuario(u.uid).catch(()=>{});
   toast('🔒 '+(u.nome||u.email)+' bloqueado.');}
  else if(acao==='papel'){const papel=u.papel==='administrador'?'motorista':'administrador';
   await LevRotaFirebase.atualizarUsuario(u.uid,{papel});
   toast('👤 '+(u.nome||u.email)+' agora é '+(papel==='administrador'?'administrador':'motorista')+'.');}
  else if(acao==='renomear'){const nome=prompt('Nome do usuário:',nomeValido(u.nome,u.email));
   if(nome==null||!nome.trim())return;
   if(!nomeValido(nome,u.email)){toast('✏️ Digite o nome da pessoa, não o e-mail.');return;}
   await LevRotaFirebase.atualizarUsuario(u.uid,{nome:nome.trim()});
   if(perfilFirebase&&u.uid===perfilFirebase.uid){perfilFirebase.nome=nome.trim();
    const local=usuarioAtual();if(local)local.nome=nome.trim();render();}
   toast('✏️ Nome atualizado.');}
  else if(acao==='senha'){if(!u.email){toast('👥 Usuário sem e-mail no perfil.');return;}
   btn.disabled=true;
   try{const envio=await LevRotaFirebase.recuperarSenha(u.email);
    toast(envio&&envio.jaEnviado
     ?'🔑 Link já enviado para '+(u.nome||u.email)+' — use o e-mail mais recente; pedir outro invalida o anterior.'
     :'🔑 E-mail de redefinição enviado para '+(u.nome||u.email)+'. O link é único: use o e-mail mais recente, sem pedir outro.');}
   finally{btn.disabled=false;}}
  else if(acao==='limite'){
   const atualLimite=LevRotaFirebase.limiteSessoes(u);
   const resposta=prompt('Quantos logins simultâneos '+(u.nome||u.email)+' pode ter? Padrão 1; aumente se ele comprou mais acessos (1 a 20).',String(atualLimite));
   if(resposta==null)return;
   const limite=Math.floor(Number(resposta));
   if(!Number.isFinite(limite)||limite<1||limite>20){toast('🔢 Limite precisa ser um número de 1 a 20.');return;}
   await LevRotaFirebase.atualizarUsuario(u.uid,{limiteSessoes:limite});
   const derrubados=await LevRotaFirebase.encerrarExcessoSessoes(u.uid,limite).catch(()=>0);
   toast('🔢 '+(u.nome||u.email)+': limite de '+plural(limite,'login')+' '+palavraPlural(limite,'simultâneo')+(derrubados?'; '+plural(derrubados,'login')+' mais '+palavraPlural(derrubados,'antigo')+' '+palavraPlural(derrubados,'encerrado'):'')+'.');}
  else if(acao==='sessao'){
   if(!confirm('Encerrar a sessão de '+(u.nome||u.email)+'? Ele sai do aparelho onde está logado.'))return;
   await LevRotaFirebase.encerrarSessaoUsuario(u.uid);
   toast('📱 Sessão de '+(u.nome||u.email)+' encerrada.');}
  else if(acao==='excluir'){
   if(!confirm('Excluir o perfil de '+(u.nome||u.email)+'? Ele perde o acesso e o histórico de pagamentos, e se entrar de novo nasce em análise.'))return;
   await LevRotaFirebase.excluirUsuario(u.uid);
   await LevRotaFirebase.encerrarSessaoUsuario(u.uid).catch(()=>{});
   toast('🗑️ Perfil excluído.');}
  await carregarUsuariosFirebase();renderUsuarios();
 }catch(e){toast('👥 '+LevRotaFirebase.mensagemErro(e));}
}
$('buscaUsuario').addEventListener('input',()=>renderUsuarios());
$('filtroUsuarios').addEventListener('click',e=>{
 const btn=e.target.closest('[data-filtro-usuario]');if(!btn)return;
 filtroUsuariosFirebase=btn.dataset.filtroUsuario;
 document.querySelectorAll('[data-filtro-usuario]').forEach(x=>x.classList.toggle('ativa',x===btn));
 renderUsuarios();});
$('btnAtualizarUsuarios').onclick=async()=>{
 try{await carregarUsuariosFirebase();renderUsuarios();
  toast('👥 Lista de usuários atualizada.');}
 catch(e){toast('👥 '+LevRotaFirebase.mensagemErro(e));}};
function pararSessaoUnica(){if(pararObservarSessao){pararObservarSessao();pararObservarSessao=null;}
 clearInterval(batimentoSessao);batimentoSessao=null;}
async function derrubarSessaoAnterior(){
 pararSessaoUnica();sessaoFirebaseId=null;perfilFirebase=null;usuariosFirebase=[];sessoesFirebase={};
 avisoSessaoEncerrada='📱 Sessão encerrada: o limite de logins simultâneos deste usuário foi atingido em outro aparelho (ou o administrador encerrou). Este aparelho foi desconectado.';
 sessionStorage.removeItem(CHAVE_SESSAO);
 document.body.classList.add('bloqueado');concluirVerificacaoAcesso();prepararBloqueio();esconderSenhas();
 try{await LevRotaFirebase.sair();}catch(_){}
 erroLogin(avisoSessaoEncerrada);}
async function ativarSessaoUnica(user,perfil){
 pararSessaoUnica();avisoSessaoEncerrada='';
 const limite=LevRotaFirebase.limiteSessoes(perfil);
 sessaoFirebaseId=await LevRotaFirebase.reivindicarSessao(user,limite);
 const minha=sessaoFirebaseId;
 pararObservarSessao=await LevRotaFirebase.observarSessao(user.uid,minha,sessao=>{
  // Passou do limite em outro aparelho (ou o administrador encerrou):
  // a sessão deste aparelho some e ele sai na hora.
  if(sessaoFirebaseId===minha&&!sessao)derrubarSessaoAnterior();});
 batimentoSessao=setInterval(()=>{if(sessaoFirebaseId===minha)
  LevRotaFirebase.tocarSessao(user.uid,minha).catch(()=>{});},60000);}
async function garantirNomePerfil(user,perfil){
 if(nomeValido(perfil.nome,perfil.email||user.email)||nomeValido(user.displayName,perfil.email||user.email))return perfil;
 const chave='levRota.nomePedido.'+user.uid;
 try{if(sessionStorage.getItem(chave))return perfil;sessionStorage.setItem(chave,'1');}catch(_){}
 const nome=prompt('Como você quer aparecer no LevRota? Digite seu nome:','');
 if(nome&&nomeValido(nome,perfil.email||user.email)){
  try{await LevRotaFirebase.atualizarUsuario(user.uid,{nome:nome.trim()});perfil.nome=nome.trim();}
  catch(e){toast('👤 '+LevRotaFirebase.mensagemErro(e));}}
 return perfil;}
function aplicarUsuarioFirebase(user,perfil){
 perfilFirebase=perfil;
 const id='firebase:'+user.uid;
 let local=bancoUsuarios.usuarios.find(u=>u.id===id);
 if(!local){
  // Primeiro login neste aparelho: se só havia um usuário local, a rota
  // dele acompanha a conta (é o aparelho do dono); com vários, nasce limpa.
  const unico=bancoUsuarios.usuarios.length===1?bancoUsuarios.usuarios[0]:null;
  local={id,nome:nomeExibicao(perfil.nome,perfil.email||user.email,user.displayName||(unico&&unico.nome)),
   papel:perfil.papel==='administrador'?'admin':'motorista',
   pinHash:'firebase-auth',email:perfil.email||user.email,criadoEm:new Date().toISOString()};
  bancoUsuarios.usuarios.push(local);
  bancoUsuarios.dados[id]=unico?bancoUsuarios.dados[unico.id]:padrao();
 }else{
  local.nome=nomeExibicao(perfil.nome,perfil.email||user.email,user.displayName||local.nome);
  local.papel=perfil.papel==='administrador'?'admin':'motorista';
  local.email=perfil.email||user.email;local.pinHash='firebase-auth';
 }
 bancoUsuarios.atualId=id;estado=bancoUsuarios.dados[id];
 // Ponte da particularidade: partida padrao do perfil no Firebase
 // manda (qualquer aparelho); sem ela la e com uma neste aparelho,
 // sobe a daqui uma vez. Rota em andamento nao troca a partida no meio.
 const padraoNuvem=perfil.partidaPadrao;
 if(padraoNuvem&&typeof padraoNuvem.lat==='number'&&typeof padraoNuvem.lng==='number'){
   estado.partidaPadrao={label:padraoNuvem.label||'',lat:padraoNuvem.lat,lng:padraoNuvem.lng};
   if(!estado.paradas.length)estado.partida={...estado.partidaPadrao};
 }else if(estado.partidaPadrao){
   LevRotaFirebase.salvarPartidaPadrao(user.uid,estado.partidaPadrao).catch(()=>{});
 }
 render();renderRotasSalvas();abrirSessao();
}
async function pedirPin(usuario){
 if(!usuario.pinHash)return true;
 const pin=prompt('Digite a senha de '+usuario.nome+':');
 if(pin===null)return false;
 if(!await senhaConfere(usuario,pin)){registrarFalhaLogin();toast('🔒 Senha incorreta.');return false;}
 return true;
}
async function entrarUsuario(id){
 const usuario=bancoUsuarios.usuarios.find(u=>u.id===id);if(!usuario)return;
 if(id===bancoUsuarios.atualId)return;
 salvar();
 if(!await pedirPin(usuario))return;
 bancoUsuarios.atualId=id;estado=bancoUsuarios.dados[id];render();renderRotasSalvas();abrirSessao();
 toast('👤 Usuário atual: '+usuario.nome+'.');
 abrirVista('inicio');
}
// Setinha do perfil abre e fecha a configuracao, sem precisar do X (19:14).
$('btnUsuarioAtual').onclick=()=>document.body.dataset.vista==='usuarios'
 ?abrirVista('inicio'):abrirVista('usuarios','👥 Usuários');
$('btnFecharUsuarios').onclick=()=>abrirVista('inicio');
$('listaUsuarios').onclick=async e=>{
 const btnFirebase=e.target.closest('[data-firebase-acao]');
 if(btnFirebase){await acaoUsuarioFirebase(btnFirebase);return;}
 const btn=e.target.closest('[data-usuario-acao]');if(!btn)return;
 const usuario=bancoUsuarios.usuarios.find(u=>u.id===btn.dataset.usuarioId);if(!usuario)return;
 const acao=btn.dataset.usuarioAcao;
 if(acao!=='entrar'&&usuarioAtual().papel!=='admin'&&!(acao==='pin'&&usuario.id===bancoUsuarios.atualId)){
  toast('🔒 Só o administrador gerencia usuários.');return;}
 if(acao==='entrar'){await entrarUsuario(usuario.id);return;}
 if(acao==='editar'){
  const nome=(prompt('Nome do usuário:',usuario.nome)||'').trim();if(!nome)return;
  const papel=confirm('Este usuário é administrador? OK = Administrador · Cancelar = Motorista')?'admin':'motorista';
  usuario.nome=nome;usuario.papel=papel;render();toast('👤 Usuário atualizado.');return;}
 if(acao==='pin'){
  if(usuario.id===bancoUsuarios.atualId&&usuario.pinHash&&!await pedirPin(usuario))return;
  const pin=prompt('Nova senha de '+usuario.nome+' (mínimo 6 caracteres):','')||'';
  if(!senhaValida(pin)){toast('Senha precisa ter de 6 a 32 caracteres.');return;}
  usuario.pinHash=await hashPin(pin);render();toast('🔒 Senha atualizada.');return;}
 if(acao==='excluir'){
  if(bancoUsuarios.usuarios.length===1){toast('Precisa ficar pelo menos um usuário.');return;}
  if(!confirm('Excluir '+usuario.nome+' e todos os dados dele neste aparelho?'))return;
  const eraAtual=usuario.id===bancoUsuarios.atualId;
  bancoUsuarios.usuarios=bancoUsuarios.usuarios.filter(u=>u.id!==usuario.id);
  delete bancoUsuarios.dados[usuario.id];
  if(eraAtual){bancoUsuarios.atualId=bancoUsuarios.usuarios[0].id;estado=bancoUsuarios.dados[bancoUsuarios.atualId];}
  render();renderRotasSalvas();toast('🗑️ Usuário excluído.');}
};
$('btnCriarUsuario').onclick=async()=>{
 if(usuarioAtual().papel!=='admin'){toast('🔒 Só o administrador cria usuários.');return;}
 const nome=$('novoUsuarioNome').value.trim();
 const pin=$('novoUsuarioPin').value;
 if(!nome){toast('Digite o nome do novo usuário.');return;}
 if(!senhaValida(pin)){toast('Defina uma senha de 6 a 32 caracteres para o usuário.');return;}
 if(bancoUsuarios.usuarios.some(u=>u.nome.toLowerCase()===nome.toLowerCase())){
  toast('Já existe um usuário com esse nome.');return;}
 salvar();
 const id=novoIdUsuario();
 bancoUsuarios.usuarios.push({id,nome,papel:$('novoUsuarioPapel').value,
  pinHash:await hashPin(pin),criadoEm:new Date().toISOString()});
 bancoUsuarios.dados[id]=padrao();
 $('novoUsuarioNome').value='';$('novoUsuarioPin').value='';
 render();toast('👤 Usuário '+nome+' criado. Ele entra com a senha definida.');
};
$('btnExportarUsuario').onclick=()=>{
 if(usuarioAtual().papel!=='admin'){toast('🔒 Só o administrador exporta usuários.');return;}
 salvar();const usuario=usuarioAtual();
 baixar('levrota-usuario-'+usuario.nome.toLowerCase().replace(/[^a-z0-9]+/gi,'-')+'.json',
  JSON.stringify({tipo:'levrota-usuario',versao:1,
   usuario:{nome:usuario.nome,papel:usuario.papel},dados:estado},null,2),'application/json');
 toast('⬇️ Usuário exportado para compartilhar/importar em outro aparelho.');
};
$('importarUsuarioArquivo').onchange=async e=>{
 if(usuarioAtual().papel!=='admin'){toast('🔒 Só o administrador importa usuários.');e.target.value='';return;}
 const f=e.target.files[0];if(!f)return;
 try{const pacote=JSON.parse(await f.text());
  if(pacote.tipo!=='levrota-usuario'||!pacote.usuario||!pacote.dados)throw new Error('formato');
  let nome=String(pacote.usuario.nome||'Usuário importado').trim()||'Usuário importado';
  if(bancoUsuarios.usuarios.some(u=>u.nome.toLowerCase()===nome.toLowerCase()))nome+=' (importado)';
  const senha=prompt('Defina a senha inicial de '+nome+' neste aparelho (mínimo 6 caracteres):','')||'';
  if(!senhaValida(senha)){toast('Importação cancelada: senha inicial obrigatória.');e.target.value='';return;}
  salvar();const id=novoIdUsuario();
  bancoUsuarios.usuarios.push({id,nome,papel:pacote.usuario.papel==='admin'?'admin':'motorista',
   pinHash:await hashPin(senha),criadoEm:new Date().toISOString()});
  bancoUsuarios.dados[id]=normalizarEstado(pacote.dados);
  render();toast('⬆️ Usuário '+nome+' importado com senha inicial.');
 }catch(_){toast('Arquivo de usuário inválido.');}
 e.target.value='';
};

// --- Acesso controlado: bloqueio, sessão e tentativas ---
const CHAVE_SESSAO='levRota.sessao.v1';
let falhasLogin=0,bloqueioAte=0,temporizadorInatividade=null;
function registrarFalhaLogin(){falhasLogin++;
 if(falhasLogin>=5){bloqueioAte=Date.now()+60000;falhasLogin=0;}}
function sessaoValida(){
 try{const s=JSON.parse(sessionStorage.getItem(CHAVE_SESSAO));
  return !!(s&&s.usuarioId===bancoUsuarios.atualId&&s.expira>Date.now()&&usuarioAtual().pinHash);}catch(_){return false;}}
function abrirSessao(){sessionStorage.setItem(CHAVE_SESSAO,
 JSON.stringify({usuarioId:bancoUsuarios.atualId,expira:Date.now()+12*60*60*1000}));
 concluirVerificacaoAcesso();document.body.classList.remove('bloqueado');reiniciarInatividade();
 setTimeout(verificarViradaDia,60);}
function esconderSenhas(){document.querySelectorAll('[data-olho-senha]').forEach(btn=>{
  const campo=$(btn.dataset.olhoSenha);if(campo)campo.type='password';
  btn.textContent='👁️';btn.setAttribute('aria-pressed','false');
  btn.setAttribute('aria-label','Mostrar senha');btn.title='Mostrar senha';});}
document.querySelectorAll('[data-olho-senha]').forEach(btn=>{
 btn.addEventListener('click',()=>{const campo=$(btn.dataset.olhoSenha);if(!campo)return;
  const mostrar=campo.type==='password';campo.type=mostrar?'text':'password';
  btn.textContent=mostrar?'🙈':'👁️';btn.setAttribute('aria-pressed',String(mostrar));
  btn.setAttribute('aria-label',mostrar?'Ocultar senha':'Mostrar senha');
  btn.title=mostrar?'Ocultar senha':'Mostrar senha';campo.focus();});});
function bloquearAgora(){sessionStorage.removeItem(CHAVE_SESSAO);
 if(firebaseAtivo&&perfilFirebase){const uid=perfilFirebase.uid,minha=sessaoFirebaseId;
  pararSessaoUnica();sessaoFirebaseId=null;perfilFirebase=null;usuariosFirebase=[];sessoesFirebase={};
  (async()=>{try{if(minha)await LevRotaFirebase.encerrarMinhaSessao(uid,minha);}catch(_){}
   try{await LevRotaFirebase.sair();}catch(_){}})();}
 document.body.classList.add('bloqueado');concluirVerificacaoAcesso();prepararBloqueio();esconderSenhas();
 $('bloqueioSenha').value='';$('bloqueioConfirmar').value='';}
function reiniciarInatividade(){clearTimeout(temporizadorInatividade);
 temporizadorInatividade=setTimeout(()=>{if(!document.body.classList.contains('bloqueado')){
  bloquearAgora();toast('🔒 LevRota bloqueado por inatividade.');}},15*60*1000);}
['click','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,()=>{
 if(!document.body.classList.contains('bloqueado'))reiniciarInatividade();},{passive:true}));
// Contato do administrador na tela de análise/bloqueio: clicar abre o
// WhatsApp direto para ele, já com os dados da pessoa na mensagem.
const WHATSAPP_ADMINISTRADOR='5567992544080';
function atualizarLinkWhatsAppAdministrador(situacaoTexto){
 const link=$('linkWhatsAppAdministrador');if(!link)return;
 if(!perfilFirebase){link.classList.add('oculto');return;}
 const nome=nomeExibicao(perfilFirebase.nome,perfilFirebase.email);
 const mensagem='Olá, Thiago! Quero adquirir o LevRota.\n'
  +'Nome: '+nome+'\nE-mail: '+(perfilFirebase.email||'')+'\n'
  +'Status: '+situacaoTexto;
 link.href='https://wa.me/'+WHATSAPP_ADMINISTRADOR+'?text='+encodeURIComponent(mensagem);
 link.classList.remove('oculto');}
// Lembrar usuario (29/12 07:46): guarda so o e-mail/usuario neste
// aparelho para ja vir preenchido; a senha nunca e guardada.
const CHAVE_LEMBRAR_USUARIO='levRota.lembrarUsuario.v1';
function aplicarLembrarUsuario(){
 try{const salvo=localStorage.getItem(CHAVE_LEMBRAR_USUARIO);
  const caixa=$('lembrarUsuario');if(!caixa)return;
  caixa.checked=!!salvo;
  if(salvo&&!$('bloqueioEmail').value)$('bloqueioEmail').value=salvo;
  const sel=$('bloqueioUsuario');
  if(salvo&&sel&&[...sel.options].some(o=>o.value===salvo))sel.value=salvo;
 }catch(_){}}
function gravarLembrarUsuario(valor){
 try{if($('lembrarUsuario')&&$('lembrarUsuario').checked&&valor)
   localStorage.setItem(CHAVE_LEMBRAR_USUARIO,valor);
  else localStorage.removeItem(CHAVE_LEMBRAR_USUARIO);}catch(_){}}
function prepararBloqueio(){
 aplicarLembrarUsuario();
 if(firebaseAtivo){
  const infoAss=perfilFirebase?LevRotaFirebase.assinaturaInfo(perfilFirebase):null;
  const situacao=infoAss?infoAss.situacao:null;
  const travado=!!perfilFirebase&&!LevRotaFirebase.acessoLiberado(perfilFirebase);
  $('bloqueioNomeRotulo').classList.toggle('oculto',!modoCadastroFirebase||travado);
  $('bloqueioEmailRotulo').classList.toggle('oculto',travado);
  $('bloqueioUsuarioRotulo').classList.add('oculto');
  $('bloqueioConfirmarRotulo').classList.toggle('oculto',!modoCadastroFirebase||travado);
  $('lembrarUsuarioRotulo').classList.toggle('oculto',modoCadastroFirebase||travado);
  $('bloqueioTexto').textContent=situacao==='vencida'
   ?'Sua mensalidade venceu em '+dataBR(infoAss.ate)+'. Para voltar a usar o LevRota, pague a mensalidade ('+precoTextoAtual()+'/mês) e o administrador vira o seu status para pago por mais 30 dias.'
   :situacao==='teste-vencido'
   ?'Seu acesso acabou em '+dataBR(infoAss.ate)+'. Para continuar usando o LevRota, adquira a mensalidade ('+precoTextoAtual()+'/mês): após o pagamento, o administrador libera o seu acesso por 30 dias.'
   :situacao==='bloqueado'
   ?'Seu acesso foi bloqueado pelo administrador. Fale com ele no WhatsApp abaixo.'
   :travado?'Conta criada e em análise. Para adquirir o LevRota ('+precoTextoAtual()+'/mês) e liberar o seu acesso, fale com o administrador no WhatsApp abaixo — a mensagem já vai com os seus dados.'
   :modoCadastroFirebase?'Crie sua conta. Ela nasce em análise e o acesso é liberado pelo administrador, com a mensalidade de '+precoTextoAtual()+'/mês em dia.'
   :'Entre com seu e-mail e senha para usar.';
  $('btnDesbloquear').textContent=situacao==='vencida'?'💳 Aguardando pagamento'
   :situacao==='teste-vencido'?'💳 Acesso acabou · aguardando pagamento'
   :situacao==='bloqueado'?'🔒 Acesso bloqueado'
   :travado?'⏳ Em análise'
   :modoCadastroFirebase?'📝 Criar conta':'🔓 Entrar';
  $('btnDesbloquear').disabled=travado;
  $('btnAlternarCadastro').classList.toggle('oculto',travado);
  $('btnAlternarCadastro').textContent=modoCadastroFirebase?'Já tenho conta':'Criar conta';
  $('btnRecuperarSenha').classList.toggle('oculto',travado||modoCadastroFirebase);
  $('btnSairFirebase').classList.toggle('oculto',!travado);
  if(travado)atualizarLinkWhatsAppAdministrador(
   situacao==='vencida'?'mensalidade vencida em '+dataBR(infoAss.ate)
   :situacao==='teste-vencido'?'acesso acabou em '+dataBR(infoAss.ate)
   :situacao==='bloqueado'?'acesso bloqueado':'em análise');
  else $('linkWhatsAppAdministrador').classList.add('oculto');
  $('bloqueioAviso').textContent='Acesso exclusivo para usuários liberados. Novo por aqui? Crie sua conta e fale com o administrador para ativar.';
  return;
 }
 const linkWhats=$('linkWhatsAppAdministrador');if(linkWhats)linkWhats.classList.add('oculto');
 const semSenha=bancoUsuarios.usuarios.filter(u=>!u.pinHash);
 const primeiroUso=!bancoUsuarios.usuarios.some(u=>u.papel==='admin'&&u.pinHash);
 $('bloqueioNomeRotulo').classList.toggle('oculto',!primeiroUso);
 $('bloqueioConfirmarRotulo').classList.toggle('oculto',!primeiroUso);
 $('bloqueioUsuarioRotulo').classList.toggle('oculto',primeiroUso);
 $('bloqueioTexto').textContent=primeiroUso
  ?'Primeiro acesso: crie o administrador e a senha. Sem senha, ninguém usa o LevRota neste aparelho.'
  :'Entre com seu usuário e senha para usar.';
 $('btnDesbloquear').textContent=primeiroUso?'🔐 Criar administrador e entrar':'🔓 Entrar';
 $('bloqueioUsuario').innerHTML=bancoUsuarios.usuarios.map(u=>
  `<option value="${u.id}"${u.id===bancoUsuarios.atualId?' selected':''}>${esc(u.nome)} — ${u.papel==='admin'?'Administrador':'Motorista'}${u.pinHash?'':' (sem senha)'}</option>`).join('');
 if(semSenha.length&&!primeiroUso)$('bloqueioAviso').textContent=
  'Usuário sem senha não entra: o administrador precisa definir a senha dele no gerenciador.';
}
$('btnDesbloquear').onclick=async()=>{
 limparErroLogin();
 if(Date.now()<bloqueioAte){erroLogin('🔒 Muitas tentativas. Aguarde 1 minuto e tente de novo.');return;}
 const senha=$('bloqueioSenha').value;
 if(firebaseAtivo){
  const email=$('bloqueioEmail').value.trim().toLowerCase();
  if(!email){erroLogin('Digite seu e-mail.');return;}
  if(!senhaValida(senha)){erroLogin('Senha precisa ter de 6 a 32 caracteres.');return;}
  try{
   if(modoCadastroFirebase){
    const nome=$('bloqueioNome').value.trim();
    if(!nome){erroLogin('Digite seu nome.');return;}
    if(senha!==$('bloqueioConfirmar').value){erroLogin('As senhas não conferem — confira a confirmação.');return;}
    const r=await LevRotaFirebase.cadastrar(nome,email,senha);gravarLembrarUsuario(email);
    perfilFirebase=r.perfil;modoCadastroFirebase=false;
    $('bloqueioSenha').value='';$('bloqueioConfirmar').value='';
    document.body.classList.add('bloqueado');prepararBloqueio();
    limparErroLogin();toast('📝 Conta criada — em análise. Fale com o administrador no WhatsApp para adquirir e liberar o acesso.');
   }else{
    await LevRotaFirebase.entrar(email,senha);gravarLembrarUsuario(email);
    $('bloqueioSenha').value='';
    limparErroLogin();toast('🔓 Entrando…');
   }
   falhasLogin=0;
  }catch(e){if(!LevRotaFirebase.erroTransitorio(e))registrarFalhaLogin();
   erroLogin('🔒 '+LevRotaFirebase.mensagemErro(e));}
  return;
 }
 const primeiroUso=!bancoUsuarios.usuarios.some(u=>u.papel==='admin'&&u.pinHash);
 if(primeiroUso){
  const nome=$('bloqueioNome').value.trim();
  if(!nome){erroLogin('Digite o nome do administrador.');return;}
  if(!senhaValida(senha)){erroLogin('Senha precisa ter de 6 a 32 caracteres.');return;}
  if(senha!==$('bloqueioConfirmar').value){erroLogin('As senhas não conferem — confira a confirmação.');return;}
  let admin=bancoUsuarios.usuarios.find(u=>u.papel==='admin')||usuarioAtual();
  admin.nome=nome;admin.papel='admin';admin.pinHash=await hashPin(senha);
  bancoUsuarios.atualId=admin.id;estado=bancoUsuarios.dados[admin.id];
  render();renderRotasSalvas();abrirSessao();toast('🔐 Administrador criado. Acesso controlado ativo.');return;}
 const usuario=bancoUsuarios.usuarios.find(u=>u.id===$('bloqueioUsuario').value);
 if(!usuario||!usuario.pinHash){erroLogin('🔒 Este usuário está sem senha. O administrador precisa definir.');return;}
 if(!await senhaConfere(usuario,senha)){registrarFalhaLogin();
  erroLogin(Date.now()<bloqueioAte?'🔒 Muitas tentativas. Aguarde 1 minuto e tente de novo.':'🔒 Senha incorreta — confira e tente de novo.');return;}
 falhasLogin=0;gravarLembrarUsuario(usuario.id);bancoUsuarios.atualId=usuario.id;estado=bancoUsuarios.dados[usuario.id];
 $('bloqueioSenha').value='';render();renderRotasSalvas();abrirSessao();
 toast('👤 Bem-vindo, '+usuario.nome+'.');
};
$('bloqueioSenha').addEventListener('keydown',e=>{if(e.key==='Enter')$('btnDesbloquear').click();});
$('lembrarUsuario').addEventListener('change',e=>{if(!e.target.checked)gravarLembrarUsuario('');});
$('btnBloquearAgora').onclick=()=>{bloquearAgora();toast('🔒 LevRota bloqueado.');};
$('btnAlternarCadastro').onclick=()=>{modoCadastroFirebase=!modoCadastroFirebase;limparErroLogin();prepararBloqueio();};
$('btnRecuperarSenha').onclick=async()=>{
 const email=$('bloqueioEmail').value.trim().toLowerCase();
 limparErroLogin();if(!email){erroLogin('Digite seu e-mail para receber o link de nova senha.');return;}
 const btn=$('btnRecuperarSenha');btn.disabled=true;
 try{const envio=await LevRotaFirebase.recuperarSenha(email);
  limparErroLogin();toast(envio&&envio.jaEnviado
   ?'📧 Link já enviado para '+email+' — use o e-mail mais recente; pedir outro invalida o anterior.'
   :'📧 Link de nova senha enviado para '+email+'. O link é único: abra o e-mail mais recente, sem pedir outro.');}
 catch(e){erroLogin('🔒 '+LevRotaFirebase.mensagemErro(e));}
 finally{btn.disabled=false;}};
$('btnSairFirebase').onclick=()=>{bloquearAgora();toast('🔒 Você saiu.');};
if(firebaseAtivo){
 // Temporizador ANTES de qualquer preparação: se algo falhar aqui, a
 // tela de conferência nunca fica presa — mostra o login com o motivo
 // (travamento de 20:32: erro na preparação impedia até o temporizador).
 temporizadorVerificacaoAcesso=setTimeout(()=>{if(document.body.classList.contains('verificando-acesso')){
  concluirVerificacaoAcesso();
  erroLogin('🔒 Demorando para conferir o acesso — confira a conexão e tente entrar de novo.');}},12000);
 try{atualizarPrecoValoresLogin();}catch(_){}
 LevRotaFirebase.carregarPrecoMensalidade().then(()=>{atualizarPrecoValoresLogin();prepararBloqueio();}).catch(()=>{});
 document.body.classList.add('bloqueado');try{prepararBloqueio();}catch(_){}
 LevRotaFirebase.aoMudar(async user=>{
  if(!user){pararSessaoUnica();sessaoFirebaseId=null;perfilFirebase=null;usuariosFirebase=[];sessoesFirebase={};
   document.body.classList.add('bloqueado');concluirVerificacaoAcesso();prepararBloqueio();
   if(avisoSessaoEncerrada)erroLogin(avisoSessaoEncerrada);return;}
  try{
   const perfil=await LevRotaFirebase.garantirPerfil(user);
   if(LevRotaFirebase.acessoLiberado(perfil)){
    // Limite de logins simultâneos (padrão 1): reivindica a sessão antes
    // de abrir. Se as regras novas ainda não foram publicadas, não abre.
    await ativarSessaoUnica(user,perfil);
    await garantirNomePerfil(user,perfil);
    aplicarUsuarioFirebase(user,perfil);
    toast('👤 Bem-vindo, '+nomeExibicao(perfil.nome,perfil.email||user.email,user.displayName)+'.');}
   else{pararSessaoUnica();sessaoFirebaseId=null;perfilFirebase=perfil;usuariosFirebase=[];
    document.body.classList.add('bloqueado');concluirVerificacaoAcesso();prepararBloqueio();}
  }catch(e){pararSessaoUnica();sessaoFirebaseId=null;
   document.body.classList.add('bloqueado');concluirVerificacaoAcesso();prepararBloqueio();
   erroLogin('🔒 '+LevRotaFirebase.mensagemErro(e));
   // Falha momentanea (Firestore indisponivel/rede) nao desloga: a
   // sessao continua salva e atualizar a pagina tenta abrir de novo.
   if(!LevRotaFirebase.erroTransitorio(e))LevRotaFirebase.sair().catch(()=>{});}
 }).catch(e=>{concluirVerificacaoAcesso();erroLogin('🔒 '+LevRotaFirebase.mensagemErro(e));});
}else if(sessaoValida())abrirSessao();else bloquearAgora();
