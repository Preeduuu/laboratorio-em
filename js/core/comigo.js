// "ESTÁ COM VOCÊ" e "KIT DA BANCADA": contas do que a pessoa pegou neste celular.
// Funções puras, testadas em tests/facilidades.test.js. Quem guarda a lista é data/comigo.js.
//
// Entrada da lista = { itemId, qtd, desde, professor, professorId, aulaId, turmaId, experimentoId }

const VINCULO = ['professor', 'professorId', 'aulaId', 'turmaId', 'experimentoId'];
const vinculoDe = (m) => Object.fromEntries(VINCULO.filter((k) => m[k]).map((k) => [k, m[k]]));

/** Atualiza a lista depois de um registro. `sinal` −1 desfaz o registro. */
export function anotarRegistro(lista, mov, sinal = 1) {
  const n = ({ retirada: 1, devolucao: -1 }[mov.tipo] || 0) * mov.qtd * sinal;
  const nova = lista.map((x) => ({ ...x }));
  const mesma = (x) => x.itemId === mov.itemId && x.professor === mov.professor && (x.aulaId || '') === (mov.aulaId || '');
  if (n > 0) {
    const x = nova.find(mesma);
    if (x) x.qtd += n; else nova.push({ itemId: mov.itemId, qtd: n, desde: mov.data, ...vinculoDe(mov) });
  } else {
    let sobra = -n;
    const doItem = nova.filter((x) => x.itemId === mov.itemId);
    for (const x of [...doItem.filter(mesma), ...doItem.filter((y) => !mesma(y))]) {
      const t = Math.min(x.qtd, sobra);
      x.qtd -= t; sobra -= t;
    }
  }
  return nova.filter((x) => x.qtd > 0);
}

export const quantosComigo = (lista, itemId) => lista.filter((x) => x.itemId === itemId).reduce((s, x) => s + x.qtd, 0);

/** Devolução de uma entrada da lista, ligada ao mesmo professor e à mesma aula da retirada. */
export const devolucaoDe = (entrada, qtd, data, obs = '') =>
  ({ itemId: entrada.itemId, tipo: 'devolucao', qtd, data, obs, temFoto: false, ...vinculoDe(entrada) });

/**
 * Quebrou algo que JÁ estava com a pessoa: a retirada tirou a peça do estoque, e a avaria tiraria de novo.
 * Por isso a peça primeiro "volta" e depois sai como avaria. O que não estava com ela sai direto.
 */
export function registrosDeAvaria(avaria, lista) {
  let sobra = avaria.qtd;
  const voltas = [];
  for (const x of lista.filter((y) => y.itemId === avaria.itemId)) {
    const n = Math.min(x.qtd, sobra);
    if (n > 0) { voltas.push(devolucaoDe(x, n, avaria.data, 'Voltou quebrado')); sobra -= n; }
  }
  return [...voltas, avaria];
}

/** Material de UMA bancada: quanto dá para pegar e quanto falta de cada item. Item apagado fica de fora. */
export function kitDaBancada(exp, itensPorId) {
  return (exp?.materiais || []).filter((m) => itensPorId.has(m.itemId)).map((m) => {
    const item = itensPorId.get(m.itemId);
    const pegar = Math.min(m.qtdPorBancada, Math.max(0, item.qtd));
    return { item, pede: m.qtdPorBancada, pegar, falta: m.qtdPorBancada - pegar };
  });
}

/** Texto lido de uma etiqueta → o que vem depois de "#registrar-" ('' = etiqueta da porta). Outro QR = null. */
export function lerEtiqueta(texto) {
  const m = /#registrar(?:-(.+))?$/.exec(String(texto || '').trim());
  if (!m) return null;
  try { return decodeURIComponent(m[1] || ''); } catch { return null; }
}
