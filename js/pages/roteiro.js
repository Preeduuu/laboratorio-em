// ROTEIRO da aula, para o aluno (sem login). Duas telas:
//  #roteiro           → lista das próximas aulas do laboratório
//  #roteiro-<aulaId>  → o roteiro de uma aula: quando, onde, o que vai usar por bancada e o procedimento.
// O link de uma aula pode ser colado no Classroom: o Classroom continua sendo a sala de aula da turma,
// e este app cuida do que é do laboratório (material, bancada, registro).

import { esc, partesData, copiarTexto, thumb, carregarFotosVisiveis } from '../ui/dom.js';
import { icone } from '../ui/icones.js';
import { proximasAulas } from '../core/stock.js';
import { fmtData, hojeISO } from '../core/dates.js';

export async function render(main, store, param) {
  const [itens, experimentos, aulas] = await Promise.all([store.listarItens(), store.listarExperimentos(), store.listarAulas()]);
  const porId = new Map(itens.map((i) => [i.id, i]));
  const exps = new Map(experimentos.map((e) => [e.id, e]));
  const aula = param ? aulas.find((a) => a.id === param) : null;
  const linkDe = (id) => `${location.href.split('#')[0]}#roteiro-${id}`;

  if (!aula) {
    const prox = proximasAulas(aulas, Date.now(), 60)
      .filter((a) => exps.has(a.experimentoId))
      .sort((x, y) => x.data.localeCompare(y.data) || String(x.horaInicio || '').localeCompare(String(y.horaInicio || '')));
    main.innerHTML = `
      <div class="cab"><div><h1>Próximas aulas</h1>
        <p>Toque na sua aula para ver o que fazer.</p></div></div>
      ${param ? '<div class="erros">Essa aula não existe mais ou foi remarcada. Veja a lista abaixo.</div>' : ''}
      ${prox.length ? `<ul class="lista">${prox.map((a) => {
        const p = partesData(a.data);
        return `<li><a class="aula" href="#roteiro-${esc(a.id)}">
          <div class="dia ${a.data === hojeISO() ? 'hoje' : ''}"><b>${p.dia}</b><span>${p.mes}</span><span>${p.semana}</span></div>
          <div><b>${esc(exps.get(a.experimentoId).nome)}</b>
            <p class="muted small">${[a.horaInicio ? `${a.horaInicio}–${a.horaFim}` : '', a.turma, a.professor].filter(Boolean).map(esc).join(', ')}</p></div>
          ${icone('abrir')}</a></li>`;
      }).join('')}</ul>` : '<div class="vazio">Nenhuma aula prática agendada nos próximos 60 dias.</div>'}`;
    return;
  }

  const exp = exps.get(aula.experimentoId);
  const p = partesData(aula.data);
  const passos = String(exp?.descricao || '').split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => l.replace(/^\d+[.)]\s*/, ''));
  main.innerHTML = `
    <article class="roteiro">
      <p class="small"><a href="#roteiro">Todas as aulas</a></p>
      <div class="cab"><div>
        <h1>${esc(exp?.nome || 'Prática removida')}</h1>
        <p>${p.semana}, ${fmtData(aula.data)}${aula.horaInicio ? `, das ${aula.horaInicio} às ${aula.horaFim}` : ''}${aula.turma ? `. ${esc(aula.turma)}` : ''}${aula.professor ? `, ${esc(aula.professor)}` : ''}.</p>
      </div></div>

      <section>
        <h2>Material de cada bancada</h2>
        ${exp?.materiais?.length ? `<a class="btn prim grande" href="#registrar-kit.${esc(aula.id)}">Pegar o kit da bancada</a>` : ''}
        <ul class="lista">${(exp?.materiais || []).map((m) => {
          const it = porId.get(m.itemId);
          return `<li class="mat-roteiro">${thumb(it || { nome: m.itemId })}<div><b>${m.qtdPorBancada} × ${esc(it?.nome || m.itemId)}</b>
            ${it?.especificacoes ? `<p class="muted small">${esc(it.especificacoes)}</p>` : ''}</div></li>`;
        }).join('')}</ul>
      </section>

      <section>
        <h2>Passo a passo</h2>
        ${passos.length ? `<ol class="procedimento">${passos.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`
          : '<div class="vazio">O professor ainda não escreveu o procedimento desta prática.</div>'}
        ${aula.obs ? `<p class="small" style="margin-top:10px"><b>Aviso do professor:</b> ${esc(aula.obs)}</p>` : ''}
      </section>

      <section>
        <h2>Durante a aula</h2>
        <p class="small">Devolveu, faltou ou quebrou? Registre na hora.</p>
        <div class="barra" style="margin-top:10px">
          <a class="btn" href="#registrar-aula.${esc(aula.id)}">Registrar outra coisa</a>
          <button type="button" id="copiar-link">Copiar link para o Classroom</button>
        </div>
      </section>
    </article>`;
  carregarFotosVisiveis(main, store);
  main.querySelector('#copiar-link').onclick = () => copiarTexto(linkDe(aula.id), 'Link copiado. Cole no mural ou na atividade da turma no Classroom.');
}
