// Acesso pelo Firebase: Authentication (e-mail/senha) + Firestore (perfil).
// SDK modular oficial via CDN, sem build — o LevRota segue no GitHub Pages.
// Cadastro nasce aguardando liberação; só administrador liberado libera,
// bloqueia e troca papel (regras em firestore.rules).
// Mensalidade de R$ 29,90: usuarios/{uid}.assinaturaAte guarda o
// vencimento; o administrador libera/renova (+30 dias) ao receber o
// pagamento (Pix manual, sem gateway). Vencida, o motorista não entra;
// administrador é isento. Perfil antigo liberado sem vencimento continua
// entrando até o administrador definir/renovar (não trava quem já usava).
// Limite de logins simultâneos por usuário (usuarios/{uid}.limiteSessoes,
// padrão 1; o administrador aumenta se a pessoa comprar mais acessos).
// Cada aparelho logado tem um documento em sessoes/{uid}__{sessaoId};
// passar do limite derruba o login mais antigo pelo listener.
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
      'permission-denied': 'Firestore recusou: confira se as regras atuais de firestore.rules (limite de logins e mensalidade) foram publicadas no banco ' + (cfg.databaseId || '(default)') + '.',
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
      nome: nome || user.displayName || 'Motorista',
      email: user.email,
      papel: 'motorista',
      liberado: false,
      criadoEm: fsMod.serverTimestamp()
    };
    await fsMod.setDoc(fsMod.doc(db, 'usuarios', user.uid), dados);
    return { uid: user.uid, ...dados, criadoEm: null };
  }

  const CHAVE_SESSAO = 'levRota.sessaoFirebase.v1';
  function idSessaoLocal(uid) {
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_SESSAO) || 'null');
      if (salvo && salvo.uid === uid && salvo.sessaoId) return salvo.sessaoId;
    } catch (_) {}
    const sessaoId = (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    try { localStorage.setItem(CHAVE_SESSAO, JSON.stringify({ uid, sessaoId })); } catch (_) {}
    return sessaoId;
  }
  function limparSessaoLocal(uid) {
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_SESSAO) || 'null');
      if (salvo && salvo.uid === uid) localStorage.removeItem(CHAVE_SESSAO);
    } catch (_) {}
  }

  const PRECO_MENSALIDADE = 29.90;
  const PRECO_TEXTO = 'R$ 29,90';
  function dataAssinatura(perfil) {
    const v = perfil && perfil.assinaturaAte;
    if (!v) return null;
    const d = v.toDate ? v.toDate() : new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  function assinaturaInfo(perfil, agora) {
    const agoraMs = agora == null ? Date.now() : agora;
    if (!perfil || !perfil.liberado) return { situacao: 'aguardando', ate: null, diasRestantes: null };
    if (perfil.papel === 'administrador') return { situacao: 'isento', ate: null, diasRestantes: null };
    const ate = dataAssinatura(perfil);
    if (!ate) return { situacao: 'sem-vencimento', ate: null, diasRestantes: null };
    const dias = Math.ceil((ate.getTime() - agoraMs) / 86400000);
    return { situacao: ate.getTime() > agoraMs ? 'ativa' : 'vencida', ate, diasRestantes: dias };
  }

  window.LevRotaFirebase = {
    configurado,
    precoMensalidade: PRECO_MENSALIDADE,
    precoTexto: PRECO_TEXTO,
    assinaturaInfo,
    acessoLiberado(perfil) {
      return !!perfil && !!perfil.liberado && assinaturaInfo(perfil).situacao !== 'vencida';
    },
    async renovarAssinatura(uid, perfilAtual, dias) {
      const { db, fsMod } = await carregar();
      const info = assinaturaInfo(perfilAtual);
      // Renovar antes de vencer soma a partir do vencimento atual;
      // vencida ou sem vencimento soma a partir de hoje.
      const base = info.situacao === 'ativa' && info.ate ? info.ate.getTime() : Date.now();
      const ate = new Date(base + (dias || 30) * 86400000);
      await fsMod.updateDoc(fsMod.doc(db, 'usuarios', uid), {
        liberado: true,
        assinaturaAte: ate,
        assinaturaValor: PRECO_MENSALIDADE,
        assinaturaAtualizadaEm: fsMod.serverTimestamp()
      });
      return ate;
    },
    // Ponte segura da particularidade do usuario: a partida padrao
    // fica no perfil dele no Firestore (usuarios/{uid}.partidaPadrao),
    // para valer em qualquer aparelho. So o proprio usuario grava a
    // dele (regras validam formato/faixa); a rota continua no aparelho.
    async salvarPartidaPadrao(uid, partida) {
      const { db, fsMod } = await carregar();
      await fsMod.updateDoc(fsMod.doc(db, 'usuarios', uid), {
        partidaPadrao: { label: String(partida.label || '').slice(0, 160),
          lat: partida.lat, lng: partida.lng }
      });
    },
    async definirVencimento(uid, data) {
      const { db, fsMod } = await carregar();
      await fsMod.updateDoc(fsMod.doc(db, 'usuarios', uid), {
        liberado: true,
        assinaturaAte: data,
        assinaturaValor: PRECO_MENSALIDADE,
        assinaturaAtualizadaEm: fsMod.serverTimestamp()
      });
      return data;
    },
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
    },
    // --- Limite de logins simultâneos (padrão 1, administrador muda) ---
    limiteSessoes(perfil) {
      const n = Math.floor(Number(perfil && perfil.limiteSessoes) || 1);
      return Math.min(20, Math.max(1, n));
    },
    async sessoesDoUsuario(uid) {
      const { db, fsMod } = await carregar();
      const q = fsMod.query(fsMod.collection(db, 'sessoes'), fsMod.where('uid', '==', uid));
      const snap = await fsMod.getDocs(q);
      const tempo = d => { const v = d.data().iniciadoEm; return v && v.toMillis ? v.toMillis() : 0; };
      return snap.docs.sort((a, b) => tempo(a) - tempo(b));
    },
    async encerrarExcessoSessoes(uid, limite) {
      const { db, fsMod } = await carregar();
      const docs = await this.sessoesDoUsuario(uid);
      const excesso = docs.slice(0, Math.max(0, docs.length - limite));
      // Derruba os logins mais antigos; os mais recentes ficam.
      await Promise.all(excesso.map(d => fsMod.deleteDoc(d.ref)));
      return excesso.length;
    },
    async reivindicarSessao(user, limite) {
      const { db, fsMod } = await carregar();
      const sessaoId = idSessaoLocal(user.uid);
      await fsMod.setDoc(fsMod.doc(db, 'sessoes', user.uid + '__' + sessaoId), {
        uid: user.uid,
        sessaoId,
        aparelho: ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || 'Aparelho').slice(0, 80),
        iniciadoEm: fsMod.serverTimestamp(),
        vistoEm: fsMod.serverTimestamp()
      });
      await this.encerrarExcessoSessoes(user.uid, limite || 1);
      return sessaoId;
    },
    async observarSessao(uid, sessaoId, cb) {
      const { db, fsMod } = await carregar();
      return fsMod.onSnapshot(fsMod.doc(db, 'sessoes', uid + '__' + sessaoId),
        snap => cb(snap.exists() ? snap.data() : null),
        () => {});
    },
    async tocarSessao(uid, sessaoId) {
      const { db, fsMod } = await carregar();
      const ref = fsMod.doc(db, 'sessoes', uid + '__' + sessaoId);
      await fsMod.runTransaction(db, async tx => {
        const snap = await tx.get(ref);
        if (snap.exists() && snap.data().sessaoId === sessaoId)
          tx.update(ref, { vistoEm: fsMod.serverTimestamp() });
      });
    },
    async encerrarMinhaSessao(uid, sessaoId) {
      const { db, fsMod } = await carregar();
      const ref = fsMod.doc(db, 'sessoes', uid + '__' + sessaoId);
      await fsMod.runTransaction(db, async tx => {
        const snap = await tx.get(ref);
        // Só apaga a sessão deste aparelho, nunca a de outro login.
        if (snap.exists() && snap.data().sessaoId === sessaoId) tx.delete(ref);
      });
      limparSessaoLocal(uid);
    },
    async listarSessoes() {
      const { db, fsMod } = await carregar();
      const snap = await fsMod.getDocs(fsMod.collection(db, 'sessoes'));
      const mapa = {};
      snap.docs.forEach(d => {
        const dados = d.data();
        if (!dados.uid) return;
        (mapa[dados.uid] = mapa[dados.uid] || []).push(dados);
      });
      return mapa;
    },
    async encerrarSessaoUsuario(uid) {
      const { db, fsMod } = await carregar();
      const docs = await this.sessoesDoUsuario(uid);
      await Promise.all(docs.map(d => fsMod.deleteDoc(d.ref)));
    }
  };
})();
