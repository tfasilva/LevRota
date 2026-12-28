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

teste('projeto levrota-bfb21 sem segredo inventado', () => {
  assert(config.includes("projectId: 'levrota-bfb21'"));
  assert(config.includes("authDomain: 'levrota-bfb21.firebaseapp.com'"));
  assert(!/AIza[0-9A-Za-z_-]{10,}/.test(config), 'apiKey real não pode ser inventada');
  assert(!/private_key|BEGIN PRIVATE/.test(config + acesso));
  assert(JSON.parse(ler('.firebaserc')).projects.default === 'levrota-bfb21');
  assert(JSON.parse(ler('firebase.json')).firestore.rules === 'firestore.rules');
});

teste('sem apiKey/appId o Firebase fica desligado e o local continua', () => {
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

console.log(`firebase: ${passando}/${total} passando`);
