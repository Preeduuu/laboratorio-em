// Dados do laboratório que aparecem no cabeçalho do relatório.
// Campos vazios simplesmente não aparecem (o app não inventa nada).
export const LAB = {
  laboratorio: 'Laboratório de Física: Eletricidade e Magnetismo',
  instituicao: 'Instituto Federal do Maranhão (IFMA)',
  responsavel: '', // ex.: técnico ou professor responsável pelo laboratório
};

/**
 * Endereço de teste: o site aberto com ?teste usa dados de exemplo guardados só neste navegador e deixa
 * entrar como professor sem login. Nunca lê nem grava no Firebase.
 */
export const enderecoDeTeste = (busca) => new URLSearchParams(busca).has('teste');
export const emTeste = enderecoDeTeste(globalThis.location?.search || '');
