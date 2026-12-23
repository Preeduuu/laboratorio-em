// Adaptador de dados FIREBASE (Firestore + Auth). Mesma interface do local-store.js.
// No navegador, o SDK vem do CDN oficial (gstatic): sem build, funciona direto no GitHub Pages.
// Nos testes (Node + emulador), o SDK é passado pelo parâmetro `sdk`.

import { novaQuantidade, efeitoNoEstoque } from '../core/stock.js';
import { diasAtrasISO } from '../core/dates.js';

const VERSAO_SDK = '13.2.0';
const CDN = `https://www.gstatic.com/firebasejs/${VERSAO_SDK}`;
// ECONOMIA DE LEITURAS (plano gratuito = 50 mil leituras/dia): cada registro baixado conta 1 leitura.
// Por padrão só vêm os últimos 120 dias (as contas do painel usam no máximo 90), e o resultado fica
// guardado na memória por alguns minutos para não baixar tudo de novo a cada troca de tela.
const DIAS_PADRAO = 120;
const VALIDADE_CACHE = 5 * 60 * 1000;
const ESPERAS_REDE = [400, 1200, 2500]; // ms entre as novas tentativas quando a conexão cai

export async function createFirebaseStore(config, { useEmulators = false, sdk = null, entrarAntes = null, esperas = ESPERAS_REDE } = {}) {
  const [{ initializeApp }, fs, au] = sdk
    ? [sdk.app, sdk.firestore, sdk.auth]
    : await Promise.all([import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-firestore.js`), import(`${CDN}/firebase-auth.js`)]);

  const app = initializeApp(config, sdk ? `teste-${Math.random()}` : undefined);
  // Cache local no navegador: a lista abre mesmo com o Wi-Fi do lab ruim. (No Node não existe IndexedDB.)
  const db = typeof indexedDB !== 'undefined'
    ? fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) })
    : fs.getFirestore(app);
  const auth = au.getAuth(app);
  if (useEmulators) {
    fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    au.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }

  await auth.authStateReady();
  if (entrarAntes) await entrarAntes(auth, au); // só nos testes
  // Alunos entram anonimamente (sem login); professores entram com Google.
  if (!auth.currentUser) await au.signInAnonymously(auth);
  let admin = await checarAdmin();

  async function checarAdmin() {
    const u = auth.currentUser;
    if (!u || u.isAnonymous) return false;
    const ref = fs.doc(db, 'admins', u.uid);
    try { return (await completo(() => fs.getDoc(ref), () => fs.getDocFromServer(ref), (s) => !s.exists())).exists(); } catch { return false; }
  }

  /**
   * Quando a conexão cai, o Firestore responde com o que tem guardado, mesmo que seja nada: a lista
   * viria vazia, como se o laboratório não tivesse materiais. Vazio sem confirmação do servidor não vale:
   * tenta de novo e, se continuar sem rede, dá erro.
   */
  async function completo(ler, lerDoServidor, vazio) {
    let erro;
    try {
      const s = await ler();
      if (!s.metadata?.fromCache || !vazio(s)) return s;
    } catch (e) { if (!semRede(e)) throw e; erro = e; }
    for (const ms of esperas) {
      await new Promise((ok) => setTimeout(ok, ms));
      try { return await lerDoServidor(); } catch (e) { if (!semRede(e)) throw e; erro = e; }
    }
    throw Object.assign(new Error('Sem conexão com a internet. Confira o Wi-Fi e tente de novo.'), { code: 'unavailable', cause: erro });
  }

  const col = (nome) => fs.collection(db, nome);
  const lerTodos = async (q) => (await completo(() => fs.getDocs(q), () => fs.getDocsFromServer(q), (s) => s.empty))
    .docs.map((d) => normalizar({ id: d.id, ...d.data() }));
  const semId = ({ id, ...resto }) => resto;
  const ordenarMov = (l) => l.sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm || 0) - (a.criadoEm || 0));
  let cacheMov = null; // { desde, lista, em }
  const invalidar = () => { cacheMov = null; };

  async function gravarMovimento(mov) {
    invalidar();
    const itemRef = fs.doc(db, 'items', mov.itemId);
    const movRef = fs.doc(col('movimentos'));
    await fs.runTransaction(db, async (tx) => {
      const snap = await tx.get(itemRef);
      if (!snap.exists()) throw new Error('Item não encontrado.');
      const item = snap.data();
      const nova = novaQuantidade(item.qtd, mov.tipo, mov.qtd);
      if (nova < 0) throw new Error(`Estoque insuficiente (há ${item.qtd}).`);
      tx.set(movRef, limparUndefined({ ...mov, itemNome: item.nome, qtdAntes: item.qtd, uid: auth.currentUser.uid, criadoEm: fs.serverTimestamp() }));
      if (nova !== item.qtd || (mov.tipo === 'entrada' && mov.precoUnit != null)) {
        const upd = { qtd: nova, atualizadoEm: fs.serverTimestamp(), ultimoMov: movRef.id };
        if (mov.tipo === 'entrada' && mov.precoUnit != null) upd.precoUnit = mov.precoUnit;
        tx.update(itemRef, upd);
      }
    });
    return movRef.id;
  }

  return {
    modo: 'firebase',
    usuario: () => {
      const u = auth.currentUser;
      return { nome: u?.isAnonymous ? 'Visitante' : (u?.displayName || u?.email), uid: u?.uid, admin };
    },
    podeEditar: () => admin,
    async entrarAdmin() {
      await au.signInWithPopup(auth, new au.GoogleAuthProvider());
      admin = await checarAdmin();
      return admin;
    },
    async sair() { await au.signOut(auth); await au.signInAnonymously(auth); admin = false; },

    listarItens: () => lerTodos(col('items')),
    async obterItem(id) {
      const s = await fs.getDoc(fs.doc(db, 'items', id));
      return s.exists() ? normalizar({ id: s.id, ...s.data() }) : null;
    },
    async salvarItem(item) {
      const dados = limparUndefined({ ...semId(item), atualizadoEm: fs.serverTimestamp() });
      if (item.id) { await fs.setDoc(fs.doc(db, 'items', item.id), dados, { merge: true }); return item.id; }
      const ref = await fs.addDoc(col('items'), { ...dados, criadoEm: fs.serverTimestamp() });
      return ref.id;
    },
    async excluirItem(id) {
      await fs.deleteDoc(fs.doc(db, 'items', id));
      await fs.deleteDoc(fs.doc(db, 'fotos', id)).catch(() => {});
    },

    /**
     * Registros a partir de `desde` (AAAA-MM-DD). Padrão: últimos 120 dias (DIAS_PADRAO).
     * Registros anulados só vêm com incluirAnulados: true (tela de Registros).
     */
    async listarMovimentos({ itemId, desde = diasAtrasISO(DIAS_PADRAO), incluirAnulados = false } = {}) {
      let lista;
      if (itemId) {
        lista = await lerTodos(fs.query(col('movimentos'), fs.where('itemId', '==', itemId)));
      } else if (cacheMov && cacheMov.desde <= desde && Date.now() - cacheMov.em < VALIDADE_CACHE) {
        lista = cacheMov.lista.filter((m) => m.data >= desde); // já temos na memória: 0 leituras
      } else {
        lista = await lerTodos(fs.query(col('movimentos'), fs.where('data', '>=', desde), fs.orderBy('data', 'desc')));
        cacheMov = { desde, lista, em: Date.now() };
      }
      return ordenarMov([...(incluirAnulados ? lista : lista.filter((m) => !m.anulado))]);
    },
    /**
     * Transação: lê a qtd atual, valida e grava o movimento + a nova qtd juntos (veja gravarMovimento).
     * Se as regras publicadas ainda forem as antigas, elas recusam os campos novos (turma, aula…):
     * nesse caso grava sem eles, porque o registro do aluno não pode se perder numa atualização.
     * O item guarda `ultimoMov` = id do movimento; a regra de segurança confere que a mudança
     * de quantidade bate exatamente com esse movimento (aluno não consegue mexer na qtd "na mão").
     */
    async registrarMovimento(mov) {
      try { return await gravarMovimento(mov); }
      catch (e) {
        const simples = semContexto(mov);
        if (!semPermissao(e) || Object.keys(simples).length === Object.keys(mov).length) throw e;
        return gravarMovimento(simples);
      }
    },
    /**
     * Anula um registro e devolve a quantidade ao que era antes.
     * Aluno: só o próprio registro e só nos 2 primeiros minutos (botão Desfazer).
     * Professor: qualquer registro, com motivo.
     */
    async anularMovimento(id, motivo = 'Desfeito por quem registrou') {
      invalidar();
      const movRef = fs.doc(db, 'movimentos', id);
      await fs.runTransaction(db, async (tx) => {
        const ms = await tx.get(movRef);
        if (!ms.exists()) throw new Error('Registro não encontrado.');
        const m = ms.data();
        if (m.anulado) throw new Error('Este registro já foi anulado.');
        const itemRef = fs.doc(db, 'items', m.itemId);
        const is = await tx.get(itemRef);
        const efeito = efeitoNoEstoque(m);
        tx.update(movRef, { anulado: true, anuladoEm: fs.serverTimestamp(), motivoAnulacao: motivo, anuladoPor: auth.currentUser.uid });
        if (is.exists() && efeito !== 0) {
          const nova = is.data().qtd - efeito;
          if (nova < 0) throw new Error('Não dá para anular: o estoque ficaria negativo.');
          tx.update(itemRef, { qtd: nova, atualizadoEm: fs.serverTimestamp(), ultimoMov: id });
        }
      });
    },

    listarExperimentos: () => lerTodos(col('experimentos')),
    async salvarExperimento(exp) {
      const ref = exp.id ? fs.doc(db, 'experimentos', exp.id) : fs.doc(col('experimentos'));
      await fs.setDoc(ref, semId(exp));
      return ref.id;
    },
    excluirExperimento: (id) => fs.deleteDoc(fs.doc(db, 'experimentos', id)),

    async listarProfessores() {
      return (await lerTodos(col('professores'))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    },
    async salvarProfessor(p) {
      const ref = p.id ? fs.doc(db, 'professores', p.id) : fs.doc(col('professores'));
      await fs.setDoc(ref, { ativo: true, ...semId(p) });
      return ref.id;
    },
    excluirProfessor: (id) => fs.deleteDoc(fs.doc(db, 'professores', id)),

    /** `desde` (AAAA-MM-DD): o celular do aluno só baixa as aulas recentes, não o ano todo. */
    async listarAulas({ desde } = {}) {
      return (await lerTodos(desde ? fs.query(col('aulas'), fs.where('data', '>=', desde)) : col('aulas'))).sort((a, b) => a.data.localeCompare(b.data));
    },
    async salvarAula(aula) {
      const ref = aula.id ? fs.doc(db, 'aulas', aula.id) : fs.doc(col('aulas'));
      await fs.setDoc(ref, semId(aula));
      return ref.id;
    },
    excluirAula: (id) => fs.deleteDoc(fs.doc(db, 'aulas', id)),

    // Com as regras antigas a coleção não pode ser lida: sem turmas, o app se comporta como antes delas.
    async listarTurmas() {
      try { return await lerTodos(col('turmas')); }
      catch (e) { if (semPermissao(e)) return []; throw e; }
    },
    async salvarTurma(turma) {
      const ref = turma.id ? fs.doc(db, 'turmas', turma.id) : fs.doc(col('turmas'));
      await fs.setDoc(ref, limparUndefined(semId(turma)));
      return ref.id;
    },
    /** Turmas novas + turmaId das aulas antigas, em lotes (o Firestore aceita até 500 gravações por lote). */
    async aplicarMigracao({ turmas, aulas }) {
      const gravacoes = [
        ...turmas.map((t) => (lote) => lote.set(fs.doc(db, 'turmas', t.id), semId(t))),
        ...aulas.map((a) => (lote) => lote.update(fs.doc(db, 'aulas', a.id), { turmaId: a.turmaId })),
      ];
      for (let i = 0; i < gravacoes.length; i += 400) {
        const lote = fs.writeBatch(db);
        gravacoes.slice(i, i + 400).forEach((g) => g(lote));
        await lote.commit();
      }
    },

    // Pedidos de material que não estava na lista (caixa de entrada do professor)
    async listarPedidos() {
      return (await lerTodos(col('pedidosItem'))).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0));
    },
    async enviarPedido(p) {
      const gravar = (x) => fs.addDoc(col('pedidosItem'), limparUndefined({ ...x, status: 'pendente', uid: auth.currentUser.uid, criadoEm: fs.serverTimestamp() }));
      try { return (await gravar(p)).id; }
      catch (e) { if (!semPermissao(e)) throw e; return (await gravar(semContexto(p))).id; }
    },
    resolverPedido: (id, resolucao) => fs.updateDoc(fs.doc(db, 'pedidosItem', id), limparUndefined({ ...resolucao, resolvidoEm: fs.serverTimestamp() })),
    async listarContagens() {
      return (await lerTodos(col('contagens'))).sort((a, b) => b.data.localeCompare(a.data));
    },
    async salvarContagem(c) {
      const ref = await fs.addDoc(col('contagens'), limparUndefined({ ...c, uid: auth.currentUser.uid, criadoEm: fs.serverTimestamp() }));
      return ref.id;
    },

    salvarFoto: (id, dataUrl) => fs.setDoc(fs.doc(db, 'fotos', id), { dataUrl }),
    async obterFoto(id) {
      const s = await fs.getDoc(fs.doc(db, 'fotos', id));
      return s.exists() ? s.data().dataUrl : null;
    },
    removerFoto: (id) => fs.deleteDoc(fs.doc(db, 'fotos', id)),

    /** Tempo real: avisa quando itens, registros recentes ou agenda mudam. */
    observar(fn) {
      let t;
      const avisar = () => { clearTimeout(t); t = setTimeout(fn, 250); };
      // A 1ª resposta de cada escuta é o estado atual, não uma mudança: ignorada.
      const ignorarPrimeira = (cb) => { let primeira = true; return (snap) => { if (primeira) { primeira = false; return; } cb(snap); }; };
      const u1 = fs.onSnapshot(col('items'), ignorarPrimeira(avisar));
      // Registros novos/alterados entram direto na memória (sem baixar os 120 dias de novo).
      const u2 = fs.onSnapshot(fs.query(col('movimentos'), fs.orderBy('data', 'desc'), fs.limit(50)), ignorarPrimeira((snap) => {
        if (cacheMov) {
          for (const ch of snap.docChanges()) {
            const doc = normalizar({ id: ch.doc.id, ...ch.doc.data() });
            cacheMov.lista = cacheMov.lista.filter((m) => m.id !== doc.id);
            if (ch.type !== 'removed' && doc.data >= cacheMov.desde) cacheMov.lista.push(doc);
          }
        }
        avisar();
      }));
      const u3 = fs.onSnapshot(col('aulas'), ignorarPrimeira(avisar));
      const u4 = fs.onSnapshot(col('turmas'), ignorarPrimeira(avisar), () => {}); // regras antigas: só não atualiza sozinho
      return () => { clearTimeout(t); u1(); u2(); u3(); u4(); };
    },

    /** Encerra a conexão (usado nos testes). */
    async encerrar() { await fs.terminate(db); },
  };
}

// Timestamps do Firestore viram milissegundos para o resto do app.
function normalizar(obj) {
  for (const k of ['criadoEm', 'atualizadoEm', 'anuladoEm', 'resolvidoEm']) if (obj[k]?.toMillis) obj[k] = obj[k].toMillis();
  return obj;
}
const semPermissao = (e) => e?.code === 'permission-denied';
const semRede = (e) => e?.code === 'unavailable';
/** O registro sem os campos que ligam à turma, no formato que as regras antigas aceitam. */
function semContexto({ professorId, turmaId, experimentoId, aulaId, ...resto }) { return resto; }
function limparUndefined(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}
