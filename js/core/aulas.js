// Regras das AULAS PRÁTICAS (versão "aulas"). Funções puras, testadas em tests/stock.test.js.
// A aula passa por 4 etapas: material → roteiro → separação → pós-aula.

import { viabilidadeExperimento } from './stock.js';
import { isoParaMs } from './dates.js';

/** "14:00" → minutos desde 0h (840). Vazio ou inválido → null. */
export function minutos(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h < 24 && mi < 60 ? h * 60 + mi : null;
}

/**
 * RESERVA do laboratório: outras aulas no mesmo dia cujo horário se sobrepõe.
 * Aula sem horário não entra na conta (não dá para saber).
 */
export function conflitosDeHorario(aulas, aula) {
  const ini = minutos(aula.horaInicio), fim = minutos(aula.horaFim);
  if (ini === null || fim === null) return [];
  return aulas.filter((o) => {
    if (o.id && o.id === aula.id) return false;
    if (o.data !== aula.data) return false;
    const oi = minutos(o.horaInicio), of = minutos(o.horaFim);
    if (oi === null || of === null) return false;
    return ini < of && oi < fim; // sobreposição de intervalos
  });
}

/**
 * Duas aulas ao mesmo tempo (laboratórios vizinhos dividindo o armário): material que dá para uma,
 * mas não para as duas. Devolve [{ itemId, nome, precisa, tem }], com o total das aulas que se sobrepõem.
 */
export function materiaisEmDisputa(aula, aulas, experimentos, itensPorId) {
  const juntas = conflitosDeHorario(aulas, aula);
  if (!juntas.length) return [];
  const exps = new Map(experimentos.map((e) => [e.id, e]));
  const usos = new Map();
  for (const a of [aula, ...juntas]) {
    const exp = exps.get(a.experimentoId);
    for (const m of exp?.materiais || []) {
      const u = usos.get(m.itemId) || { total: 0, aulas: 0 };
      u.total += m.qtdPorBancada * Math.max(1, a.bancadas || exp.bancadas || 1); u.aulas += 1;
      usos.set(m.itemId, u);
    }
  }
  return [...usos].filter(([id, u]) => u.aulas > 1 && u.total > (itensPorId.get(id)?.qtd ?? 0))
    .map(([itemId, u]) => ({ itemId, nome: itensPorId.get(itemId)?.nome ?? '(item removido)', precisa: u.total, tem: itensPorId.get(itemId)?.qtd ?? 0 }));
}

/** Valida o horário digitado. Lista de erros (vazia = ok). Horário é opcional, mas se tiver, precisa dos dois. */
export function validarHorario(aula) {
  const ini = minutos(aula.horaInicio), fim = minutos(aula.horaFim);
  if (!aula.horaInicio && !aula.horaFim) return [];
  if (ini === null || fim === null) return ['Informe o horário de início e de fim (ex.: 14:00 e 16:00).'];
  if (fim <= ini) return ['O fim da aula precisa ser depois do início.'];
  return [];
}

/**
 * As 4 etapas de uma aula, cada uma com estado:
 *  - material:  'ok' | 'falta'           (o estoque cobre as bancadas?)
 *  - roteiro:   'ok' | 'falta'           (o experimento tem procedimento escrito?)
 *  - separacao: 'ok' | 'pendente'        (alguém marcou que o material foi separado?)
 *  - posAula:   'ok' | 'pendente' | 'futuro' (depois da aula, alguém registrou como foi?)
 * E a próxima ação em palavras, para o professor.
 */
export function etapasDaAula(aula, exp, itensPorId, agora = Date.now()) {
  const v = exp ? viabilidadeExperimento(exp, itensPorId, aula.bancadas) : null;
  const jaAconteceu = isoParaMs(aula.data) < agora - 12 * 36e5 || (aula.data === hojeLocal(agora) && passouDoFim(aula, agora));
  const concluida = aula.status === 'concluida';
  const etapas = {
    material: concluida || (v && v.viavel) ? 'ok' : 'falta',
    roteiro: exp && String(exp.descricao || '').trim() ? 'ok' : 'falta',
    separacao: concluida || aula.status === 'separada' ? 'ok' : 'pendente',
    posAula: concluida ? 'ok' : jaAconteceu ? 'pendente' : 'futuro',
  };
  let proxima;
  if (!exp) proxima = 'O experimento desta aula foi excluído: escolha outro.';
  else if (concluida) proxima = 'Aula concluída.';
  else if (jaAconteceu) proxima = 'Registrar como foi a aula (pós-aula).';
  else if (etapas.material === 'falta') proxima = `Resolver a falta de material: ${v.faltando.map((f) => `${f.falta} ${f.nome}`).join(', ')}.`;
  else if (etapas.roteiro === 'falta') proxima = 'Escrever o passo a passo da prática.';
  else if (etapas.separacao === 'pendente') proxima = 'Separar o material antes da aula.';
  else proxima = 'Tudo pronto para a aula.';
  const prontas = ['material', 'roteiro', 'separacao'].filter((k) => etapas[k] === 'ok').length + (etapas.posAula === 'ok' ? 1 : 0);
  return { etapas, proxima, viabilidade: v, jaAconteceu, concluida, prontas };
}

/**
 * Pós-aula → registros de estoque. `relato` = { itemId: { faltou, quebrou } }.
 * Gera um registro de FALTA e/ou de AVARIA por item, já no formato do registrarMovimento.
 */
export function registrosDoPosAula(relato, aula, exp, professor, data) {
  const regs = [];
  for (const m of exp?.materiais || []) {
    const r = relato[m.itemId] || {};
    const faltou = Number.parseInt(r.faltou, 10) || 0;
    const quebrou = Number.parseInt(r.quebrou, 10) || 0;
    const obs = `Pós-aula: ${exp.nome}${aula.turma ? `, ${aula.turma}` : ''}`;
    const contexto = contextoDaAula(aula);
    if (faltou > 0) regs.push({ itemId: m.itemId, tipo: 'falta', qtd: faltou, professor, data, obs, ...contexto });
    if (quebrou > 0) regs.push({ itemId: m.itemId, tipo: 'avaria', qtd: quebrou, professor, data, obs, ...contexto });
  }
  return regs;
}

/** Campos que ligam um registro à aula. Só os preenchidos (aula antiga pode não ter turma nem professorId). */
export function contextoDaAula(aula) {
  const c = { aulaId: aula.id, turmaId: aula.turmaId, experimentoId: aula.experimentoId, professorId: aula.professorId };
  return Object.fromEntries(Object.entries(c).filter(([, v]) => v));
}

function hojeLocal(agora) {
  const d = new Date(agora);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function passouDoFim(aula, agora) {
  const fim = minutos(aula.horaFim);
  if (fim === null) return false;
  const d = new Date(agora);
  return d.getHours() * 60 + d.getMinutes() >= fim;
}
