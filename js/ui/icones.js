// Desenhos do app, todos em SVG de traço, na cor do texto em volta.
//  - icone(nome): botões e menu (24 × 24).
//  - desenhoDe(texto): figura de um material ou de uma prática (48 × 48), escolhida pelo nome.

const ICONES = {
  turmas: '<path d="M3 5h18v11H3zM8 20h8M12 16v4"/>',
  estoque: '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
  reposicao: '<path d="M3 4h3l2.5 11h9.5l2.5-8H7"/><circle cx="10" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
  registrar: '<path d="M12 5v14M5 12h14"/>',
  inbox: '<path d="M3 13l3-8h12l3 8v6H3zM3 13h5l1.5 3h5L16 13h5"/>',
  professores: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.500 3.600-7 8-7s7.400 2.500 8 7"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3M20 14v6h-6"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>',
  voltar: '<path d="M15 5l-7 7 7 7"/>',
  certo: '<path d="M5 12.500l4.500 4.500L19 7"/>',
  abrir: '<path d="M9 5l7 7-7 7"/>',
  lupa: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',
  ajuda: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.700a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.500M12 16.500v.1"/>',
  lampada: '<path d="M12 3a6.500 6.500 0 0 0-3.500 12v3h7v-3A6.500 6.500 0 0 0 12 3zM10 21h4"/>',
  // os quatro acontecimentos do registro
  retirada: '<path d="M4 13v7h16v-7M12 15V3M7 8l5-5 5 5"/>',
  devolucao: '<path d="M4 13v7h16v-7M12 3v12M7 10l5 5 5-5"/>',
  falta: '<path d="M4 4h4M12 4h4M20 4v4M20 12v4M20 20h-4M12 20H8M4 20v-4M4 12V8M9.500 10a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.500M12 16.500v.1"/>',
  avaria: '<path d="M13 2L5 13h6l-2 9 10-13h-6z"/>',
};

export const icone = (nome) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONES[nome] || ''}</svg>`;

/** Fim do registro: a corrente percorre o fio e a lâmpada acende. Sem animação, já aparece acesa. */
export const lampadaAcesa = () => `<svg class="lampada-ok" viewBox="0 0 240 130" aria-hidden="true">
  <path class="fio-base" d="M0 112h84q24 0 24-14V86"/><path class="corrente" pathLength="1" d="M0 112h84q24 0 24-14V86"/>
  <path class="raios" d="M72 20l-9-9M168 20l9-9M58 52H45M182 52h13"/>
  <path class="bulbo" d="M120 14a36 36 0 0 0-20 66v12h40V80a36 36 0 0 0-20-66z"/><path class="rosca" d="M106 100h28M111 109h18"/>
  <path class="visto" d="M106 50l10 10 19-21"/></svg>`;

// A primeira palavra que aparecer no texto (sem acento) escolhe a figura.
const FIGURAS = [
  [/multimetro|voltimetro|amperimetro/, '<rect x="12" y="5" width="24" height="38" rx="4"/><path d="M17 11h14v8H17z"/><circle cx="24" cy="31" r="6"/><path d="M24 31l3-4"/>'],
  [/osciloscop/, '<rect x="4" y="9" width="40" height="30" rx="3"/><path d="M9 14h22v20H9zM11 24q4.500-10 9 0t9 0"/><circle cx="37.500" cy="18" r="2.500"/><circle cx="37.500" cy="29" r="2.500"/>'],
  [/variac|reostato|potenciometro/, '<circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="6"/><path d="M24 18v-7M11 33l3-2M37 33l-3-2"/>'],
  [/fonte|bateria|pilha/, '<rect x="5" y="11" width="38" height="26" rx="3"/><path d="M10 17h15v8H10z"/><circle cx="34" cy="21" r="4"/><path d="M12 31.500h.1M19 31.500h.1M26 31.500h.1"/>'],
  [/protoboard|placa/, '<rect x="5" y="9" width="38" height="30" rx="3"/><path d="M5 24h38M12 16h.1M18 16h.1M24 16h.1M30 16h.1M36 16h.1M12 32h.1M18 32h.1M24 32h.1M30 32h.1M36 32h.1"/>'],
  [/jacare|cabo|fio|sonda/, '<path d="M6 42v-7h7v7M9.500 35c0-20 11-20 14.500-11s14.500 9 14.500-9M35 15V6h7v9z"/>'],
  [/resistor|ohm/, '<path d="M3 24h7l3-8 5.500 16L24 16l5.500 16L35 16l3 8h7"/>'],
  [/capacitor|\brc\b/, '<path d="M4 24h16M28 24h16M20 10v28M28 10v28"/>'],
  [/nucleo|transformador/, '<path d="M8 8h32v32H8zM17 17h14v14H17zM8 21h9M8 27h9M31 21h9M31 27h9"/>'],
  [/bobina|solenoide|indutor/, '<path d="M3 34h6c0-24 10-24 10 0 0-24 10-24 10 0 0-24 10-24 10 0h6"/>'],
  [/\bima\b|inducao|faraday|magnet/, '<path d="M10 7v17a14 14 0 0 0 28 0V7h-9v17a5 5 0 0 1-10 0V7zM10 15h9M29 15h9"/>'],
  [/bussola/, '<circle cx="24" cy="24" r="18"/><path d="M24 11l5 13-5 13-5-13zM19 24h10"/>'],
  [/lampada|led/, '<path d="M24 5a13 13 0 0 0-7 24v6h14v-6a13 13 0 0 0-7-24zM19 41h10M19.500 23l4.500-5 4.500 5"/>'],
  [/fusivel/, '<rect x="10" y="16" width="28" height="16" rx="3"/><path d="M2 24h8M38 24h8M17 16v16M31 16v16M17 24q3.500-5 7 0t7 0"/>'],
];
const CAIXA = '<path d="M6 16l18-9 18 9v17l-18 9-18-9zM6 16l18 9 18-9M24 25v17"/>';

export function desenhoDe(texto) {
  const t = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const figura = FIGURAS.find(([re]) => re.test(t))?.[1] || CAIXA;
  return `<svg class="fig-item" viewBox="0 0 48 48" aria-hidden="true">${figura}</svg>`;
}
