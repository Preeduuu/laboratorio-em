// ENSAIO da tela "Como funciona": a mesma conta do estoque, em miniatura e sem gravar nada.

export const INICIO = { armario: 5, comigo: 0, quebrados: 0 };

/** Até quantos dá para registrar: não se pega o que não há nem se devolve o que não se pegou. */
export function limiteDoEnsaio(e, tipo) {
  return { retirada: e.armario, devolucao: e.comigo, avaria: e.armario + e.comigo, falta: 9 }[tipo];
}

/** Novo estado depois do registro. O que quebra sai primeiro da mão da pessoa; só depois, do armário. */
export function ensaiar(e, tipo, qtd) {
  const n = Math.max(0, Math.min(qtd, limiteDoEnsaio(e, tipo)));
  if (tipo === 'retirada') return { ...e, armario: e.armario - n, comigo: e.comigo + n };
  if (tipo === 'devolucao') return { ...e, armario: e.armario + n, comigo: e.comigo - n };
  if (tipo === 'avaria') {
    const daMao = Math.min(n, e.comigo);
    return { armario: e.armario - (n - daMao), comigo: e.comigo - daMao, quebrados: e.quebrados + n };
  }
  return e; // falta só avisa, não muda a quantidade
}

/** Material de uma prática: o de cada bancada vezes as bancadas, comparado com o que o laboratório tem. */
export function contaDaPratica(bancadas, porBancada, tem) {
  const precisa = bancadas * porBancada;
  return { precisa, falta: Math.max(0, precisa - tem) };
}
