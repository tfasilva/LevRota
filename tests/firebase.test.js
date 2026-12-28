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
  for (const trecho of ['Aguardando liberação', 'data-firebase-acao="liberar"',
    'data-firebase-acao="bloquear"', 'aplicarUsuarioFirebase', 'garantirPerfil'])
    assert(app.includes(trecho), trecho);
  assert(html.indexOf('firebase-config.js') < html.indexOf('js/app.js'));
  assert(html.indexOf('firebase-acesso.js') < html.indexOf('js/app.js'));
});

teste('administrador com gestao completa de usuarios', () => {
  for (const id of ['usuariosAdmin','usuariosCards','buscaUsuario','filtroUsuarios','btnAtualizarUsuarios'])
    assert(html.includes('id="' + id + '"'), id);
  for (const trecho of ['data-filtro-usuario="aguardando"','⏳ Aguardando','🛠️ Administradores',
    'data-firebase-acao="renomear"','data-firebase-acao="senha"','data-firebase-acao="excluir"',
    'filtroUsuariosFirebase','excluirUsuario'])
    assert((html+app+acesso).includes(trecho), trecho);
  assert(app.includes('Você não bloqueia, exclui nem muda o próprio papel'));
});

console.log(`firebase: ${passando}/${total} passando`);
