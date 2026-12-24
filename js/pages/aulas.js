// Agenda de aulas práticas (versão "aulas"). Cada aula passa por 4 etapas:
// material → roteiro → separação → pós-aula. O sistema confere o estoque, avisa conflito de horário
// (reserva do lab), monta a lista de separação e, depois da aula, transforma o relato em registros.

import { $, esc, menuMais, partesData, abasTurmas } from '../ui/dom.js';
import { dialogoAula, dialogoSeparar, dialogoPosAula } from '../ui/dialogos.js';
import { comOQueVolta, proximasAulas } from '../core/stock.js';
import { hojeISO } from '../core/dates.js';
import { etapasDaAula, conflitosDeHorario } from '../core/aulas.js';

export async function render(main, store) {
  let itens, totais, experimentos, aulas, professores, turmas;
  const editavel = store.podeEditar();

  async function carregar() {
    let movimentos;
    [itens, experimentos, aulas, professores, turmas, movimentos] = await Promise.all([store.listarItens(), store.listarExperimentos(), store.listarAulas(), store.listarProfessores(), store.listarTurmas(), store.listarMovimentos()]);
    totais = comOQueVolta(itens, movimentos);
    desenhar();
  }
  const ctx = () => ({ store, itens, totais, experimentos, aulas, professores, turmas, aoSalvar: carregar });

  const ROT_ETAPA = { material: 'Material', roteiro: 'Passo a passo', separacao: 'Separado', posAula: 'Pós-aula' };
  // 4 bolinhas discretas no lugar da régua: o detalhe fica no texto da próxima ação.
  const pontos = (et) => `<span class="pontos" role="img" aria-label="${Object.entries(et.etapas).map(([k, v]) => `${ROT_ETAPA[k]}: ${v === 'ok' ? 'feito' : v === 'falta' ? 'falta' : 'pendente'}`).join(', ')}">${Object.values(et.etapas).map((v) => `<i class="${v}"></i>`).join('')}</span>`;

  /** Uma aula = um cartão com UMA ação principal; o resto vai para o menu ⋮. */
  function linhaAula(a, porId, exps) {
    const exp = exps.get(a.experimentoId);
    const p = partesData(a.data);
    const et = etapasDaAula(a, exp, porId);
    const conflito = conflitosDeHorario(aulas, a).length;
    const id = esc(a.id);
    let principal = '';
    if (exp && editavel && et.jaAconteceu && !et.concluida) principal = `<button type="button" class="prim btn-acao" data-pos="${id}">Contar como foi</button>`;
    else if (exp && !et.concluida && !et.jaAconteceu && et.etapas.separacao === 'pendente') principal = `<button type="button" class="btn-acao" data-separar="${id}">Separar material</button>`;
    const cls = et.concluida || et.proxima === 'Tudo pronto para a aula.' ? 'ok' : et.etapas.material === 'falta' || et.etapas.posAula === 'pendente' || !exp ? 'alta' : 'atencao';
    return `<li class="aula-card">
      <div class="data ${a.data === hojeISO() ? 'hoje' : ''}"><b>${p.dia}</b><span>${a.data === hojeISO() ? 'hoje' : `${p.mes} ${p.semana}`}</span></div>
      <div>
        <h3>${exp ? `<a href="#roteiro-${id}">${esc(exp.nome)}</a>` : 'Prática removida'}</h3>
        <div class="sub">${[a.horaInicio ? `${a.horaInicio}–${a.horaFim}` : '', a.turma, a.professor].filter(Boolean).map(esc).join(', ')}</div>
        <div style="margin-top:4px"><span class="st ${cls}">${esc(conflito ? 'Horário em conflito com outra aula.' : et.proxima)}</span>${pontos(et)}</div>
        ${principal ? `<div class="linha-acao">${principal.replace('btn-acao', '')}</div>` : ''}
      </div>
      <div class="acoes">${principal}
        ${menuMais([
          exp ? `<a href="#roteiro-${id}">Ver o que o aluno vê</a>` : '',
          exp && !principal.includes('data-separar') && !et.concluida ? `<button type="button" data-separar="${id}">Lista de separação</button>` : '',
          editavel ? `<button type="button" data-editar="${id}">Editar aula</button>` : '',
        ])}</div>
    </li>`;
  }

  function desenhar() {
    const porId = new Map(totais.map((i) => [i.id, i]));
    const exps = new Map(experimentos.map((e) => [e.id, e]));
    const porHora = (x, y) => x.data.localeCompare(y.data) || String(x.horaInicio || '').localeCompare(String(y.horaInicio || ''));
    const futuras = proximasAulas(aulas, Date.now(), 3650).sort(porHora);
    const idsFuturas = new Set(futuras.map((a) => a.id));
    const passadasTodas = aulas.filter((a) => !idsFuturas.has(a.id)).sort((a, b) => b.data.localeCompare(a.data));
    // aula que já passou e ninguém registrou como foi: fica à vista até o pós-aula
    const semPos = passadasTodas.filter((a) => a.status !== 'concluida' && exps.has(a.experimentoId));
    const passadas = passadasTodas.filter((a) => !semPos.includes(a));

    main.innerHTML = `<div id="aulas-raiz">
      <div class="cab">
        <div><h1>Agenda</h1></div>
        ${editavel ? '<button class="prim" type="button" id="nova">Agendar aula</button>' : ''}
      </div>
      ${abasTurmas('aulas')}
      ${semPos.length ? `<section>
        <div class="sec-cab"><h2>Como foi a aula?</h2><p>${semPos.length}</p></div>
        <ul class="cards">${semPos.map((a) => linhaAula(a, porId, exps)).join('')}</ul>
      </section>` : ''}
      <section>
        <div class="sec-cab"><h2>Próximas</h2><p>${futuras.length} ${futuras.length === 1 ? 'aula' : 'aulas'}</p></div>
        ${futuras.length ? `<ul class="cards">${futuras.map((a) => linhaAula(a, porId, exps)).join('')}</ul>`
          : `<div class="vazio">Nenhuma aula agendada.${editavel ? ' Use “Agendar aula” para planejar a próxima prática.' : ''}</div>`}
      </section>
      ${passadas.length ? `<section>
        <details><summary>Aulas anteriores (${passadas.length})</summary>
          <ul class="cards">${passadas.map((a) => linhaAula(a, porId, exps)).join('')}</ul>
        </details>
      </section>` : ''}</div>`;

    $('#nova', main)?.addEventListener('click', () => dialogoAula(null, ctx()));
    $('#aulas-raiz', main).addEventListener('click', (e) => {
      const sep = e.target.closest('[data-separar]')?.dataset.separar;
      const ed = e.target.closest('[data-editar]')?.dataset.editar;
      const pos = e.target.closest('[data-pos]')?.dataset.pos;
      if (pos) dialogoPosAula(aulas.find((a) => a.id === pos), ctx());
      if (sep) dialogoSeparar(aulas.find((a) => a.id === sep), ctx());
      if (ed) dialogoAula(aulas.find((a) => a.id === ed), ctx());
    });
  }

  await carregar();
  return store.observar(carregar);
}
