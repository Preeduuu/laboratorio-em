// Camada de dados: migração do modo demonstração e o adaptador do Firebase com um SDK de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalStore } from '../js/data/local-store.js';
import { createFirebaseStore } from '../js/data/firebase-store.js';
import { modoDeTeste } from '../js/config/app-config.js';
import { gerarSeed } from '../js/data/seed.js';

test('modo de teste: segue a configuração, e ?real ou ?teste no endereço mandam mais', () => {
  assert.deepEqual([modoDeTeste('', true), modoDeTeste('', false), modoDeTeste('?v=3', false)], [true, false, false]);
  assert.equal(modoDeTeste('?real', true), false);
  assert.equal(modoDeTeste('?teste', false), true);
});

const memoria = (ini = {}) => { const m = new Map(Object.entries(ini)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('dados salvos antes das turmas: migra sozinho e preserva estoque, registros e status', async () => {
  const velho = gerarSeed();
  delete velho.turmas;
  velho.aulas.forEach((a) => { delete a.turmaId; delete a.professorId; });
  const mem = memoria({ 'labaulas:v1': JSON.stringify(velho) });
  const s = createLocalStore(mem, memoria());
  assert.deepEqual((await s.listarTurmas()).map((t) => t.id).sort(), ['fisica-iii-t01', 'fisica-iii-t02']);
  const aulas = await s.listarAulas();
  assert.ok(aulas.every((a) => a.turmaId));
  assert.deepEqual(aulas.map((a) => a.status), [...velho.aulas].sort((a, b) => a.data.localeCompare(b.data)).map((a) => a.status));
  assert.deepEqual(await s.listarItens(), velho.itens);
  assert.equal((await s.listarMovimentos()).length, velho.movimentos.length);
});

test('registro com vínculo muda o estoque e o desfazer devolve', async () => {
  const s = createLocalStore(memoria(), memoria());
  const antes = (await s.obterItem('multimetro')).qtd;
  const id = await s.registrarMovimento({ itemId: 'multimetro', tipo: 'retirada', qtd: 2, professor: 'X', data: '2027-01-01', turmaId: 'fisica-iii-t01' });
  assert.equal((await s.obterItem('multimetro')).qtd, antes - 2);
  assert.equal((await s.listarMovimentos()).find((m) => m.id === id).turmaId, 'fisica-iii-t01');
  await s.anularMovimento(id);
  assert.equal((await s.obterItem('multimetro')).qtd, antes);
});

/** SDK falso: guarda em memória e, com `regrasAntigas`, recusa turmas e campos novos como o Firestore faria. */
function sdkFalso({ regrasAntigas = false } = {}) {
  const docs = new Map(); let n = 0;
  const negar = () => { throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }); };
  const conferir = (caminho, d) => { if (regrasAntigas && (caminho.startsWith('turmas/') || 'turmaId' in d || 'professorId' in d)) negar(); };
  const snap = (p) => ({ id: p.split('/')[1], exists: () => docs.has(p), data: () => ({ ...docs.get(p) }) });
  const fs = {
    getFirestore: () => ({}), collection: (_, c) => ({ c }), query: (c) => c, where() {}, orderBy() {}, limit() {}, serverTimestamp: () => 0,
    doc: (a, c, id) => (id ? `${c}/${id}` : `${a.c}/novo${++n}`),
    getDoc: async (p) => snap(p),
    getDocs: async ({ c }) => { if (regrasAntigas && c === 'turmas') negar(); return { docs: [...docs.keys()].filter((k) => k.startsWith(`${c}/`)).map(snap) }; },
    setDoc: async (p, d) => { conferir(p, d); docs.set(p, d); },
    addDoc: async ({ c }, d) => { conferir(`${c}/`, d); const id = `novo${++n}`; docs.set(`${c}/${id}`, d); return { id }; },
    runTransaction: async (_, fn) => {
      const g = [];
      await fn({ get: async (p) => snap(p), set: (p, d) => g.push([p, d, false]), update: (p, d) => g.push([p, d, true]) });
      g.forEach(([p, d]) => conferir(p, d));
      g.forEach(([p, d, junta]) => docs.set(p, junta ? { ...docs.get(p), ...d } : d));
    },
    writeBatch: () => { const g = []; return { set: (p, d) => g.push([p, d]), update: (p, d) => g.push([p, { ...docs.get(p), ...d }]), commit: async () => g.forEach(([p, d]) => docs.set(p, d)) }; },
  };
  const auth = { authStateReady: async () => {}, currentUser: { uid: 'aluno', isAnonymous: true } };
  return { docs, sdk: { app: { initializeApp: () => ({}) }, firestore: fs, auth: { getAuth: () => auth } } };
}
const MOV = { itemId: 'cabo', tipo: 'retirada', qtd: 2, professor: 'Ana', data: '2027-01-01', professorId: 'p1', turmaId: 't1' };

test('Firebase com regras novas: registro guarda o vínculo', async () => {
  const f = sdkFalso(); f.docs.set('items/cabo', { nome: 'Cabo', qtd: 5 });
  const s = await createFirebaseStore({}, { sdk: f.sdk });
  await s.registrarMovimento(MOV);
  assert.equal(f.docs.get('items/cabo').qtd, 3);
  const [mov] = [...f.docs].filter(([k]) => k.startsWith('movimentos/')).map(([, d]) => d);
  assert.deepEqual([mov.turmaId, mov.professorId, mov.qtdAntes], ['t1', 'p1', 5]);
});

test('Firebase com regras ANTIGAS: o registro do QR entra mesmo assim, uma vez só', async () => {
  const f = sdkFalso({ regrasAntigas: true }); f.docs.set('items/cabo', { nome: 'Cabo', qtd: 5 });
  const s = await createFirebaseStore({}, { sdk: f.sdk });
  assert.deepEqual(await s.listarTurmas(), []);
  await s.registrarMovimento(MOV);
  assert.equal(f.docs.get('items/cabo').qtd, 3);
  const movs = [...f.docs.keys()].filter((k) => k.startsWith('movimentos/'));
  assert.equal(movs.length, 1);
  assert.ok(!('turmaId' in f.docs.get(movs[0])));
  await s.enviarPedido({ nome: 'Reostato', turmaId: 't1' });
  await assert.rejects(s.registrarMovimento({ ...MOV, qtd: 9 }), /insuficiente/);
});

test('Firebase: conexão que cai não vira lista vazia', async () => {
  const f = sdkFalso(); f.docs.set('items/cabo', { nome: 'Cabo', qtd: 5 });
  const servidor = f.sdk.firestore.getDocs;
  let quedas = 1;
  f.sdk.firestore.getDocs = async () => ({ docs: [], empty: true, metadata: { fromCache: true } });
  f.sdk.firestore.getDocsFromServer = async (q) => { if (quedas-- > 0) throw Object.assign(new Error('offline'), { code: 'unavailable' }); return servidor(q); };
  const s = await createFirebaseStore({}, { sdk: f.sdk, esperas: [0, 0] });
  assert.deepEqual((await s.listarItens()).map((i) => i.nome), ['Cabo']); // voltou na 2ª tentativa
  quedas = 9;
  await assert.rejects(s.listarItens(), /Sem conexão/); // não voltou: avisa, em vez de mostrar vazio
});

test('Firebase: migração grava turmas e liga aulas sem apagar os outros campos', async () => {
  const f = sdkFalso(); f.docs.set('aulas/a1', { turma: 'T', status: 'separada' });
  const s = await createFirebaseStore({}, { sdk: f.sdk });
  await s.aplicarMigracao({ turmas: [{ id: 't', nome: 'T' }], aulas: [{ id: 'a1', turmaId: 't' }] });
  assert.deepEqual(f.docs.get('aulas/a1'), { turma: 'T', status: 'separada', turmaId: 't' });
  assert.equal((await s.listarTurmas())[0].nome, 'T');
});
