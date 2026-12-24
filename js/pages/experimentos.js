// Roteiros de experimentos: materiais por bancada × nº de bancadas, cruzados com o estoque.

import { $, esc, abasTurmas } from '../ui/dom.js';
import { desenhoDe } from '../ui/figuras.js';
import { dialogoRoteiro } from '../ui/dialogos.js';
import { comOQueVolta, viabilidadeExperimento } from '../core/stock.js';

export async function render(main, store) {
  let itens = [], experimentos = [];

  async function carregar() {
    let movimentos;
    [itens, experimentos, movimentos] = await Promise.all([store.listarItens(), store.listarExperimentos(), store.listarMovimentos()]);
    itens = comOQueVolta(itens, movimentos); // o que está emprestado volta antes da próxima aula
    itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    experimentos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    desenhar();
  }

  function desenhar() {
    const porId = new Map(itens.map((i) => [i.id, i]));
    main.innerHTML = `
      <div class="cab">
        <div><h1>Práticas</h1><p>Diga o que uma bancada usa. O sistema faz a conta e confere o estoque.</p></div>
        <button class="prim" type="button" id="novo">Nova prática</button>
      </div>
      ${abasTurmas('experimentos')}
      ${experimentos.length ? `<ul class="lista">${experimentos.map((e) => {
        const v = viabilidadeExperimento(e, porId);
        const status = e.ativo === false ? '<span class="tag">Inativo</span>' : v.viavel ? '<span class="tag ok">Material completo</span>' : '<span class="tag alta">Falta material</span>';
        return `<li class="mat-roteiro"><span class="thumb">${desenhoDe(e.nome)}</span><div style="flex:1">
          <div class="linha"><b>${esc(e.nome)}</b>${status}</div>
          <p class="muted small" style="margin-top:4px">${e.materiais.length} materiais, ${e.bancadas} bancadas, dá para montar <span class="num">${Math.min(v.bancadasPossiveis, 99)}</span></p>
          ${v.faltando.length ? `<p class="small" style="margin-top:4px;color:var(--vermelho)">Falta: ${v.faltando.map((f) => `${esc(f.nome)} (tem ${f.tem}, precisa ${f.precisa})`).join('; ')}</p>` : ''}
          <button type="button" class="link" data-abrir="${esc(e.id)}" style="padding-left:0">Abrir e editar</button>
        </div></li>`;
      }).join('')}</ul>` : '<div class="vazio">Nenhuma prática cadastrada.</div>'}`;

    $('#novo', main).onclick = () => dialogoRoteiro(null, { store, itens, aoSalvar: carregar });
    main.querySelector('.lista')?.addEventListener('click', (ev) => {
      const id = ev.target.closest('[data-abrir]')?.dataset.abrir;
      if (id) dialogoRoteiro(experimentos.find((x) => x.id === id), { store, itens, aoSalvar: carregar });
    });
  }

  await carregar();
}
