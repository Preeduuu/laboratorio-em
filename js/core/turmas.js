// Regras das TURMAS: o elo entre professor, roteiros (experimentos), aulas, estoque e registros do QR.
// Funções puras, sem DOM e sem Firebase. Testadas em tests/turmas.test.js.
//
// Turma = { id, nome, disciplina, codigo, periodo, professorId, professor, experimentoIds: [], ativa }

import { minutos } from './aulas.js';
import { isoLocal, isoParaMs } from './dates.js';

const chave = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** "Física III — T01" → "fisica-iii-t01". Mesmo nome gera sempre o mesmo id: a migração pode rodar de novo sem duplicar. */
export const idDaTurma = (nome) => chave(nome).replace(/ /g, '-');

/** "Física III — T01" → { disciplina: 'Física III', codigo: 'T01' }. Sem separador, tudo é disciplina. */
export function separarNome(nome) {
  const m = /^(.*\S)\s+[—–-]\s+(\S.*)$/.exec(String(nome || '').trim());
  return m ? { disciplina: m[1], codigo: m[2] } : { disciplina: String(nome || '').trim(), codigo: '' };
}
export const nomeDaTurma = ({ disciplina, codigo }) => [disciplina, codigo].map((s) => String(s || '').trim()).filter(Boolean).join(' — ');

/** O registro (aula, turma ou movimento) é deste professor? Pelo id; dados antigos só têm o nome. */
export function ehDoProfessor(reg, prof) {
  if (reg.professorId) return reg.professorId === prof.id;
  return !!reg.professor && chave(reg.professor) === chave(prof.nome);
}

/** Aulas de uma turma. Aula antiga, sem turmaId, casa pelo nome escrito. */
export const aulasDaTurma = (turma, aulas) =>
  aulas.filter((a) => (a.turmaId ? a.turmaId === turma.id : !!a.turma && idDaTurma(a.turma) === idDaTurma(turma.nome)));

/** Roteiros de uma turma: os escolhidos no cadastro + os que já têm aula marcada. */
export function roteirosDaTurma(turma, experimentos, aulas) {
  const ids = new Set([...(turma.experimentoIds || []), ...aulasDaTurma(turma, aulas).map((a) => a.experimentoId)]);
  return experimentos.filter((e) => ids.has(e.id));
}

/** Próxima aula (de hoje em diante, ainda não concluída) de uma turma, opcionalmente de um roteiro só. */
export function proximaAulaDaTurma(turma, aulas, { experimentoId = null, agora = Date.now() } = {}) {
  const hoje = isoLocal(new Date(agora));
  return aulasDaTurma(turma, aulas)
    .filter((a) => a.data >= hoje && a.status !== 'concluida' && (!experimentoId || a.experimentoId === experimentoId))
    .sort((a, b) => a.data.localeCompare(b.data) || String(a.horaInicio || '').localeCompare(String(b.horaInicio || '')))[0] || null;
}

/** Bancadas que o roteiro vai ocupar nesta turma: as da próxima aula ou, sem aula, as do roteiro. */
export const bancadasDoRoteiro = (turma, exp, aulas, agora = Date.now()) =>
  Math.max(1, proximaAulaDaTurma(turma, aulas, { experimentoId: exp.id, agora })?.bancadas || exp.bancadas || 1);

/**
 * CRUZAMENTO roteiros × estoque de uma turma: uma linha por material.
 * "Precisa" é o maior pedido entre os roteiros (não a soma): as práticas são em dias diferentes e o material volta.
 */
export function materiaisDaTurma(turma, { experimentos, aulas, itens }, agora = Date.now()) {
  const porId = new Map(itens.map((i) => [i.id, i]));
  const linhas = new Map();
  for (const exp of roteirosDaTurma(turma, experimentos, aulas)) {
    const bancadas = bancadasDoRoteiro(turma, exp, aulas, agora);
    for (const m of exp.materiais || []) {
      const l = linhas.get(m.itemId) || { itemId: m.itemId, precisa: 0, roteiros: [] };
      l.precisa = Math.max(l.precisa, m.qtdPorBancada * bancadas);
      l.roteiros.push(exp.nome);
      linhas.set(m.itemId, l);
    }
  }
  const ORDEM = { falta: 0, baixo: 1, ok: 2 };
  return [...linhas.values()].map((l) => {
    const item = porId.get(l.itemId) || null;
    const tem = item?.qtd ?? 0;
    return { ...l, item, nome: item?.nome ?? '(item removido)', tem, falta: Math.max(0, l.precisa - tem), estado: estadoDoMaterial(item, l.precisa) };
  }).sort((a, b) => ORDEM[a.estado] - ORDEM[b.estado] || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** 'falta' = não cobre a prática; 'baixo' = cobre, mas está abaixo do mínimo; 'ok'. */
export function estadoDoMaterial(item, precisa) {
  if (!item || item.qtd < precisa) return 'falta';
  return item.qtd < (item.minimo || 0) ? 'baixo' : 'ok';
}

/**
 * Roteiros que as turmas ATIVAS usam, no formato que demandaPorItem espera. É o que alimenta a reposição.
 * Sem nenhuma turma cadastrada, devolve os experimentos como estão (comportamento de antes das turmas).
 */
export function roteirosEmUso(turmas, experimentos, aulas, agora = Date.now()) {
  if (!turmas.length) return experimentos;
  const uso = new Map();
  for (const t of turmas) {
    if (t.ativa === false) continue;
    for (const exp of roteirosDaTurma(t, experimentos, aulas)) {
      const u = uso.get(exp.id) || { ...exp, bancadas: 1, turmas: [] };
      u.bancadas = Math.max(u.bancadas, bancadasDoRoteiro(t, exp, aulas, agora));
      u.turmas.push(t.nome);
      uso.set(exp.id, u);
    }
  }
  return [...uso.values()];
}

/** Tira as aulas de turmas arquivadas (aula sem turma continua valendo). */
export function aulasDeTurmasAtivas(aulas, turmas) {
  const arquivadas = turmas.filter((t) => t.ativa === false);
  if (!arquivadas.length) return aulas;
  const fora = new Set(arquivadas.flatMap((t) => aulasDaTurma(t, aulas).map((a) => a.id)));
  return aulas.filter((a) => !fora.has(a.id));
}

/** Registros do QR que pertencem à turma: pelo turmaId ou pela aula escolhida pelo aluno. */
export function registrosDaTurma(turma, movimentos, aulas) {
  const ids = new Set(aulasDaTurma(turma, aulas).map((a) => a.id));
  return movimentos.filter((m) => !m.anulado && (m.turmaId ? m.turmaId === turma.id : !!m.aulaId && ids.has(m.aulaId)));
}

export const ehOcorrencia = (m) => m.tipo === 'falta' || m.tipo === 'avaria';

/** Faltas e avarias recentes (padrão: 30 dias). */
export function ocorrenciasRecentes(movimentos, dias = 30, agora = Date.now()) {
  return movimentos.filter((m) => !m.anulado && ehOcorrencia(m) && agora - isoParaMs(m.data) <= dias * 864e5);
}

// ---------- contexto do registro rápido (QR) ----------

/** Aula acontecendo agora, com 15 min de folga antes e 30 depois. Só devolve se houver exatamente uma. */
export function aulaAgora(aulas, agora = new Date()) {
  const hoje = isoLocal(agora);
  const t = agora.getHours() * 60 + agora.getMinutes();
  const l = aulas.filter((a) => {
    const ini = minutos(a.horaInicio), fim = minutos(a.horaFim);
    return a.data === hoje && ini !== null && fim !== null && t >= ini - 15 && t <= fim + 30;
  });
  return l.length === 1 ? l[0] : null;
}

/**
 * Opções de "turma e prática" para o professor e a data escolhidos no celular, com a sugestão já marcada:
 *  - as aulas dele naquele dia (uma só → sugerida; várias → a que está acontecendo agora);
 *  - as turmas ativas dele, para registro fora de aula.
 * Lista vazia = o campo nem aparece.
 */
export function contextosParaRegistro({ aulas, turmas, experimentos }, prof, data, agora = new Date()) {
  if (!prof?.nome) return { opcoes: [], sugerida: '' };
  const exps = new Map(experimentos.map((e) => [e.id, e]));
  const porId = new Map(turmas.map((t) => [t.id, t]));
  const doDia = aulas
    .filter((a) => a.data === data && ehDoProfessor(a, prof) && exps.has(a.experimentoId))
    .sort((a, b) => String(a.horaInicio || '').localeCompare(String(b.horaInicio || '')));
  const opcoes = doDia.map((a) => ({
    valor: `aula.${a.id}`, grupo: 'Aula deste dia',
    rotulo: [a.horaInicio, exps.get(a.experimentoId).nome, porId.get(a.turmaId)?.nome || a.turma].filter(Boolean).join(', '),
    dados: { aulaId: a.id, turmaId: a.turmaId, experimentoId: a.experimentoId },
  }));
  for (const t of turmas.filter((x) => x.ativa !== false && ehDoProfessor(x, prof))) {
    opcoes.push({ valor: `turma.${t.id}`, grupo: 'Fora de aula', rotulo: t.nome, dados: { turmaId: t.id } });
  }
  const sugerida = doDia.length === 1 ? doDia[0] : doDia.length ? aulaAgora(doDia, agora) : null;
  return { opcoes, sugerida: sugerida ? `aula.${sugerida.id}` : '' };
}

// ---------- migração ----------

/**
 * Cria as turmas a partir do texto "turma" das aulas antigas e liga cada aula à sua turma.
 * Não apaga nada, não toca em itens nem em movimentos, e rodar de novo não muda o que já foi migrado.
 * Devolve só o que precisa ser gravado.
 */
export function planejarMigracao({ aulas, turmas, professores }) {
  const existentes = new Map(turmas.map((t) => [idDaTurma(t.nome), t]));
  const grupos = new Map();
  for (const a of aulas) {
    if (a.turmaId || !String(a.turma || '').trim()) continue;
    const k = idDaTurma(a.turma);
    if (!k) continue;
    grupos.set(k, [...(grupos.get(k) || []), a]);
  }
  const novas = [], ligadas = [];
  for (const [k, lista] of grupos) {
    let t = existentes.get(k);
    if (!t) {
      const nome = lista[0].turma.trim();
      const professor = maisFrequente(lista.map((a) => a.professor).filter(Boolean));
      const cad = professores.find((p) => ehDoProfessor({ professor }, p));
      const { disciplina, codigo } = separarNome(nome);
      t = {
        id: k, nome, disciplina, codigo, periodo: '', professor: cad?.nome || professor || '', professorId: cad?.id || '',
        experimentoIds: [...new Set(lista.map((a) => a.experimentoId).filter(Boolean))], ativa: true,
      };
      novas.push(t);
    }
    for (const a of lista) ligadas.push({ ...a, turmaId: t.id });
  }
  return { turmas: novas, aulas: ligadas };
}

function maisFrequente(lista) {
  const n = new Map();
  for (const x of lista) n.set(x, (n.get(x) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}
