// Acesso pelo Firebase: Authentication (e-mail/senha) + Firestore (perfil).
// SDK modular oficial via CDN, sem build — o LevRota segue no GitHub Pages.
// Cadastro nasce aguardando liberação; só administrador liberado libera,
// bloqueia e troca papel (regras em firestore.rules).
// O banco do Firestore é o nomeado levbase (cfg.databaseId): sem passar o
// nome, o SDK abriria o banco (default), que não é onde as regras foram
// publicadas — por isso o nome vai explícito no getFirestore.
(function () {
  'use strict';
  const cfg = window.LEVROTA_FIREBASE_CONFIG || {};
  const configurado = () => !!(cfg.apiKey && cfg.appId && cfg.projectId);
  const VERSAO_SDK = '12.19.0';
  let promessa = null;

  function carregar() {
    if (!configurado()) return Promise.reject(new Error('firebase-nao-configurado'));
    if (!promessa) {
      promessa = (async () => {
        const base = 'https://www.gstatic.com/firebasejs/' + VERSAO_SDK + '/';
        const [appMod, authMod, fsMod] = await Promise.all([
          import(base + 'firebase-app.js'),
          import(base + 'firebase-auth.js'),
          import(base + 'firebase-firestore.js')
        ]);
        const app = appMod.initializeApp(cfg);
        const auth = authMod.getAuth(app);
        await authMod.setPersistence(auth, authMod.browserLocalPersistence).catch(() => {});
        const db = fsMod.getFirestore(app, cfg.databaseId || '(default)');
        return { auth, db, authMod, fsMod };
      })();
    }
    return promessa;
  }

  function mensagemErro(e) {
    const codigo = (e && e.code) || '';
    const mapa = {
      'auth/invalid-email': 'E-mail inválido — confira e tente de novo.',
      'auth/invalid-credential': 'E-mail ou senha incorretos.',
      'auth/user-not-found': 'E-mail ou senha incorretos.',
      'auth/wrong-password': 'E-mail ou senha incorretos.',
      'auth/email-already-in-use': 'Este e-mail já tem conta — use Entrar ou Esqueci a senha.',
      'auth/weak-password': 'Senha fraca — use pelo menos 6 caracteres.',
      'auth/operation-not-allowed': 'E-mail/senha ainda não ativado no Firebase: Authentication → método E-mail/senha → ativar.',
      'auth/network-request-failed': 'Sem internet para falar com o Firebase — tente de novo conectado.',
      'auth/too-many-requests': 'Muitas tentativas — aguarde um pouco e tente de novo.',
      'auth/invalid-login-credentials': 'E-mail ou senha incorretos.',
      'auth/user-disabled': 'Esta conta foi desativada no Firebase — fale com o administrador.',
      'auth/unauthorized-domain': 'Domínio não autorizado no Firebase: Authentication → Configurações → Domínios autorizados → adicionar tfasilva.github.io.',
      'auth/app-not-authorized': 'App não autorizado no Firebase — confira o app Web registrado no projeto.',
      'auth/missing-password': 'Digite sua senha.',
      'auth/missing-email': 'Digite seu e-mail.',
      'permission-denied': 'Firestore recusou: confira se as regras de firestore.rules foram publicadas no banco ' + (cfg.databaseId || '(default)') + '.',
      'unavailable': 'Firestore indisponível agora — tente de novo conectado.'
    };
    if (mapa[codigo]) return mapa[codigo];
    if (e && e.message === 'firebase-nao-configurado')
      return 'Firebase ainda sem a configuração pública do app web (apiKey/appId).';
    return 'Não consegui falar com o Firebase' + (codigo ? ' (' + codigo + ')' : '') + ' — tente de novo.';
  }

  async function perfil(uid) {
    const { db, fsMod } = await carregar();
    const snap = await fsMod.getDoc(fsMod.doc(db, 'usuarios', uid));
    return snap.exists() ? { uid, ...snap.data() } : null;
  }

  async function criarPerfil(user, nome) {
    const { db, fsMod } = await carregar();
    const dados = {
      nome: nome || user.email,
      email: user.email,
      papel: 'motorista',
      liberado: false,
      criadoEm: fsMod.serverTimestamp()
    };
    await fsMod.setDoc(fsMod.doc(db, 'usuarios', user.uid), dados);
    return { uid: user.uid, ...dados, criadoEm: null };
  }

  window.LevRotaFirebase = {
    configurado,
    mensagemErro,
    projeto: cfg.projectId || '',
    async entrar(email, senha) {
      const { auth, authMod } = await carregar();
      const cred = await authMod.signInWithEmailAndPassword(auth, email, senha);
      return cred.user;
    },
    async cadastrar(nome, email, senha) {
      const { auth, authMod } = await carregar();
      const cred = await authMod.createUserWithEmailAndPassword(auth, email, senha);
      const p = await criarPerfil(cred.user, nome);
      return { user: cred.user, perfil: p };
    },
    async garantirPerfil(user, nome) {
      return (await perfil(user.uid)) || criarPerfil(user, nome);
    },
    perfil,
    async sair() {
      const { auth, authMod } = await carregar();
      await authMod.signOut(auth);
    },
    async recuperarSenha(email) {
      const { auth, authMod } = await carregar();
      await authMod.sendPasswordResetEmail(auth, email);
    },
    async aoMudar(cb) {
      const { auth, authMod } = await carregar();
      return authMod.onAuthStateChanged(auth, cb);
    },
    async listarUsuarios() {
      const { db, fsMod } = await carregar();
      const snap = await fsMod.getDocs(fsMod.collection(db, 'usuarios'));
      return snap.docs.map(d => ({ uid: d.id, ...d.data() }))
        .sort((a, b) => String(a.nome || a.email).localeCompare(String(b.nome || b.email), 'pt-BR'));
    },
    async atualizarUsuario(uid, dados) {
      const { db, fsMod } = await carregar();
      await fsMod.updateDoc(fsMod.doc(db, 'usuarios', uid), dados);
    },
    async excluirUsuario(uid) {
      const { db, fsMod } = await carregar();
      await fsMod.deleteDoc(fsMod.doc(db, 'usuarios', uid));
    }
  };
})();
