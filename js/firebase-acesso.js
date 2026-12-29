// Acesso pelo Firebase: Authentication (e-mail/senha) + Firestore (perfil).
// SDK modular oficial via CDN, sem build — o LevRota segue no GitHub Pages.
// Cadastro nasce em análise (statusPagamento 'analise'); só administrador
// liberado habilita o teste de 3 dias, vira pago, bloqueia e troca papel
// (regras em firestore.rules).
// Fluxo comercial: análise -> teste de 3 dias (uma vez, habilitado pelo
// administrador) -> só entra com status pago. Mensalidade de R$ 29,90:
// ao virar pago, a contagem de 30 dias começa no dia em que o
// administrador alterou para pago (usuarios/{uid}.pagoEm e
// assinaturaAte = pagoEm + 30 dias); vencido, volta a aguardar pagamento
// e não entra, até pagar e o administrador virar pago de novo. Cada
// pagamento entra em historicoPagamentos (dia em que virou pago, até
// quando vale e valor) para controle dos pagamentos anteriores.
// Pagamento é manual (Pix fora do app, sem gateway); administrador é
// isento. Perfil antigo liberado sem vencimento/status continua entrando
// até o administrador virar pago (não trava quem já usava).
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
  let ultimoReset = { email: '', quando: 0 };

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
        // E-mail do Firebase em portugues (print 20:19: chegou em ingles,
        // "Reset your password for project-..."). Vale para redefinir
        // senha e qualquer outro e-mail do Authentication.
        auth.languageCode = 'pt-BR';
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
      'permission-denied': 'Firestore recusou: confira se as regras atuais de firestore.rules (limite de logins, teste de 3 dias e pagamento) foram publicadas no banco ' + (cfg.databaseId || '(default)') + '.',
      'unavailable': 'Firestore indisponível agora — confira a conexão e atualize a página; sua sessão continua salva.'
    };
    if (mapa[codigo]) return mapa[codigo];
    if (e && e.message === 'firebase-nao-configurado')
      return 'Firebase ainda sem a configuração pública do app web (apiKey/appId).';
    return 'Não consegui falar com o Firebase' + (codigo ? ' (' + codigo + ')' : '') + ' — tente de novo.';
  }

  // Falha momentanea do Firestore/rede (print 28/12 18:36: "Firestore
  // indisponivel agora") nao pode derrubar o login: tenta de novo com
  // espera crescente antes de mostrar erro, e nunca desloga por isso.
  function erroTransitorio(e) {
    return ['unavailable', 'deadline-exceeded', 'aborted', 'internal',
      'auth/network-request-failed', 'network-request-failed']
      .includes((e && e.code) || '');
  }
  async function comRetentativa(fn) {
    let ultimoErro = null;
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      try { return await fn(); }
      catch (e) {
        ultimoErro = e;
        if (!erroTransitorio(e) || tentativa === 3) throw e;
        await new Promise(r => setTimeout(r, 600 * Math.pow(2, tentativa)));
      }
    }
    throw ultimoErro;
  }

  async function perfil(uid) {
    const { db, fsMod } = await carregar();
    const snap = await comRetentativa(() => fsMod.getDoc(fsMod.doc(db, 'usuarios', uid)));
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
  // Mensalidade editável pelo administrador: valor vigente em
  // config/geral.precoMensalidade no Firestore (leitura pública, pois o
  // preço aparece no 💰 Valores antes do login; só administrador grava).
  // Sem documento/regras antigas, vale o padrão e o último conhecido
  // neste aparelho.
  let precoAtual = PRECO_MENSALIDADE;
  try {
    const salvo = Number(localStorage.getItem('levRota.precoMensalidade'));
    if (salvo > 0 && salvo <= 1000) precoAtual = salvo;
  } catch (_) {}
  function precoValido(v) {
    const n = Number(v);
    return n > 0 && n <= 1000 ? Math.round(n * 100) / 100 : null;
  }
  function guardarPreco(v) {
    precoAtual = v;
    try { localStorage.setItem('levRota.precoMensalidade', String(v)); } catch (_) {}
    return v;
  }
  const DIAS_TESTE = 3;
  const DIAS_PAGO = 30;
  const MESES_PAGO_MAX = 12;
  function dataCampo(perfil, campo) {
    const v = perfil && perfil[campo];
    if (!v) return null;
    const d = v.toDate ? v.toDate() : new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  function dataAssinatura(perfil) { return dataCampo(perfil, 'assinaturaAte'); }
  // Contador do topo (Acesso: 1/30 dias): dia atual dentro do prazo
  // contratado, contando do dia em que o teste/pagamento comecou.
  // Completou o total (30/30, 3/3), o prazo acabou e o acesso bloqueia
  // pela mesma data de vencimento ja usada em acessoLiberado.
  function contadorAcesso(inicio, ate, totalPadrao, agoraMs) {
    if (!ate) return { diaAtual: null, diasTotal: null };
    let total = inicio ? Math.round((ate.getTime() - inicio.getTime()) / 86400000) : totalPadrao;
    if (!(total > 0)) total = totalPadrao;
    const comeco = inicio || new Date(ate.getTime() - total * 86400000);
    const dia = Math.floor((agoraMs - comeco.getTime()) / 86400000) + 1;
    return { diaAtual: Math.min(Math.max(dia, 1), total), diasTotal: total };
  }
  // Situações: isento (administrador), analise (cadastro novo aguardando
  // o administrador), teste / teste-vencido, pago / vencida (aguardando
  // pagamento), sem-vencimento (perfil antigo) e bloqueado.
  function assinaturaInfo(perfil, agora) {
    const agoraMs = agora == null ? Date.now() : agora;
    if (!perfil) return { situacao: 'analise', status: 'analise', ate: null, diasRestantes: null };
    if (perfil.papel === 'administrador' && perfil.liberado)
      return { situacao: 'isento', status: 'isento', ate: null, diasRestantes: null };
    const status = perfil.statusPagamento || null;
    const testeAte = dataCampo(perfil, 'testeAte');
    const ate = dataAssinatura(perfil);
    if (!perfil.liberado) {
      // Bloqueado pelo administrador mantém o status que tinha; cadastro
      // novo (sem status) está em análise.
      const situacao = (status === 'teste' || status === 'pago') ? 'bloqueado' : 'analise';
      return { situacao, status: status || 'analise', ate: null, diasRestantes: null,
        testeAte, testeUsado: !!perfil.testeUsado || !!testeAte };
    }
    if (status === 'teste' || (!status && testeAte && !ate)) {
      if (!testeAte) return { situacao: 'analise', status: 'analise', ate: null, diasRestantes: null, testeUsado: true };
      const dias = Math.ceil((testeAte.getTime() - agoraMs) / 86400000);
      return { situacao: testeAte.getTime() > agoraMs ? 'teste' : 'teste-vencido',
        status: 'teste', ate: testeAte, testeAte, diasRestantes: dias, testeUsado: true,
        ...contadorAcesso(dataCampo(perfil, 'testeInicioEm'), testeAte, DIAS_TESTE, agoraMs) };
    }
    if (!ate) return { situacao: 'sem-vencimento', status: status || 'sem-vencimento',
      ate: null, diasRestantes: null, testeAte, testeUsado: !!perfil.testeUsado || !!testeAte };
    const dias = Math.ceil((ate.getTime() - agoraMs) / 86400000);
    const pagoEm = dataCampo(perfil, 'pagoEm');
    return { situacao: ate.getTime() > agoraMs ? 'pago' : 'vencida',
      status: ate.getTime() > agoraMs ? 'pago' : 'aguardando-pagamento',
      ate, testeAte, diasRestantes: dias, pagoEm,
      testeUsado: !!perfil.testeUsado || !!testeAte,
      ...contadorAcesso(pagoEm, ate, DIAS_PAGO, agoraMs) };
  }
  function historicoPagamentos(perfil) {
    const lista = perfil && Array.isArray(perfil.historicoPagamentos)
      ? perfil.historicoPagamentos : [];
    return lista.map(item => ({
      pagoEm: dataCampo(item, 'pagoEm'),
      ate: dataCampo(item, 'ate'),
      valor: Number(item && item.valor) || precoAtual,
      dias: Number(item && item.dias) || DIAS_PAGO
    })).filter(item => item.pagoEm)
      .sort((a, b) => b.pagoEm.getTime() - a.pagoEm.getTime());
  }

  window.LevRotaFirebase = {
    configurado,
    get precoMensalidade() { return precoAtual; },
    get precoTexto() { return 'R$ ' + precoAtual.toFixed(2).replace('.', ','); },
    async carregarPrecoMensalidade() {
      try {
        const { db, fsMod } = await carregar();
        const snap = await fsMod.getDoc(fsMod.doc(db, 'config', 'geral'));
        const v = snap.exists() ? precoValido(snap.data().precoMensalidade) : null;
        if (v) return guardarPreco(v);
      } catch (_) { /* regras antigas/sem rede: fica o padrão/conhecido */ }
      return precoAtual;
    },
    async salvarPrecoMensalidade(valor) {
      const v = precoValido(valor);
      if (!v) throw new Error('Valor da mensalidade inválido.');
      const { db, fsMod } = await carregar();
      await fsMod.setDoc(fsMod.doc(db, 'config', 'geral'), {
        precoMensalidade: v,
        atualizadoEm: fsMod.serverTimestamp()
      }, { merge: true });
      return guardarPreco(v);
    },
    diasTeste: DIAS_TESTE,
    diasPago: DIAS_PAGO,
    mesesPagoMax: MESES_PAGO_MAX,
    assinaturaInfo,
    historicoPagamentos,
    acessoLiberado(perfil) {
      if (!perfil || !perfil.liberado) return false;
      const situacao = assinaturaInfo(perfil).situacao;
      // Só entra: administrador isento, teste dentro dos 3 dias, pago
      // dentro dos 30 dias (e o perfil antigo sem vencimento, até o
      // administrador virar pago). Análise, teste vencido e mensalidade
      // vencida aguardam o administrador/pagamento.
      return situacao === 'isento' || situacao === 'teste'
        || situacao === 'pago' || situacao === 'sem-vencimento';
    },
    // Administrador habilita o período de teste de 3 dias (uma vez só,
    // a partir da análise). Depois dele, só com pagamento.
    async habilitarTeste(uid) {
      const { db, fsMod } = await carregar();
      const ate = new Date(Date.now() + DIAS_TESTE * 86400000);
      await fsMod.updateDoc(fsMod.doc(db, 'usuarios', uid), {
        liberado: true,
        statusPagamento: 'teste',
        testeUsado: true,
        testeInicioEm: fsMod.serverTimestamp(),
        testeAte: ate,
        assinaturaAtualizadaEm: fsMod.serverTimestamp()
      });
      return ate;
    },
    // Administrador vira pago ao receber o pagamento, pelo prazo que a
    // pessoa pagou: de 1 mês até 1 ano (1 a 12 meses de 30 dias). A
    // contagem começa no dia desta alteração e o pagamento fica no
    // histórico (dia/mês em que virou pago, prazo e valor) para controle.
    async marcarPago(uid, perfilAtual, meses) {
      const { db, fsMod } = await carregar();
      const mesesPago = Math.min(MESES_PAGO_MAX, Math.max(1, Math.floor(Number(meses) || 1)));
      const dias = mesesPago * DIAS_PAGO;
      await this.carregarPrecoMensalidade();
      const valor = Math.round(precoAtual * mesesPago * 100) / 100;
      const agora = new Date();
      const ate = new Date(agora.getTime() + dias * 86400000);
      const historico = (perfilAtual && Array.isArray(perfilAtual.historicoPagamentos)
        ? perfilAtual.historicoPagamentos.slice() : []);
      historico.push({ pagoEm: agora, ate, valor, dias, meses: mesesPago });
      await fsMod.updateDoc(fsMod.doc(db, 'usuarios', uid), {
        liberado: true,
        statusPagamento: 'pago',
        pagoEm: fsMod.serverTimestamp(),
        assinaturaAte: ate,
        assinaturaValor: valor,
        assinaturaAtualizadaEm: fsMod.serverTimestamp(),
        historicoPagamentos: historico.slice(-240)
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
        statusPagamento: data.getTime() > Date.now() ? 'pago' : 'aguardando-pagamento',
        assinaturaAte: data,
        assinaturaValor: precoAtual,
        assinaturaAtualizadaEm: fsMod.serverTimestamp()
      });
      return data;
    },
    mensagemErro,
    erroTransitorio,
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
      // Link ja expirado ao clicar (20:20): pedir de novo invalida o
      // link anterior, entao envio duplicado (toque duplo, clicar de
      // novo achando que nao foi) mata o e-mail que a pessoa abre.
      // Um envio por e-mail a cada 60s; repetido nao manda outro.
      const chave = String(email || '').trim().toLowerCase();
      const agora = Date.now();
      if (ultimoReset.email === chave && agora - ultimoReset.quando < 60000)
        return { jaEnviado: true };
      ultimoReset = { email: chave, quando: agora };
      try {
        const { auth, authMod } = await carregar();
        auth.languageCode = 'pt-BR';
        const voltar = (typeof location !== 'undefined' && location.origin)
          ? location.origin + location.pathname : undefined;
        await authMod.sendPasswordResetEmail(auth, email,
          voltar ? { url: voltar, handleCodeInApp: false } : undefined);
        return { jaEnviado: false };
      } catch (e) {
        ultimoReset = { email: '', quando: 0 };
        throw e;
      }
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
      await comRetentativa(() => fsMod.setDoc(fsMod.doc(db, 'sessoes', user.uid + '__' + sessaoId), {
        uid: user.uid,
        sessaoId,
        aparelho: ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || 'Aparelho').slice(0, 80),
        iniciadoEm: fsMod.serverTimestamp(),
        vistoEm: fsMod.serverTimestamp()
      }));
      await comRetentativa(() => this.encerrarExcessoSessoes(user.uid, limite || 1));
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
