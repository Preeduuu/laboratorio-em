// BUSCA GERAL do professor (lupa ou tecla /): materiais, turmas, práticas e telas em um campo só.

import { esc, thumb, carregarFotosVisiveis } from './dom.js';
import { icone } from './icones.js';
import { cena, desenhoDe } from './figuras.js';
import { abrirDialogo } from './dialogos.js';
import { procurar } from '../core/busca.js';

const TELAS = [
  ['aulas', 'Agenda de aulas', 'agendar marcar horario calendario'],
  ['itens-fora', 'Fora do armário', 'quem pegou emprestado devolver'],
  ['contagem', 'Contagem do armário', 'inventario conferir'],
  ['historico', 'Registros', 'historico movimentos anular'],
  ['relatorio', 'Relatório', 'imprimir pdf grafico'],
  ['inbox', 'Pedidos dos alunos', 'material novo'],
  ['professores', 'Professores', 'cadastro nome'],
  ['qr', 'Etiquetas QR', 'codigo imprimir'],
  ['ajuda', 'Como funciona', 'ajuda duvida'],
];
const POR_GRUPO = 6;

export async function abrirBusca(store) {
  const { dlg } = abrirDialogo({
    titulo: 'Procurar',
    corpo: '<input type="search" class="busca" autocomplete="off" placeholder="Material, turma ou prática" aria-label="Procurar no laboratório"><div class="achados" aria-live="polite"></div>',
  });
  dlg.classList.add('dlg-busca');
  const campo = dlg.querySelector('input'), lugar = dlg.querySelector('.achados');
  campo.focus();
  const [itens, turmas, experimentos] = await Promise.all([store.listarItens(), store.listarTurmas(), store.listarExperimentos()]);

  const linha = (href, figura, titulo, detalhe, lado = '') => `<li><a class="achado" href="${href}">${figura}<span><b>${esc(titulo)}</b><small>${esc(detalhe)}</small></span>${lado}</a></li>`;
  const grupo = (titulo, linhas) => (linhas.length ? `<h3>${titulo}</h3><ul class="lista">${linhas.slice(0, POR_GRUPO).join('')}</ul>` : '');
  const turmaDaPratica = (e) => turmas.find((t) => t.ativa !== false && t.experimentoIds?.includes(e.id));

  const desenhar = () => {
    const q = campo.value;
    const telas = procurar(TELAS, q, (t) => [t[1], t[2]]).map(([rota, nome]) => `<li><a class="achado" href="#${rota}">${icone('abrir')}<span><b>${nome}</b></span></a></li>`);
    if (!q.trim()) { lugar.innerHTML = grupo('Ir para', telas.concat()); return; }
    lugar.innerHTML = grupo('Materiais', procurar(itens, q, (i) => [i.nome, i.categoria, i.local, i.especificacoes, i.patrimonio])
      .map((i) => linha(`#itens-item.${esc(i.id)}`, thumb(i), i.nome, i.local || i.categoria || '', `<b class="num">${i.qtd}</b>`)))
      + grupo('Turmas', procurar(turmas, q, (t) => [t.nome, t.professor, t.periodo]).map((t) => linha(`#turma-${esc(t.id)}`, `<span class="thumb">${cena('prancheta')}</span>`, t.nome, t.professor || '')))
      + grupo('Práticas', procurar(experimentos, q, (e) => [e.nome]).map((e) => { const t = turmaDaPratica(e); return linha(t ? `#turma-${esc(t.id)}` : '#experimentos', `<span class="thumb">${desenhoDe(e.nome)}</span>`, e.nome, t?.nome || 'sem turma'); }))
      + grupo('Ir para', telas) || '<p class="vazio">Nada encontrado. Tente uma palavra só, como “cabo”.</p>';
    carregarFotosVisiveis(lugar, store);
  };
  campo.addEventListener('input', desenhar);
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lugar.querySelector('a')?.click(); } });
  lugar.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    dlg.close();
    // já está nesse endereço: o navegador não avisa a troca, então avisa à mão
    if (a.getAttribute('href') === decodeURIComponent(location.hash)) window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  desenhar();
}
