// FIGURAS: o material do laboratório desenhado em cores chapadas, como ele é na gaveta.
//  - desenhoDe(nome): figura de um material ou de uma prática (48 × 48), escolhida pelo nome.
//  - cenaDaBancada(): fonte, transformador, lâmpada e multímetro ligados (entrada do site).
//  - cena(nome): retirada, devolucao, falta, avaria (o que aconteceu), celular e prancheta.
//  - lampadaAcesa(): fim do registro.
// Só o preto e o metal mudam no tema escuro (variáveis em css/style.css); o resto é a cor do objeto.

const COR = {
  tinta: 'var(--tinta)', preto: 'var(--fig-preto)', metal: 'var(--fig-metal)', metal2: 'var(--fig-metal2)',
  claro: '#f3f1ea', visor: '#c9d8c0', tela: '#12312a', vidro: '#bfdcea',
  vermelho: '#cf3226', vermelho2: '#a3231a', amarelo: '#ffc91f', azul: '#2563b8', azul2: '#1a4a8f', verde: '#1f8a55',
  cobre: '#c8703a', cobre2: '#9c4f22', bege: '#dcb98a', papelao: '#c99a62', papelao2: '#a97c47',
  madeira: '#d9a866', madeira2: '#b98544', gaveta: '#2c7a58', gaveta2: '#1d5a40',
};

// ---------- traços básicos ----------
const caixa = (x, y, w, h, cor, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${COR[cor] || cor}"/>`;
const bola = (x, y, r, cor) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${COR[cor] || cor}"/>`;
const forma = (d, cor) => `<path d="${d}" fill="${COR[cor] || cor}"/>`;
const traco = (d, cor, esp = 2, extra = '') => `<path d="${d}" fill="none" stroke="${COR[cor] || cor}" stroke-width="${esp}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const texto = (x, y, tam, conteudo, cor = '#1b1f24') => `<text x="${x}" y="${y}" font-size="${tam}" font-weight="700" text-anchor="middle" fill="${cor}">${conteudo}</text>`;
const por = (x, y, escala, conteudo, giro = 0) => `<g transform="translate(${x} ${y}) scale(${escala}) rotate(${giro} 24 24)">${conteudo}</g>`;

// ---------- materiais ----------
const multimetro = caixa(11, 3, 26, 42, 'amarelo', 5) + caixa(14, 6, 20, 36, 'preto', 3) + caixa(16.5, 9, 15, 9, 'visor', 1)
  + texto(24, 16.4, 7, '220') + bola(24, 27, 6.5, 'metal') + traco('M24 27l3.200-3.800', '#1b1f24', 2)
  + bola(18.5, 38, 1.8, 'vermelho') + bola(24, 38, 1.8, 'metal') + bola(29.5, 38, 1.8, 'amarelo');

const osciloscopio = caixa(8, 38, 7, 3, 'preto') + caixa(33, 38, 7, 3, 'preto') + caixa(3, 9, 42, 30, 'metal', 2.5) + caixa(6.5, 12.5, 24, 21, 'tela', 1.5)
  + traco('M8.500 23q2.700-12 5.200 0t5.200 0t5.200 0t4.400-3', '#7dffb0', 1.8)
  + bola(37.8, 16.5, 3.2, 'preto') + bola(37.8, 25, 3.2, 'preto') + bola(35, 33.500, 1.7, 'amarelo') + bola(40.500, 33.500, 1.7, 'azul') + caixa(6.5, 35.5, 14, 1.4, 'metal2');

const dial = bola(24, 24, 20, 'preto') + traco('M11.500 33.500A15.500 15.500 0 1 1 36.500 33.500', 'claro', 1.6, 'stroke-dasharray="1.2 3.2"')
  + bola(24, 24, 9.5, 'metal') + bola(24, 24, 6, 'metal2') + traco('M24 24l5.500-7.500', 'vermelho', 2.6);

const fonte = (visor) => caixa(8, 38, 7, 3, 'preto') + caixa(33, 38, 7, 3, 'preto') + caixa(3, 10, 42, 29, 'azul', 2.5) + caixa(3, 10, 42, 5, 'azul2', 2.5)
  + caixa(7, 18, 18, 10, 'tela', 1) + texto(16, 26, 8, visor, '#ff8a70') + bola(36, 22.500, 5, 'claro') + traco('M36 22.500V19', '#1b1f24', 1.8)
  + bola(9.5, 33.500, 2.3, 'vermelho') + bola(16.5, 33.500, 2.3, '#1b1f24') + bola(23.5, 33.500, 2.3, 'verde') + caixa(32, 31.5, 8, 4, 'claro', 1);

const protoboard = caixa(3, 9, 42, 31, 'metal2', 2) + caixa(3, 8, 42, 30, 'claro', 2)
  + traco('M6 11h36M6 35h36', 'vermelho', 1) + traco('M6 21.700h36v2.600H6z', '#d8d4c6', 1)
  + [14, 16.8, 19.600, 26.6, 29.400, 32.200].map((y) => traco(`M7 ${y}h34`, '#8b877a', 1.5, 'stroke-dasharray=".1 2.800"')).join('')
  + traco('M12.500 16.800C14 6 24 6 24 19', 'azul', 2) + traco('M29 19.500c0 6 7 4 7 9.500', 'verde', 2);

const plugue = (x, y, cor) => caixa(x + 1.9, y, 2.200, 9, 'metal2', 1) + caixa(x, y + 8, 6, 14, cor, 2) + caixa(x, y + 13, 6, 1.4, 'rgb(0 0 0 / .25)');
const caboBanana = traco('M8 26v6c0 14 32 14 32 0v-6', 'vermelho', 3) + traco('M18 27v2c0 7 12 7 12 0v-2', 'preto', 3)
  + plugue(5, 5, 'vermelho') + plugue(37, 5, 'vermelho') + plugue(15, 8, 'preto') + plugue(27, 8, 'preto');

const garra = (cor) => forma('M2 8.500l16-3.500v6H8zM2 16l16 3.500v-6H8z', 'metal2') + bola(17, 12.200, 2.2, 'metal') + caixa(17, 6, 13, 12.5, cor, 3.5) + traco('M21 8.500v7.500M25 8.500v7.500', 'rgb(0 0 0 / .25)', 1.2);
const caboJacare = traco('M29 13c18 0 18 20 2 20', 'vermelho', 3) + por(1, 1, 1, garra('vermelho')) + por(1, 21, 1, garra('vermelho'));

// Faixas de cor do resistor: o valor vem do nome (“1 kΩ” = marrom, preto, vermelho).
const FAIXAS = ['#1b1f24', '#7a4a21', '#cf3226', '#ee7a1c', '#f2c313', '#1f8a55', '#2563b8', '#7a3fa0', '#8a9097', '#ffffff'];
export function faixasDoResistor(nome) {
  const [, valor, prefixo] = /(\d+(?:[.,]\d+)?)\s*([kKM]?)\s*(?:Ω|\u03a9|ohms?\b)/i.exec(nome) || [null, '100', ''];
  const ohms = parseFloat(valor.replace(',', '.')) * ({ k: 1e3, K: 1e3, M: 1e6 }[prefixo] || 1);
  if (!(ohms >= 10)) return [1, 0, 1]; // abaixo de 10 Ω o código usa outras cores; mostra o de 100 Ω
  const zeros = Math.floor(Math.log10(ohms)) - 1;
  const doisDigitos = Math.round(ohms / 10 ** zeros);
  return [Math.floor(doisDigitos / 10), doisDigitos % 10, zeros];
}
const resistor = (nome) => traco('M1.500 24h45', 'metal2', 2.4) + forma('M10 20a5 5 0 0 1 5-5c3 0 3 1.500 5 1.500h8c2 0 2-1.500 5-1.500a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5c-3 0-3-1.500-5-1.500h-8c-2 0-2 1.500-5 1.500a5 5 0 0 1-5-5z', 'bege')
  + faixasDoResistor(nome).map((n, i) => caixa(14.500 + i * 5, i ? 16.500 : 15, 2.800, i ? 15 : 18, FAIXAS[n])).join('') + caixa(32, 15, 2.6, 18, '#b8892b');

const capacitor = traco('M20 34v11M28 34v8', 'metal2', 2.2) + caixa(14, 5, 20, 31, 'azul', 3) + caixa(28, 5, 6, 31, 'claro', 2) + caixa(14, 5, 20, 4, 'metal', 2)
  + [15, 22, 29].map((y) => caixa(29.500, y, 3, 1.500, '#1b1f24')).join('') + traco('M18.500 14v14', '#8db4ec', 1.6);

const nucleoU = 'M6 14h10v18h16V14h10v28H6z';
const laminas = traco('M9.300 16v22.700h29.400V16M12.700 16v19.400h22.600V16', 'rgb(0 0 0 / .22)', 1);
const nucleo = forma(nucleoU, 'metal2') + laminas + caixa(4, 5, 40, 7, 'metal2', 1) + traco('M6 8.500h36', 'rgb(0 0 0 / .22)', 1);
const enrolamento = (x, cor, sombra) => caixa(x, 15, 17, 16, cor, 1.500) + traco([18, 21, 24, 27].map((y) => `M${x + 1.500} ${y + .500}h14`).join(''), sombra, 1.2) + caixa(x - 1, 13.500, 19, 2.600, 'preto', 1) + caixa(x - 1, 30, 19, 2.600, 'preto', 1);
const transformador = caixa(4, 5, 40, 8, 'metal2', 1) + forma(nucleoU, 'metal2') + traco('M6 9h36M9.300 34v4.700h29.400V34', 'rgb(0 0 0 / .22)', 1)
  + enrolamento(3, 'cobre', 'cobre2') + enrolamento(28, 'azul', 'azul2');

const espiras = (nome, n = /\b(\d{2,5})\b/.exec(nome)?.[1] || 'N') => texto(24, 28.500, n.length > 3 ? 8.500 : 10, n);
// Bobina didática: o número impresso é o de espiras que está no nome.
const bobina = (nome) => caixa(9, 13, 30, 24, 'cobre') + traco('M12 13v24M15 13v24M33 13v24M36 13v24', 'cobre2', 1.2)
  + caixa(4, 8, 6, 34, 'preto', 1.500) + caixa(38, 8, 6, 34, 'preto', 1.500) + caixa(13, 17, 22, 16, 'claro', 1)
  + espiras(nome) + bola(7, 6, 2.800, 'vermelho') + bola(41, 6, 2.800, 'azul');

const ima = forma('M8 20v5a16 16 0 0 0 32 0v-5H29v5a5 5 0 0 1-10 0v-5z', 'vermelho') + caixa(8, 8, 11, 12, 'metal') + caixa(29, 8, 11, 12, 'metal')
  + texto(13.500, 17.300, 8.500, 'N') + texto(34.500, 17.300, 8.500, 'S');
const bussola = bola(24, 24, 20, 'preto') + bola(24, 24, 16.500, 'claro') + traco('M24 9v2.500M24 36.500V39M9 24h2.500M36.500 24H39', '#1b1f24', 1.600)
  + `<g transform="rotate(28 24 24)">${forma('M24 11l4 13h-8z', 'vermelho') + forma('M24 37l4-13h-8z', 'azul')}</g>` + bola(24, 24, 1.800, '#1b1f24');
const lampada = forma('M24 3a14.500 14.500 0 0 0-8.500 26.200c1.500 1.200 2.500 2.500 2.500 4.800h12c0-2.300 1-3.600 2.500-4.800A14.500 14.500 0 0 0 24 3z', 'amarelo')
  + traco('M21 33l-2.500-13 3.700 3 1.800-4 1.800 4 3.700-3L27 33', '#a86400', 1.500) + caixa(17.500, 34, 13, 7, 'metal2', 1) + traco('M18 36.300h12M18 38.800h12', 'rgb(0 0 0 / .25)', 1) + caixa(20.500, 41, 7, 3, 'preto', 1);
const fusivel = caixa(9, 17, 30, 14, 'vidro') + traco('M13 24q3-5 5.500 0t5.500 0t5.500 0t5.500 0', '#4d565f', 1.600) + caixa(3, 15.500, 10, 17, 'metal2', 2) + caixa(35, 15.500, 10, 17, 'metal2', 2) + traco('M12 20h23', '#ffffff', 1.600, 'opacity=".7"');
const caixote = forma('M5 17l6-8h26l6 8z', 'papelao2') + caixa(5, 17, 38, 25, 'papelao', 1) + caixa(20, 9, 8, 17, '#e8cfa4') + caixa(9, 33, 13, 5, 'claro', .500);

// A primeira palavra que aparecer no texto (sem acento) escolhe a figura. O número é até onde o desenho desce
// (de 48), para apoiá-lo na bancada; sem número, ele termina em 42.
const FIGURAS = [
  [/multimetro|voltimetro|amperimetro/, multimetro, 45],
  [/osciloscop/, osciloscopio, 41],
  [/variac|reostato|potenciometro/, dial, 44],
  [/fonte|bateria|pilha/, fonte('12.0'), 41],
  [/protoboard|placa/, protoboard, 40],
  [/jacare/, caboJacare, 39.500],
  [/cabo|fio|sonda/, caboBanana, 44],
  [/resistor|ohm/, resistor, 33],
  [/capacitor|\brc\b/, capacitor, 46],
  [/transformador/, transformador],
  [/nucleo/, nucleo],
  [/bobina|solenoide|indutor/, bobina],
  [/\bima\b|inducao|faraday|magnet/, ima, 41],
  [/bussola/, bussola, 44],
  [/lampada|led/, lampada, 44],
  [/fusivel/, fusivel, 32.500],
];

const svg = (largura, altura, classe, conteudo) => `<svg class="${classe}" viewBox="0 0 ${largura} ${altura}" aria-hidden="true">${conteudo}</svg>`;

/** `apoiado`: desce o desenho até a borda de baixo, para ficar em pé sobre a bancada. */
export function desenhoDe(nome, apoiado = false) {
  const cru = String(nome || '');
  const [, figura, chao = 42] = FIGURAS.find(([re]) => re.test(cru.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())) || [null, caixote];
  const desenho = typeof figura === 'function' ? figura(cru) : figura;
  return svg(48, 48, 'fig-item', apoiado ? por(0, 48 - chao, 1, desenho) : desenho);
}

/** Bancada montada (fonte alternada: transformador não funciona em corrente contínua). A mesa passa dos lados do desenho para encostar nas bordas de qualquer tela. */
export const cenaDaBancada = () => svg(560, 190, 'cena-bancada',
  bola(382, 84, 62, 'rgb(255 201 31 / .16)') + bola(382, 84, 44, 'rgb(255 201 31 / .22)')
  + caixa(-2000, 160, 4560, 12, 'madeira') + caixa(-2000, 172, 4560, 60, 'madeira2')
  + por(8, 54, 2.600, fonte('12 ~')) + por(172, 34, 3, transformador) + por(322, 48, 2.500, lampada) + por(444, 47, 2.500, multimetro)
  + traco('M33 141c0 34 118 40 142-46', 'vermelho', 4) + traco('M51 141c4 24 96 30 126 6', '#1b1f24', 4)
  + traco('M313 96c28 0 22 60 54 52', 'vermelho', 4) + traco('M398 148c36 16 60 14 92-6', '#1b1f24', 4));

const GAVETA_FUNDO = forma('M16 27h56l7 10H9z', 'var(--fig-fundo)');
const GAVETA_FRENTE = caixa(6, 36, 76, 28, 'gaveta', 1.500) + caixa(6, 36, 76, 3, 'gaveta2', 1) + caixa(31, 43, 26, 8, 'claro', 1) + traco('M35 47h18', '#8b877a', 1.500) + caixa(36, 55, 16, 3.500, '#12211b', 1.700);
const modulo = (x, y) => caixa(x, y, 6.500, 6.500, '#1b1f24') + caixa(x + 1.300, y + 1.300, 3.900, 3.900, 'claro') + caixa(x + 2.200, y + 2.200, 2.100, 2.100, '#1b1f24');
const CENAS = {
  celular: caixa(27, 1, 34, 64, 'preto', 5) + caixa(30, 6, 28, 50, 'claro', 1.500) + caixa(40, 59, 8, 2.500, 'metal2', 1.200) + modulo(34, 17) + modulo(47.500, 17) + modulo(34, 30.500)
    + traco('M43 18v3M43.500 25h3M36 27h5M48 27h5M44 31v5M48 32h2M53 31v4M48.500 36.500h3', '#1b1f24', 1.900) + traco('M38 47h12', 'gaveta', 3),
  prancheta: caixa(20, 5, 48, 60, 'papelao2', 2.500) + caixa(24, 11, 40, 50, 'claro', 1) + caixa(35, 1, 18, 9, 'metal2', 2)
    + traco('M41 21h18M41 33h14M41 45h18', '#8b877a', 2.400) + traco('M29 21l2.500 2.500 4.500-5M29 33l2.500 2.500 4.500-5', 'verde', 2.600) + traco('M29.500 42l5.500 5.500M35 42l-5.500 5.500', 'vermelho', 2.600),
  retirada: GAVETA_FUNDO + por(23, -3, .84, multimetro) + GAVETA_FRENTE + traco('M73 22V6M67 12l6-6 6 6', 'tinta', 3.600),
  devolucao: GAVETA_FUNDO + por(23, 10, .84, multimetro) + GAVETA_FRENTE + traco('M73 6v16M67 16l6 6 6-6', 'tinta', 3.600),
  falta: GAVETA_FUNDO + traco('M33 30V5a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v25', 'tinta', 2.400, 'stroke-dasharray="4 4.500"') + traco('M40 11.500a4 4 0 1 1 5.500 3.700c-1.200.500-1.500 1.300-1.500 2.800M44 22.500v.100', 'tinta', 2.800) + GAVETA_FRENTE,
  avaria: por(16, 7, 1.150, multimetro, 14) + traco('M36 20l9 9-6 6 10 11', '#ffffff', 4) + traco('M36 20l9 9-6 6 10 11', '#1b1f24', 1.800) + traco('M14 16l-8-4M13 28H4M20 7l-4-6M74 44l8 3M71 54l6 5', 'vermelho', 3.200),
};
export const cena = (nome) => svg(88, 66, 'cena', CENAS[nome] || '');

/** Contorno tracejado: lugar de um material que não está ali. */
export const lugarVazio = () => svg(48, 48, 'fig-item', traco('M16 7h16a5 5 0 0 1 5 5v30a5 5 0 0 1-5 5H16a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5z', 'var(--tinta2)', 2, 'stroke-dasharray="4 4.500"'));

/** Fim do registro: a corrente percorre o fio e a lâmpada acende. Sem animação, já aparece acesa. */
export const lampadaAcesa = () => svg(240, 150, 'lampada-ok',
  `<circle class="brilho" cx="120" cy="62" r="60" fill="${COR.amarelo}"/>${traco('M-400 138h496c16 0 24-4 24-14', 'metal2', 5)}
  <path class="corrente" pathLength="1" d="M-400 138h496c16 0 24-4 24-14" fill="none" stroke="${COR.amarelo}" stroke-width="5"/>
  <g class="bulbo">${por(60, 5, 2.500, lampada)}</g>`);
