'use strict';
// Regressao 28/12 20:32: "Nao sai dessa pagina" — preso em
// "Conferindo seu acesso…". Causa: precoTextoAtual() chamada na
// entrada sem estar definida; o erro parava app.js antes de registrar
// aoMudar e o temporizador. Teste de presenca nao pegava: este executa
// o caminho real de entrada (scripts na ordem do index.html, DOM
// minimo) e prova que a tela de conferencia sempre sai.
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const raiz = path.join(__dirname, '..');
const ler = p => fs.readFileSync(path.join(raiz, p), 'utf8');
let total = 0, passando = 0;
async function teste(nome, fn) { total++; try { await fn(); passando++; console.log('ok -', nome); } catch (e) { console.error('falhou -', nome, e.message); process.exitCode = 1; } }

function elemento(id) {
  const e = { id, children: [], dataset: {}, style: { setProperty() {} }, value: '', textContent: '',
    innerHTML: '', checked: false, disabled: false, hidden: false, options: [], files: [],
    classList: { _s: new Set(), add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      toggle(c, f) { f ? this._s.add(c) : this._s.delete(c); return !!f; },
      contains(c) { return this._s.has(c); } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    removeAttribute() {}, querySelector() { return elemento('q'); }, querySelectorAll() { return []; },
    closest() { return null; }, appendChild(c) { return c; }, remove() {}, focus() {}, click() {},
    scrollIntoView() {}, getBoundingClientRect() { return { width: 360, height: 600, top: 0, left: 0, right: 360, bottom: 600 }; },
    getContext() { return new Proxy({}, { get: (t, p) => p === 'canvas' ? e : () => ({}) }); } };
  return e;
}
function contexto() {
  const html = ler('index.html');
  const els = {}; [...html.matchAll(/id="([^"]+)"/g)].forEach(m => { els[m[1]] = elemento(m[1]); });
  const body = elemento('body'); body.classList.add('bloqueado', 'verificando-acesso');
  const memoria = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null),
    setItem(k, v) { m[k] = String(v); }, removeItem(k) { delete m[k]; } }; };
  const ctx = { console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval,
    localStorage: memoria(), sessionStorage: memoria(),
    navigator: { userAgent: 'teste', platform: 'teste', onLine: true },
    location: { origin: 'https://tfasilva.github.io', pathname: '/LevRota/', reload() {} },
    document: { body, getElementById: id => els[id] || null, querySelector: () => elemento('q'),
      querySelectorAll: () => [], createElement: () => elemento('n'), addEventListener() {},
      documentElement: elemento('html') },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    requestAnimationFrame: f => setTimeout(f, 0), cancelAnimationFrame() {},
    IntersectionObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    prompt: () => null, confirm: () => false, alert() {},
    fetch: () => Promise.reject(new Error('offline')),
    crypto: require('crypto').webcrypto, TextEncoder, TextDecoder, Blob: class {}, FileReader: class {} };
  ctx.addEventListener = () => {}; ctx.removeEventListener = () => {};
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  return { ctx, body, els };
}
const rodar = (ctx, f) => vm.runInContext(ler(f), ctx, { filename: f });
const esperar = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await teste('precoTextoAtual definida uma vez (causa do travamento 20:32)', () => {
    const app = ler('js/app.js');
    assert.strictEqual((app.match(/function precoTextoAtual\(\)/g) || []).length, 1);
    assert(app.indexOf('temporizadorVerificacaoAcesso=setTimeout') <
      app.indexOf('LevRotaFirebase.aoMudar'), 'temporizador antes de aoMudar');
  });

  await teste('entrada real sem rede: sai da conferencia com motivo, nunca preso', async () => {
    const { ctx, body, els } = contexto();
    for (const f of ['js/firebase-config.js', 'js/firebase-acesso.js', 'js/rota-core.js', 'js/mapa.js', 'js/app.js'])
      rodar(ctx, f); // nenhum script pode parar no carregamento
    await esperar(300);
    assert(!body.classList.contains('verificando-acesso'),
      'verificando-acesso removida (login visivel com motivo)');
    assert(els.bloqueioErro.textContent.length > 0, 'motivo nomeado na tela de login');
  });

  await teste('entrada logado: abre direto na pagina inicial, sem piscar login', async () => {
    const { ctx, body } = contexto();
    rodar(ctx, 'js/firebase-config.js');
    const perfil = { uid: 'u1', nome: 'Motorista Teste', email: 'teste@exemplo.com',
      papel: 'administrador', liberado: true };
    ctx.LevRotaFirebase = { configurado: () => true, precoTexto: 'R$ 29,90', precoMensalidade: 29.9,
      projeto: 'teste', carregarPrecoMensalidade: async () => 29.9,
      aoMudar: async cb => { cb({ uid: 'u1', email: perfil.email, displayName: perfil.nome }); },
      garantirPerfil: async () => perfil, acessoLiberado: () => true,
      limiteSessoes: () => 1, reivindicarSessao: async () => 's1',
      observarSessao: async () => () => {}, tocarSessao: async () => {},
      assinaturaInfo: () => ({ situacao: 'isento' }),
      mensagemErro: () => 'erro', erroTransitorio: () => false };
    for (const f of ['js/rota-core.js', 'js/mapa.js', 'js/app.js']) rodar(ctx, f);
    await esperar(300);
    assert(!body.classList.contains('verificando-acesso'), 'saiu da conferencia');
    assert(!body.classList.contains('bloqueado'), 'abriu a pagina inicial logado');
  });

  console.log(`entrada: ${passando}/${total} passando`);
  process.exit(process.exitCode || 0); // temporizador de 12s da entrada nao segura o teste
})();
