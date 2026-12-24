// Utilitários de interface pequenos. Todo dado vindo do banco passa por esc().

import { desenhoDe } from './figuras.js';

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtMoeda = (v) => moeda.format(v || 0);
export const fmtNum = (v) => new Intl.NumberFormat('pt-BR').format(v || 0);

export const ROTULO_PRIORIDADE = { alta: 'Urgente', media: 'Em breve', baixa: 'Revisar', ok: 'OK' };
export const tagPrioridade = (p) => `<span class="tag ${p}">${ROTULO_PRIORIDADE[p]}</span>`;

let timerToast;
export function toast(msg) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = msg;
  el.style.opacity = '1';
  clearTimeout(timerToast);
  timerToast = setTimeout(() => { el.style.opacity = '0'; }, 2600);
}

/** Diálogo de confirmação próprio (confirm() nativo é bloqueado em alguns contextos). */
export function confirmar(mensagem, { ok = 'Confirmar', perigo = false } = {}) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `
      <div class="dlg-corpo"><p>${esc(mensagem)}</p></div>
      <div class="dlg-pe">
        <button type="button" data-r="0">Cancelar</button>
        <button type="button" data-r="1" class="${perigo ? 'perigo' : 'prim'}">${esc(ok)}</button>
      </div>`;
    document.body.append(dlg);
    dlg.addEventListener('click', (e) => {
      const r = e.target.closest('[data-r]')?.dataset.r;
      if (r != null) dlg.close(r);
    });
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === '1'); dlg.remove(); });
    dlg.showModal();
  });
}

/** Carrega fotos só quando a miniatura aparece na tela (economiza leituras do Firestore). */
export function carregarFotosVisiveis(raiz, store) {
  const els = $$('[data-foto]', raiz);
  if (!els.length) return;
  const io = new IntersectionObserver((entradas) => {
    for (const en of entradas) {
      if (!en.isIntersecting) continue;
      io.unobserve(en.target);
      const el = en.target;
      store.obterFoto(el.dataset.foto).then((url) => {
        if (!url) return;
        const img = document.createElement('img');
        img.className = el.className; img.alt = el.dataset.alt || ''; img.src = url;
        el.replaceWith(img);
      }).catch(() => {});
    }
  }, { rootMargin: '200px' });
  els.forEach((el) => io.observe(el));
}

/** Miniatura: a foto real, quando houver; até ela chegar (ou sem foto), o desenho do material. */
export function thumb(item) {
  const foto = item.temFoto ? `data-foto="${esc(item.id)}" data-alt="${esc(item.nome)}"` : 'aria-hidden="true"';
  return `<span class="thumb" ${foto}>${desenhoDe(item.nome)}</span>`;
}

/** Cor da capa: segue a ordem de criação das turmas, para vizinhas não repetirem a cor. */
export const capaDaTurma = (turma, turmas) => `capa-${Math.max(0, turmas.map((t) => t.id).sort().indexOf(turma.id)) % 5}`;

export async function copiarTexto(texto, aviso = 'Copiado.') {
  try { await navigator.clipboard.writeText(texto); toast(aviso); }
  catch { toast('Não deu para copiar neste navegador.'); }
}

export function baixarArquivo(nome, conteudo, tipo = 'text/csv;charset=utf-8') {
  // dentro de uma moldura (visualização do Claude) o navegador bloqueia o download sem avisar
  if (window.self !== window.top) { toast('O download funciona no site publicado, não nesta visualização.'); return; }
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * ESCALA de estoque (v3): uma barra só, que mostra QUANTO DO NECESSÁRIO você tem.
 * "Necessário" = o maior entre o mínimo cadastrado e o que o experimento mais exigente pede.
 * A frase escrita ao lado diz a mesma coisa em palavras, para ninguém precisar decifrar a barra.
 */
export function escala(qtd, { minimo = 0, demanda = 0 } = {}) {
  const necessario = Math.max(minimo, demanda);
  if (necessario === 0) {
    return `<div class="escala"><p class="escala-texto">Tem <b>${qtd}</b></p></div>`;
  }
  const pct = Math.min(100, Math.round((qtd / necessario) * 100));
  const estado = qtd < demanda || qtd === 0 ? 'alta' : qtd < minimo ? 'media' : '';
  const falta = necessario - qtd;
  const frase = falta > 0
    ? `Tem <b>${qtd}</b> de ${necessario} necessários`
    : `Tem <b>${qtd}</b>, precisa de ${necessario}`;
  return `<div class="escala" role="img" aria-label="${esc(`Tem ${qtd} de ${necessario} necessários`)}">
    <p class="escala-texto">${frase}</p>
    <div class="escala-trilho"><i class="escala-nivel ${estado}" style="width:${pct}%"></i></div>
  </div>`;
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "2026-12-11" -> { dia: '11', mes: 'dez', semana: 'qui' } */
export function partesData(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const dt = new Date(a, m - 1, d, 12);
  return { dia: String(d), mes: MESES[m - 1], semana: DIAS[dt.getDay()] };
}

const abas = (rotulo, lista, ativa) => `<nav class="abas-secao nao-imprime" aria-label="${rotulo}">${lista.map(([rota, nome]) =>
  `<a href="#${rota}" ${rota === ativa ? 'aria-current="page"' : ''}>${nome}</a>`).join('')}</nav>`;
export const abasTurmas = (ativa) => abas('Turmas e experimentos', [['turmas', 'Turmas'], ['experimentos', 'Práticas'], ['aulas', 'Agenda']], ativa);
export const abasRelatorio = (ativa) => abas('Reposição e relatórios', [['reposicao', 'Comprar'], ['historico', 'Registros'], ['relatorio', 'Relatório']], ativa);

/**
 * Menu ⋮ com as ações secundárias (visual leve: uma ação principal visível, o resto aqui).
 * `opcoes` = lista de HTML de links/botões já prontos. Fecha sozinho ao clicar fora (ver app.js).
 */
export function menuMais(opcoes, rotulo = 'Mais opções') {
  const lista = opcoes.filter(Boolean);
  if (!lista.length) return '';
  return `<details class="mais"><summary aria-label="${esc(rotulo)}" title="${esc(rotulo)}">⋮</summary><div class="mais-menu">${lista.join('')}</div></details>`;
}
