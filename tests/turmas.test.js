import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/core/turmas.js';
import { relatorioReposicao, proximasAulas, aulasComFalta } from '../js/core/stock.js';
import { registrosDoPosAula } from '../js/core/aulas.js';
import { movimentoDoPedido } from '../js/core/pedidos.js';
import { montarRelatorio } from '../js/core/relatorio.js';
import { gerarSeed } from '../js/data/seed.js';

const AGORA = new Date(2027, 2, 10, 14, 30); // qua, 10/03/2027, 14:30
const ms = AGORA.getTime();
const item = (id, qtd, minimo = 0) => ({ id, nome: id, qtd, minimo, precoUnit: 1 });
const exp = (id, bancadas, mats) => ({ id, nome: id, bancadas, ativo: true, materiais: Object.entries(mats).map(([itemId, qtdPorBancada]) => ({ itemId, qtdPorBancada })) });
const turma = (id, experimentoIds, extra = {}) => ({ id, nome: id, professorId: 'p1', professor: 'Ana', experimentoIds, ativa: true, ...extra });
const aula = (id, data, experimentoId, extra = {}) => ({ id, data, experimentoId, bancadas: 2, professorId: 'p1', professor: 'Ana', turmaId: 't1', ...extra });

test('id e nome da turma', () => {
  assert.equal(T.idDaTurma('Física III — T01'), 'fisica-iii-t01');
  assert.equal(T.idDaTurma('  FISICA III - t01 '), 'fisica-iii-t01');
  assert.deepEqual(T.separarNome('Física III — T01'), { disciplina: 'Física III', codigo: 'T01' });
  assert.deepEqual(T.separarNome('Eletrotécnica'), { disciplina: 'Eletrotécnica', codigo: '' });
  assert.deepEqual(T.separarNome('Pré-Cálculo'), { disciplina: 'Pré-Cálculo', codigo: '' });
});

test('vínculo com o professor: id manda; sem id, vale o nome', () => {
  const ana = { id: 'p1', nome: 'Profa. Ana' };
  assert.ok(T.ehDoProfessor({ professorId: 'p1', professor: 'nome antigo' }, ana));
  assert.ok(!T.ehDoProfessor({ professorId: 'p2', professor: 'Profa. Ana' }, ana));
  assert.ok(T.ehDoProfessor({ professor: 'profa. ana ' }, ana));
  assert.ok(!T.ehDoProfessor({}, ana));
});

test('materiais da turma: maior demanda, bancadas da próxima aula e estado', () => {
  const exps = [exp('e1', 4, { cabo: 2, mult: 1 }), exp('e2', 1, { cabo: 3 })];
  const itens = [item('cabo', 7), item('mult', 2, 5)];
  const t = turma('t1', ['e1', 'e2']);
  const sem = T.materiaisDaTurma(t, { experimentos: exps, aulas: [], itens }, ms);
  assert.deepEqual(sem.map((m) => [m.nome, m.precisa, m.estado]), [['cabo', 8, 'falta'], ['mult', 4, 'falta']]);
  const com = T.materiaisDaTurma(t, { experimentos: exps, aulas: [aula('a', '2027-03-12', 'e1')], itens }, ms);
  assert.deepEqual(com.map((m) => [m.nome, m.precisa, m.estado]), [['mult', 2, 'baixo'], ['cabo', 4, 'ok']]);
});

test('reposição: só turmas ativas contam; sem turmas, contam todos os roteiros', () => {
  const exps = [exp('e1', 2, { a: 1 }), exp('e2', 2, { b: 1 }), exp('e3', 2, { c: 1 })];
  const itens = [item('a', 0), item('b', 0), item('c', 0)];
  const comprar = (turmas) => relatorioReposicao(itens, exps, [], ms, [], turmas).filter((l) => l.sugestao).map((l) => l.item.id).sort();
  assert.deepEqual(comprar([]), ['a', 'b', 'c']);
  assert.deepEqual(comprar([turma('t1', ['e1']), turma('t2', ['e2'], { ativa: false })]), ['a']);
  const [l] = relatorioReposicao(itens, exps, [], ms, [], [turma('t1', ['e1'])]);
  assert.deepEqual(l.turmas, ['t1']);
});

test('reposição: aula em risco mais próxima vem primeiro; aula de turma arquivada não conta', () => {
  const exps = [exp('e1', 2, { a: 1 }), exp('e2', 2, { b: 1 })];
  const itens = [{ ...item('a', 0), precoUnit: 999 }, item('b', 0)];
  const t1 = turma('t1', []);
  const aulas = [aula('x', '2027-03-20', 'e1'), aula('y', '2027-03-11', 'e2')];
  assert.deepEqual(relatorioReposicao(itens, exps, [], ms, aulas, [t1]).map((l) => l.item.id), ['b', 'a']);
  const arq = relatorioReposicao(itens, exps, [], ms, aulas, [{ ...t1, ativa: false }]);
  assert.ok(arq.every((l) => l.sugestao === 0));
});

test('agenda: ontem não aparece como próxima; aula concluída não gera falta', () => {
  const cedo = new Date(2027, 2, 10, 8).getTime();
  assert.deepEqual(proximasAulas([aula('o', '2027-03-09', 'e'), aula('h', '2027-03-10', 'e')], cedo).map((a) => a.id), ['h']);
  const exps = [exp('e', 2, { a: 1 })];
  assert.equal(aulasComFalta([aula('h', '2027-03-10', 'e')], exps, [item('a', 0)], ms).length, 1);
  assert.equal(aulasComFalta([aula('h', '2027-03-10', 'e', { status: 'concluida' })], exps, [item('a', 0)], ms).length, 0);
});

test('QR: a aula do dia do professor já vem sugerida', () => {
  const experimentos = [exp('e1', 1, {}), exp('e2', 1, {})];
  const turmas = [turma('t1', []), turma('t2', [], { professorId: 'p2' }), turma('t3', [], { ativa: false })];
  const ana = { id: 'p1', nome: 'Ana' };
  const tarde = aula('a1', '2027-03-10', 'e1', { horaInicio: '14:00', horaFim: '16:00' });
  const manha = aula('a2', '2027-03-10', 'e2', { horaInicio: '08:00', horaFim: '10:00' });
  const ver = (aulas, prof = ana, data = '2027-03-10') => T.contextosParaRegistro({ aulas, turmas, experimentos }, prof, data, AGORA);
  assert.equal(ver([tarde]).sugerida, 'aula.a1');
  assert.deepEqual(ver([tarde]).opcoes.map((o) => o.valor), ['aula.a1', 'turma.t1']);
  assert.equal(ver([tarde, manha]).sugerida, 'aula.a1', 'duas no dia: a que está acontecendo');
  assert.equal(ver([manha, { ...manha, id: 'a3' }]).sugerida, '', 'na dúvida, não chuta');
  assert.equal(ver([tarde], ana, '2027-03-11').sugerida, '');
  assert.deepEqual(ver([tarde], { nome: '' }), { opcoes: [], sugerida: '' });
  assert.equal(T.aulaAgora([tarde, manha], AGORA).id, 'a1');
  assert.equal(T.aulaAgora([tarde, { ...tarde, id: 'z' }], AGORA), null);
});

test('registros da turma: por turma, por aula; anulados e sem vínculo ficam fora', () => {
  const movs = [{ id: 1, turmaId: 't1' }, { id: 2, aulaId: 'a' }, { id: 3 }, { id: 4, turmaId: 't2' }, { id: 5, turmaId: 't1', anulado: true }];
  assert.deepEqual(T.registrosDaTurma(turma('t1', []), movs, [aula('a', '2027-03-10', 'e')]).map((m) => m.id), [1, 2]);
});

test('pós-aula e pedido fora da lista levam o vínculo da turma', () => {
  const a = aula('a1', '2027-03-10', 'e1');
  const [r] = registrosDoPosAula({ cabo: { faltou: '2' } }, a, exp('e1', 1, { cabo: 1 }), 'Ana', '2027-03-10');
  assert.deepEqual([r.aulaId, r.turmaId, r.experimentoId, r.professorId], ['a1', 't1', 'e1', 'p1']);
  const { mov } = movimentoDoPedido({ nome: 'x', tipo: 'falta', qtd: 1, professor: 'Ana', data: '2027-03-10', turmaId: 't1' }, item('i', 1));
  assert.equal(mov.turmaId, 't1');
  assert.ok(!('aulaId' in mov));
});

test('migração: cria turmas pelo nome, liga as aulas e pode rodar de novo', () => {
  const professores = [{ id: 'p1', nome: 'Ana' }];
  const antiga = (id, turmaNome, extra = {}) => ({ id, data: '2027-03-01', experimentoId: 'e1', professor: 'Ana', turma: turmaNome, status: 'separada', ...extra });
  const aulas = [antiga('1', 'Física III — T01'), antiga('2', 'fisica iii - T01', { experimentoId: 'e2', professor: 'Beto' }), antiga('3', 'Física III — T01'), antiga('4', '')];
  const copia = structuredClone(aulas);
  const p = T.planejarMigracao({ aulas, turmas: [], professores });
  assert.deepEqual(aulas, copia, 'não altera a entrada');
  assert.equal(p.turmas.length, 1);
  assert.deepEqual([p.turmas[0].id, p.turmas[0].professorId, p.turmas[0].experimentoIds], ['fisica-iii-t01', 'p1', ['e1', 'e2']]);
  assert.deepEqual(p.aulas.map((a) => [a.id, a.turmaId, a.status]), [['1', 'fisica-iii-t01', 'separada'], ['2', 'fisica-iii-t01', 'separada'], ['3', 'fisica-iii-t01', 'separada']]);
  const depois = aulas.map((a) => p.aulas.find((x) => x.id === a.id) || a);
  assert.deepEqual(T.planejarMigracao({ aulas: depois, turmas: p.turmas, professores }), { turmas: [], aulas: [] });
});

test('relatório técnico usa a mesma lista de compra da tela de reposição', () => {
  const s = gerarSeed(AGORA);
  const r = montarRelatorio(s, 90, ms);
  const l = relatorioReposicao(s.itens, s.experimentos, s.movimentos, ms, s.aulas, s.turmas).filter((x) => x.sugestao > 0);
  assert.deepEqual(r.comprar.map((x) => [x.item.id, x.sugestao]), l.map((x) => [x.item.id, x.sugestao]));
});
