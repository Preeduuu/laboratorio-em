// Dados do laboratório que aparecem no cabeçalho do relatório.
// Campos vazios simplesmente não aparecem (o app não inventa nada).
export const LAB = {
  laboratorio: 'Laboratório de Física: Eletricidade e Magnetismo',
  instituicao: 'Instituto Federal do Maranhão (IFMA)',
  responsavel: '', // ex.: técnico ou professor responsável pelo laboratório
};

/**
 * SITE EM TESTE: true = professor entra sem login e os dados são de exemplo, guardados só neste navegador.
 * O Firebase não é lido nem alterado. Para começar a usar de verdade, troque por false.
 * Em qualquer um dos casos, ?real no endereço abre o banco real e ?teste abre os exemplos.
 */
const SITE_EM_TESTE = true;

export function modoDeTeste(busca, padrao = SITE_EM_TESTE) {
  const p = new URLSearchParams(busca);
  if (p.has('real')) return false;
  return p.has('teste') || padrao;
}
export const emTeste = modoDeTeste(globalThis.location?.search || '');
