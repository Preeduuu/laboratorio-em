import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { procurar, quaseIgual } from '../js/core/busca.js';
import { anotarRegistro, devolucaoDe, kitDaBancada, lerEtiqueta, quantosComigo, registrosDeAvaria } from '../js/core/comigo.js';
import { materiaisEmDisputa } from '../js/core/aulas.js';
import { comOQueVolta, relatorioReposicao } from '../js/core/stock.js';
import { contaDaPratica, ensaiar, INICIO } from '../js/core/ensaio.js';
import { faixasDoResistor } from '../js/ui/figuras.js';
import { gerarSeed } from '../js/data/seed.js';
import { createLocalStore } from '../js/data/local-store.js';

const { itens } = gerarSeed();
const achar = (q) => procurar(itens, q, (i) => [i.nome, i.categoria, i.especificacoes]).map((i) => i.id);

test('busca: ordem livre, sem acento, apelido e um erro de digitação', () => {
  assert.deepEqual(achar('espiras bobina 600'), ['bob600']);
  assert.equal(achar('multimetro')[0], 'multimetro');
  assert.equal(achar('mutimetro')[0], 'multimetro'); // faltou uma letra
  assert.equal(achar('capasitor')[0], 'cap100u'); // letra trocada
  assert.deepEqual(new Set(achar('fio').slice(0, 2)), new Set(['cabobanana', 'cabojacare']));
  assert.deepEqual(achar('100 resistor')[0], 'res100');
  assert.deepEqual(achar('xyzw'), []);
  assert.equal(achar('  ').length, itens.length);
  assert.ok(quaseIgual('cabo', 'caob') && !quaseIgual('cabo', 'bobina'));
});

const ret = (itemId, qtd, extra = {}) => ({ itemId, tipo: 'retirada', qtd, data: '2027-03-10', professor: 'Ana', professorId: 'p1', ...extra });

test('está comigo: soma, devolve e desfaz', () => {
  let l = anotarRegistro([], ret('cabo', 3, { aulaId: 'a1' }));
  l = anotarRegistro(l, ret('cabo', 2)); // outra vez, fora de aula
  assert.equal(quantosComigo(l, 'cabo'), 5);
  const dev = devolucaoDe(l[0], 3, '2027-03-11');
  assert.deepEqual([dev.tipo, dev.professor, dev.aulaId], ['devolucao', 'Ana', 'a1']);
  l = anotarRegistro(l, dev);
  assert.deepEqual(l.map((x) => [x.aulaId, x.qtd]), [[undefined, 2]]);
  assert.equal(quantosComigo(anotarRegistro(l, dev, -1), 'cabo'), 5); // desfazer a devolução
  assert.deepEqual(anotarRegistro(l, { ...dev, qtd: 99 }), []); // devolver a mais não fica negativo
  assert.deepEqual(anotarRegistro(l, ret('cabo', 1, { tipo: 'falta' })), l);
});

test('quebrou o que estava comigo: o estoque perde uma peça, não duas', async () => {
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  const store = createLocalStore(mem(), mem());
  const antes = (await store.obterItem('multimetro')).qtd;
  const pegou = ret('multimetro', 2);
  await store.registrarMovimento(pegou);
  let comigo = anotarRegistro([], pegou);
  const movs = registrosDeAvaria({ ...pegou, tipo: 'avaria', qtd: 1 }, comigo);
  assert.deepEqual(movs.map((m) => [m.tipo, m.qtd]), [['devolucao', 1], ['avaria', 1]]);
  for (const m of movs) { await store.registrarMovimento(m); comigo = anotarRegistro(comigo, m); }
  assert.equal(quantosComigo(comigo, 'multimetro'), 1);
  await store.registrarMovimento(devolucaoDe(comigo[0], 1, '2027-03-10'));
  assert.equal((await store.obterItem('multimetro')).qtd, antes - 1);
  // sem nada comigo, a avaria sai direto do armário
  assert.equal(registrosDeAvaria({ ...pegou, tipo: 'avaria' }, []).length, 1);
});

test('kit da bancada: pega o que tem e separa o que falta', () => {
  const exp = { materiais: [{ itemId: 'a', qtdPorBancada: 2 }, { itemId: 'b', qtdPorBancada: 4 }, { itemId: 'apagado', qtdPorBancada: 1 }] };
  const porId = new Map([['a', { id: 'a', qtd: 9 }], ['b', { id: 'b', qtd: 3 }]]);
  assert.deepEqual(kitDaBancada(exp, porId).map((k) => [k.item.id, k.pegar, k.falta]), [['a', 2, 0], ['b', 3, 1]]);
  assert.deepEqual(kitDaBancada(null, porId), []);
});

test('etiqueta: só aceita endereço de registro', () => {
  assert.equal(lerEtiqueta('https://preeduuu.github.io/laboratorio-em/#registrar-bob600'), 'bob600');
  assert.equal(lerEtiqueta('https://preeduuu.github.io/laboratorio-em/#registrar'), '');
  assert.equal(lerEtiqueta('https://exemplo.com/promo'), null);
  assert.equal(lerEtiqueta('#registrar-%E0%A4%A'), null); // código estragado
});

test('duas aulas juntas: avisa só o material que não dá para as duas', () => {
  const exps = [{ id: 'e', bancadas: 2, materiais: [{ itemId: 'a', qtdPorBancada: 2 }, { itemId: 'b', qtdPorBancada: 1 }] }];
  const porId = new Map([['a', { nome: 'A', qtd: 6 }], ['b', { nome: 'B', qtd: 6 }]]);
  const aula = (id, ini, fim) => ({ id, data: '2027-03-10', horaInicio: ini, horaFim: fim, experimentoId: 'e', bancadas: 2 });
  assert.deepEqual(materiaisEmDisputa(aula('x', '08:00', '10:00'), [aula('y', '09:00', '11:00')], exps, porId), [{ itemId: 'a', nome: 'A', precisa: 8, tem: 6 }]);
  assert.deepEqual(materiaisEmDisputa(aula('x', '08:00', '09:00'), [aula('y', '09:00', '11:00')], exps, porId), []);
});

test('material emprestado não vira compra; depois de 30 dias vira', () => {
  const agora = new Date(2027, 2, 10, 12).getTime();
  const item = { id: 'm', nome: 'Multímetro', qtd: 2, minimo: 6, precoUnit: 100 };
  const saiu = (data) => [{ itemId: 'm', tipo: 'retirada', qtd: 4, professor: 'Ana', data }];
  assert.deepEqual(comOQueVolta([item], saiu('2027-03-09'), agora).map((i) => [i.qtd, i.noArmario, i.fora]), [[6, 2, 4]]);
  const linha = (movs) => relatorioReposicao([item], [], movs, agora)[0];
  assert.equal(linha(saiu('2027-03-09')).sugestao, 0);
  assert.equal(linha(saiu('2027-01-09')).sugestao, 4);
  assert.equal(linha([]).item.qtd, 2); // a quantidade do armário continua intacta
});

test('sem internet: todo arquivo do app está na lista do service worker', () => {
  const raiz = new URL('../', import.meta.url);
  const sw = readFileSync(new URL('sw.js', raiz), 'utf8');
  const js = readdirSync(new URL('js', raiz), { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.js'));
  assert.deepEqual(js.filter((f) => !sw.includes(`'./js/${f}'`)), []);
});

test('ensaio do "Como funciona" faz a mesma conta do estoque', () => {
  const pegou = ensaiar(INICIO, 'retirada', 2);
  assert.deepEqual(pegou, { armario: 3, comigo: 2, quebrados: 0 });
  assert.deepEqual(ensaiar(pegou, 'devolucao', 9), INICIO); // não devolve mais do que pegou
  assert.deepEqual(ensaiar(pegou, 'avaria', 3), { armario: 2, comigo: 0, quebrados: 3 }); // primeiro o que está na mão
  assert.deepEqual(ensaiar(pegou, 'falta', 4), pegou);
  assert.deepEqual([contaDaPratica(4, 2, 8), contaDaPratica(6, 2, 8)], [{ precisa: 8, falta: 0 }, { precisa: 12, falta: 4 }]);
});

test('faixas de cor do resistor seguem o valor do nome', () => {
  assert.deepEqual(faixasDoResistor('Resistor 100 Ω'), [1, 0, 1]); // marrom, preto, marrom
  assert.deepEqual(faixasDoResistor('Resistor 1 kΩ'), [1, 0, 2]); // marrom, preto, vermelho
  assert.deepEqual(faixasDoResistor('Resistor 4,7 kΩ'), [4, 7, 2]); // amarelo, violeta, vermelho
  assert.deepEqual(faixasDoResistor('Resistor 10 Ω'), [1, 0, 0]);
});
