// PEDIDOS DE MATERIAL NÃO CADASTRADO (caixa de entrada do professor). Funções puras.
// O aluno leu o QR, não achou o material na lista e mandou um pedido. O pedido NÃO mexe no estoque:
// fica pendente até o professor decidir:
//   'adicionado' → vira item novo do inventário (com a quantidade real; 0 se não tem nenhum)
//   'vinculado'  → o material já existia com outro nome; o pedido aponta para ele
//   'recusado'   → não é do laboratório / foi engano

import { TIPOS, validarMovimento } from './stock.js';

export const STATUS_PEDIDO = { pendente: 'Pendente', adicionado: 'Adicionado ao inventário', vinculado: 'Já existia', recusado: 'Recusado' };

/** O que o aluno manda. Lista de erros (vazia = ok). */
export function validarPedido(p) {
  const erros = [];
  const nome = String(p.nome || '').trim();
  if (nome.length < 2) erros.push('Escreva o nome do material (como está escrito nele ou como vocês chamam).');
  if (nome.length > 80) erros.push('Nome muito longo (até 80 letras).');
  if (!TIPOS[p.tipo]?.publico) erros.push('Escolha o que aconteceu.');
  if (!Number.isInteger(p.qtd) || p.qtd < 1 || p.qtd > 200) erros.push('Quantidade entre 1 e 200.');
  if (!String(p.professor || '').trim()) erros.push('Informe o professor da aula.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data || '')) erros.push('Informe a data.');
  return erros;
}

/**
 * Decisão do professor de ADICIONAR: monta o item novo.
 * `qtdReal` é quanto o laboratório tem de fato agora (0 se não tem nenhum: aí ele já entra na reposição).
 */
export function itemDoPedido(pedido, { nome, local = '', categoria = '', qtdReal = 0, minimo = 0 } = {}) {
  const qtd = Number.parseInt(qtdReal, 10);
  return {
    nome: String(nome || pedido.nome).trim(),
    local: String(local).trim(),
    categoria: String(categoria).trim(),
    qtd: Number.isInteger(qtd) && qtd >= 0 ? qtd : 0,
    minimo: Math.max(0, Number.parseInt(minimo, 10) || 0),
    unidade: 'un', consumivel: false, temFoto: false,
    especificacoes: pedido.obs ? `Pedido de aluno: ${pedido.obs}` : '',
  };
}

/**
 * O registro do aluno (retirada, falta…) lançado no item escolhido, se o professor quiser.
 * Devolve { mov, erros }: erros não vazio quando não faz sentido (ex.: retirar 2 de um item com 0).
 */
export function movimentoDoPedido(pedido, item) {
  const mov = {
    itemId: item.id, tipo: pedido.tipo, qtd: pedido.qtd, professor: pedido.professor, data: pedido.data,
    ...Object.fromEntries(['professorId', 'turmaId', 'experimentoId', 'aulaId'].filter((k) => pedido[k]).map((k) => [k, pedido[k]])),
    obs: `Pedido de aluno: ${pedido.nome}${pedido.obs ? `. ${pedido.obs}` : ''}`.slice(0, 200),
  };
  return { mov, erros: validarMovimento(mov, item) };
}

/** Itens cadastrados com nome parecido (para o professor ver se já existe). */
export function parecidos(nome, itens, normalizar = (s) => s.toLowerCase()) {
  const palavras = normalizar(nome).split(/\s+/).filter((w) => w.length >= 3);
  if (!palavras.length) return [];
  return itens
    .map((i) => ({ item: i, pontos: palavras.filter((w) => normalizar(`${i.nome} ${i.categoria || ''}`).includes(w)).length }))
    .filter((x) => x.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos)
    .slice(0, 5)
    .map((x) => x.item);
}
