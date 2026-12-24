// Roteador por hash + controle dos dois modos do app (v3):
//  - ALUNO (sem login): registro de material e roteiro das aulas, sem o resto do menu.
//  - PROFESSOR (com cadastro): Turmas e experimentos (tela principal), Estoque e cadastro, Reposição.

import { getStore } from './data/store.js';
import { $, $$, esc, toast, confirmar } from './ui/dom.js';
import { icone } from './ui/icones.js';
import { abrirDialogo } from './ui/dialogos.js';
import { abrirBusca } from './ui/busca-geral.js';
import { enviarFila, filaPendente } from './data/fila.js';
import { limparComigo } from './data/comigo.js';

const PAGINAS = {
  inicio: () => import('./pages/inicio.js'),
  turmas: () => import('./pages/turmas.js'),
  turma: () => import('./pages/turma.js'),
  reposicao: () => import('./pages/reposicao.js'),
  registrar: () => import('./pages/registrar.js'),
  itens: () => import('./pages/itens.js'),
  aulas: () => import('./pages/aulas.js'),
  experimentos: () => import('./pages/experimentos.js'),
  historico: () => import('./pages/historico.js'),
  relatorio: () => import('./pages/relatorio.js'),
  professores: () => import('./pages/professores.js'),
  qr: () => import('./pages/qr.js'),
  contagem: () => import('./pages/contagem.js'),
  inbox: () => import('./pages/inbox.js'),
  roteiro: () => import('./pages/roteiro.js'),
  ajuda: () => import('./pages/ajuda.js'),
};
const ROTAS_ALUNO = new Set(['inicio', 'registrar', 'roteiro', 'ajuda']);
// Telas que aparecem como parte de outra seção do menu.
const SECAO_DO_MENU = { turma: 'turmas', experimentos: 'turmas', aulas: 'turmas', roteiro: 'turmas', relatorio: 'reposicao', historico: 'reposicao', contagem: 'itens' };
const APELIDOS = { painel: 'turmas' }; // endereço da versão anterior

let limparAnterior = null;
let store;

function lerRota() {
  const h = decodeURIComponent(location.hash.slice(1));
  const [bruto, ...resto] = h.split('-');
  const nome = APELIDOS[bruto] || bruto;
  return PAGINAS[nome] ? { nome, param: resto.join('-') || null } : { nome: null, param: null };
}

async function navegar() {
  const professor = store.podeEditar();
  document.body.classList.toggle('modo-aluno', !professor);
  let { nome, param } = lerRota();
  if (!nome || nome === 'inicio') nome = professor ? 'turmas' : 'inicio';
  // aluno só registra: qualquer outra tela leva ao registro
  if (!professor && !ROTAS_ALUNO.has(nome)) { nome = 'registrar'; param = null; }

  document.body.classList.toggle('tela-inicio', nome === 'inicio');

  const secao = SECAO_DO_MENU[nome] || nome;
  $$('[data-rota]').forEach((a) => (a.dataset.rota === secao || a.dataset.rota === nome ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  // diálogos de uma tela não podem sobrar por cima da próxima
  document.querySelectorAll('dialog').forEach((d) => { if (d.open) d.close(); d.remove(); });
  if (typeof limparAnterior === 'function') limparAnterior();
  limparAnterior = null;
  const main = $('#app');
  main.innerHTML = '<p class="muted">Carregando…</p>';
  try {
    const mod = await PAGINAS[nome]();
    limparAnterior = await mod.render(main, store, param, { entrar, sair });
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="erros">${e.code === 'unavailable' ? esc(e.message) : `Erro ao abrir a tela: ${esc(e.message)}`}</div>
      <button type="button" class="btn" id="de-novo">Tentar de novo</button>`;
    $('#de-novo', main).onclick = navegar;
  }
  window.scrollTo(0, 0);
}

async function entrar() {
  try {
    const ok = await store.entrarAdmin();
    if (!ok) { toast(`Esta conta ainda não está cadastrada como professor. Código (UID): ${store.usuario().uid}`); return; }
    atualizarTopo();
    irPara('turmas');
  } catch { toast('Login cancelado ou bloqueado pelo navegador.'); }
}

async function sair() {
  await store.sair();
  atualizarTopo();
  irPara('inicio');
}

// Muda de tela; se já está no endereço certo, o navegador não avisa a troca, então redesenha à mão.
function irPara(rota) {
  if (location.hash === `#${rota}`) navegar(); else location.hash = `#${rota}`;
}

function atualizarTopo() {
  const u = store.usuario();
  const demo = store.modo === 'demo';
  $('#quem').innerHTML = u.admin ? `${esc(u.nome)}<br><button type="button" class="link" id="sair-lateral">Sair</button>` : '';
  $('#sair-lateral')?.addEventListener('click', sair);

  const el = $('#aviso');
  if (!demo) { el.innerHTML = ''; return; }
  el.innerHTML = u.admin
    ? '<div><span>Modo de teste: nada aqui é real.</span><button type="button" class="link" id="opcoes-teste">Opções</button></div>'
    : '<div><span>Modo de teste: nada aqui é real.</span></div>';
  $('#opcoes-teste')?.addEventListener('click', opcoesDeTeste);
}

function opcoesDeTeste() {
  const { dlg } = abrirDialogo({
    titulo: 'Modo de teste',
    corpo: `<p>Pode mexer à vontade: tudo o que você fizer fica só neste aparelho.</p>
      <ul class="lista">
        <li class="linha"><span><b>Voltar aos exemplos</b><br><span class="muted small">Desfaz o que você mexeu.</span></span><button type="button" data-t="exemplos">Voltar</button></li>
        <li class="linha"><span><b>Começar vazio</b><br><span class="muted small">Para treinar o cadastro desde o início.</span></span><button type="button" data-t="vazio">Esvaziar</button></li>
      </ul>`,
  });
  dlg.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (!t) return;
    const vazio = t === 'vazio';
    if (!(await confirmar(vazio ? 'Apagar os dados de exemplo e começar com o laboratório vazio?' : 'Apagar o que você registrou aqui e voltar aos dados de exemplo?', { ok: vazio ? 'Esvaziar' : 'Voltar aos exemplos', perigo: true }))) return;
    await (vazio ? store.comecarVazio() : store.restaurarExemplo());
    limparComigo(); // o que "está com você" era do estoque apagado
    dlg.close(); toast(vazio ? 'Laboratório vazio. Comece pelo inventário.' : 'Dados de exemplo de volta.'); irPara('turmas');
  });
}

/** Tema claro/escuro: começa seguindo o celular; o botão fixa a escolha. */
function temaAtual() {
  const t = document.documentElement.dataset.theme;
  if (t) return t === 'dark' ? 'escuro' : 'claro';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}
function rotularTema() {
  const proximo = temaAtual() === 'escuro' ? 'claro' : 'escuro';
  $$('.trocar-tema').forEach((b) => { b.textContent = `Tema ${proximo}`; b.setAttribute('aria-label', `Mudar para o tema ${proximo}`); });
}
function trocarTema() {
  const novo = temaAtual() === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.dataset.theme = novo === 'escuro' ? 'dark' : 'light';
  try { localStorage.setItem('labestoque:tema', novo); } catch { /* ok */ }
  rotularTema();
  window.dispatchEvent(new Event('resize')); // gráficos redesenham com as cores novas
}
document.addEventListener('click', (e) => {
  if (e.target.closest('.trocar-tema, [data-tema]')) trocarTema();
  if (e.target.closest('.abrir-busca')) abrirBusca(store);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || !store?.podeEditar() || document.querySelector('dialog[open]') || e.target.closest?.('input, textarea, select')) return;
  e.preventDefault(); abrirBusca(store);
});
$$('[data-icone]').forEach((a) => a.insertAdjacentHTML('afterbegin', icone(a.dataset.icone)));
// Menu ⋮: fecha ao clicar fora ou ao escolher uma opção.
document.addEventListener('click', (e) => {
  document.querySelectorAll('details.mais[open]').forEach((d) => { if (!d.contains(e.target) || e.target.closest('.mais-menu')) d.open = false; });
});

// App instalável (PWA): só no site publicado (https). Em ambientes que não permitem, apenas não instala.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
rotularTema();

(async () => {
  try {
    store = await getStore();
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = `<div class="erros">Não foi possível conectar ao banco de dados: ${esc(e.message)}</div>`;
    return;
  }
  atualizarTopo();
  // Registros guardados sem internet: envia ao abrir o app e sempre que a conexão voltar.
  const tentarFila = async () => {
    if (!filaPendente().length) return;
    const r = await enviarFila(store);
    if (r.enviados) toast(`${r.enviados} ${r.enviados === 1 ? 'registro guardado foi enviado' : 'registros guardados foram enviados'}.`);
  };
  window.addEventListener('online', tentarFila);
  tentarFila();
  $('#sou-professor').addEventListener('click', entrar);
  window.addEventListener('hashchange', navegar);
  navegar();
})();
