// BUSCA que perdoa: palavras em qualquer ordem, sem acento, com um erro de digitação e apelidos comuns.
// Funções puras, testadas em tests/facilidades.test.js.

const limpar = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const palavras = (s) => limpar(s).split(/[^a-z0-9µω]+/).filter(Boolean);

// Como as pessoas chamam → como costuma estar no cadastro.
const APELIDOS = {
  fio: 'cabo', garra: 'jacare', trafo: 'transformador', tester: 'multimetro', teste: 'multimetro',
  voltimetro: 'multimetro', amperimetro: 'multimetro', ohmimetro: 'multimetro', resistencia: 'resistor',
  carretel: 'bobina', solenoide: 'bobina', luz: 'lampada', placa: 'protoboard', magneto: 'ima',
};

/** As duas palavras são iguais ou diferem em uma letra (trocada, a mais, a menos ou invertida)? */
export function quaseIgual(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  if (i === a.length && i === b.length) return true;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/** Nota de um termo contra o nome e os outros campos. 0 = não achou. */
function notaDoTermo(termo, nome, resto) {
  if (nome.some((p) => p.startsWith(termo))) return 4;
  if (nome.some((p) => p.includes(termo))) return 3;
  if (resto.some((p) => p.startsWith(termo))) return 2;
  // erro de digitação só em palavra comprida: "ima" e "rima" não podem virar a mesma coisa
  const comeco = (p) => [termo.length - 1, termo.length, termo.length + 1].map((n) => p.slice(0, n));
  if (termo.length >= 4 && nome.some((p) => comeco(p).some((c) => quaseIgual(termo, c)))) return 1;
  return 0;
}

/**
 * Filtra e ordena `lista` pelo texto digitado. `campos(x)` devolve [nome, ...outros textos].
 * Todos os termos precisam aparecer em algum campo. Texto vazio devolve a lista como está.
 */
export function procurar(lista, texto, campos) {
  const termos = palavras(texto);
  if (!termos.length) return lista;
  return lista.map((x, ordem) => {
    const [nome, ...outros] = campos(x);
    const pNome = palavras(nome), pResto = outros.flatMap(palavras);
    let nota = 0;
    for (const t of termos) {
      const n = notaDoTermo(t, pNome, pResto) || (APELIDOS[t] ? notaDoTermo(APELIDOS[t], pNome, pResto) : 0);
      if (!n) return null;
      nota += n;
    }
    return { x, nota, ordem };
  }).filter(Boolean).sort((a, b) => b.nota - a.nota || a.ordem - b.ordem).map((r) => r.x);
}
