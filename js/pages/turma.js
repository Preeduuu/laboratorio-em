// UMA TURMA (#turma-<id>): os roteiros com o material de cada um conferido no estoque, a próxima aula
// e os registros que os alunos mandaram pelo QR para esta turma.

import { $, esc, menuMais, thumb, carregarFotosVisiveis, partesData, toast, capaDaTurma } from '../ui/dom.js';
import { desenhoDe } from '../ui/figuras.js';
import { dialogoTurma, dialogoAula, dialogoSeparar, dialogoPosAula, dialogoRoteiro } from '../ui/dialogos.js';
import { listaRegistros, ligarFotosDeRegistro } from '../ui/registros.js';
import { etapasDaAula } from '../core/aulas.js';
import { aulasDaTurma, bancadasDoRoteiro, ehOcorrencia, estadoDoMaterial, materiaisDaTurma, proximaAulaDaTurma, registrosDaTurma, roteirosDaTurma } from '../core/turmas.js';
import { comOQueVolta } from '../core/stock.js';
import { hojeISO } from '../core/dates.js';

const ESTADO = { falta: ['alta', 'Falta'], baixo: ['media', 'Acabando'], ok: ['ok', 'Tem'] };

export async function render(main, store, id) {
  let d, turma;
  const abertos = new Set(); // roteiros que a pessoa abriu continuam abertos quando a tela atualiza
  let primeiraVez = true;

  async function carregar() {
    const [itens, experimentos, movimentos, aulas, professores, turmas] = await Promise.all([
      store.listarItens(), store.listarExperimentos(), store.listarMovimentos(), store.listarAulas(), store.listarProfessores(), store.listarTurmas(),
    ]);
    d = { itens, totais: comOQueVolta(itens, movimentos), experimentos, movimentos, aulas, professores, turmas };
    turma = turmas.find((t) => t.id === id);
    desenhar();
  }
  const ctx = () => ({ store, ...d, aoSalvar: carregar });

  function desenhar() {
    if (!turma) { main.innerHTML = '<div class="vazio">Esta turma não existe mais. <a href="#turmas">Ver todas as turmas</a></div>'; return; }
    const porId = new Map(d.totais.map((i) => [i.id, i]));
    const exps = new Map(d.experimentos.map((e) => [e.id, e]));
    const daTurma = aulasDaTurma(turma, d.aulas);
    const quando = (e) => proximaAulaDaTurma(turma, d.aulas, { experimentoId: e.id })?.data || '9999';
    const roteiros = roteirosDaTurma(turma, d.experimentos, d.aulas).sort((a, b) => quando(a).localeCompare(quando(b)) || a.nome.localeCompare(b.nome, 'pt-BR'));
    const materiais = materiaisDaTurma(turma, { ...d, itens: d.totais });
    const atencao = materiais.filter((m) => m.estado !== 'ok');
    const registros = registrosDaTurma(turma, d.movimentos, d.aulas);
    const ordenados = [...registros.filter(ehOcorrencia), ...registros.filter((m) => !ehOcorrencia(m))];
    const semPos = daTurma.filter((a) => exps.has(a.experimentoId) && etapasDaAula(a, exps.get(a.experimentoId), porId).etapas.posAula === 'pendente');
    if (primeiraVez && roteiros[0]) { abertos.add(roteiros[0].id); primeiraVez = false; }

    main.innerHTML = `<div id="turma-raiz">
      <p class="volta"><a href="#turmas">Todas as turmas</a></p>
      <header class="turma-cab ${capaDaTurma(turma, d.turmas)}">${desenhoDe(roteiros[0]?.nome || turma.nome, true)}
        <div><h1>${esc(turma.disciplina || turma.nome)}</h1>
          <p>${[turma.codigo, turma.periodo, turma.professor].filter(Boolean).map(esc).join(', ')}${turma.ativa === false ? ' (arquivada)' : ''}</p></div>
        <button type="button" data-acao="editar">Editar turma</button>
      </header>

      <div class="turma-grade">
        <div>
          <section>
            <div class="sec-cab"><h2>Práticas</h2><div class="barra">
              <button type="button" data-acao="novo-roteiro">Nova prática</button>
              <button type="button" class="prim" data-acao="agendar" ${roteiros.length ? '' : 'disabled'}>Agendar aula</button></div></div>
            ${roteiros.length ? roteiros.map((e) => pratica(e, porId, daTurma)).join('')
              : '<div class="vazio">Esta turma ainda não tem prática. Use “Nova prática” ou escolha uma que já existe em “Editar turma”.</div>'}
          </section>
          <section>
            <div class="sec-cab"><h2>O que os alunos registraram</h2></div>
            ${ordenados.length ? listaRegistros(ordenados.slice(0, 10), { exps })
              : '<div class="vazio">Nada registrado para esta turma. O registro entra aqui quando o aluno escolhe a aula ou a turma no celular.</div>'}
          </section>
        </div>

        <aside>
          ${semPos.length ? `<section><h2>Como foi a aula?</h2><ul class="lista">${semPos.map((a) => `<li><b>${esc(exps.get(a.experimentoId).nome)}</b>
            <p class="muted small">${dia(a)}</p><button type="button" class="link" data-pos="${esc(a.id)}">Contar como foi</button></li>`).join('')}</ul></section>` : ''}
          <section><h2>Fique de olho</h2>
            ${atencao.length ? `<ul class="lista">${atencao.map((m) => `<li><a href="#itens-item.${esc(m.itemId)}"><b>${esc(m.nome)}</b></a>
              <p class="small ${m.estado === 'falta' ? 'texto-alerta' : 'muted'}">${m.estado === 'falta' ? `Tem ${m.tem}, precisa de ${m.precisa}` : `Tem ${m.tem}, abaixo do mínimo de ${m.item.minimo}`}</p></li>`).join('')}</ul>
              <p class="small"><a href="#reposicao">Ver na reposição</a></p>`
              : `<p class="muted small">${materiais.length ? 'Todo o material das práticas está disponível.' : 'Aparece aqui quando a turma tiver práticas.'}</p>`}
          </section>
        </aside>
      </div>
    </div>`;

    const raiz = $('#turma-raiz', main);
    carregarFotosVisiveis(raiz, store);
    ligarFotosDeRegistro(raiz, store);
    raiz.querySelectorAll('details.pratica').forEach((el) => el.addEventListener('toggle', () => { if (el.open) abertos.add(el.dataset.id); else abertos.delete(el.dataset.id); }));
    raiz.addEventListener('click', aoClicar);
  }

  const dia = (a) => { const p = partesData(a.data); return `${a.data === hojeISO() ? 'hoje' : `${p.semana}, ${p.dia} ${p.mes}`}${a.horaInicio ? `, ${esc(a.horaInicio)} às ${esc(a.horaFim)}` : ''}`; };

  /** Um roteiro: resumo sempre à vista; aberto, mostra o material cruzado com o estoque. */
  function pratica(e, porId, daTurma) {
    const aula = proximaAulaDaTurma(turma, d.aulas, { experimentoId: e.id });
    const et = aula ? etapasDaAula(aula, e, porId) : null;
    const bancadas = bancadasDoRoteiro(turma, e, d.aulas);
    const linhas = e.materiais.map((m) => { const item = porId.get(m.itemId); const precisa = m.qtdPorBancada * bancadas; return { m, item, precisa, estado: estadoDoMaterial(item, precisa) }; });
    const faltam = linhas.filter((l) => l.estado === 'falta').length;
    const eid = esc(e.id);
    const temAula = daTurma.some((a) => a.experimentoId === e.id);
    return `<details class="pratica" data-id="${eid}" ${abertos.has(e.id) ? 'open' : ''}>
      <summary><span class="pratica-nome"><span class="thumb">${desenhoDe(e.nome)}</span><span><b>${esc(e.nome)}</b>
          <span class="muted small">${aula ? dia(aula) : 'sem aula marcada'}, ${bancadas} bancadas</span></span></span>
        <span class="st ${faltam ? 'alta' : 'ok'}">${faltam ? `${faltam === 1 ? 'Falta 1 material' : `Faltam ${faltam} materiais`}` : 'Material completo'}</span></summary>
      <div class="pratica-corpo">
        <table class="tabela-mat">
          <thead><tr><th>Material</th><th class="r">Precisa</th><th class="r">Tem</th><th>Situação</th></tr></thead>
          <tbody>${linhas.map(({ m, item, precisa, estado }) => `<tr>
            <td>${item ? `<a class="mat" href="#itens-item.${esc(item.id)}">${thumb(item)}<span><b>${esc(item.nome)}</b><span class="muted small">${esc(item.local || 'sem local')}, ${m.qtdPorBancada} por bancada${item.fora ? `, ${item.fora} fora agora` : ''}</span></span></a>` : '<span class="muted">Item removido do estoque</span>'}</td>
            <td class="r num">${precisa}</td><td class="r num">${item?.qtd ?? 0}</td>
            <td><span class="tag ${ESTADO[estado][0]}">${ESTADO[estado][1]}</span></td></tr>`).join('')}</tbody>
        </table>
        <div class="barra pratica-acoes">
          ${aula ? (et.etapas.separacao === 'ok' ? '<span class="st ok">Material separado</span>' : `<button type="button" class="prim" data-separar="${esc(aula.id)}">Separar material</button>`) : `<button type="button" data-agendar="${eid}">Agendar aula</button>`}
          ${aula ? `<a class="btn" href="#roteiro-${esc(aula.id)}">Ver o que o aluno vê</a>` : ''}
          ${menuMais([
            aula ? `<button type="button" data-aula="${esc(aula.id)}">Editar aula</button><button type="button" data-agendar="${eid}">Agendar outra aula</button>` : '',
            aula && et.etapas.separacao === 'ok' ? `<button type="button" data-separar="${esc(aula.id)}">Lista de separação</button>` : '',
            `<button type="button" data-roteiro="${eid}">Editar prática</button>`,
            temAula ? '' : `<button type="button" data-tirar="${eid}">Tirar desta turma</button>`,
          ], `Mais opções de ${e.nome}`)}
        </div>
      </div>
    </details>`;
  }

  async function aoClicar(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    const { acao, agendar, separar, aula, pos, roteiro, tirar } = b.dataset;
    const acharAula = (x) => d.aulas.find((a) => a.id === x);
    const daTurma = { turmaId: turma.id, turma: turma.nome, professorId: turma.professorId, professor: turma.professor };
    if (acao === 'editar') dialogoTurma(turma, ctx());
    if (acao === 'agendar') dialogoAula(null, ctx(), { ...daTurma, experimentoId: roteirosDaTurma(turma, d.experimentos, d.aulas)[0]?.id });
    if (acao === 'novo-roteiro') {
      dialogoRoteiro(null, { ...ctx(), aoSalvar: async (novoId) => {
        await store.salvarTurma({ ...turma, experimentoIds: [...(turma.experimentoIds || []), novoId] });
        abertos.add(novoId); carregar();
      } });
    }
    if (agendar) dialogoAula(null, ctx(), { ...daTurma, experimentoId: agendar });
    if (separar) dialogoSeparar(acharAula(separar), ctx());
    if (aula) dialogoAula(acharAula(aula), ctx());
    if (pos) dialogoPosAula(acharAula(pos), ctx());
    if (roteiro) dialogoRoteiro(d.experimentos.find((e) => e.id === roteiro), ctx());
    if (tirar) {
      try { await store.salvarTurma({ ...turma, experimentoIds: turma.experimentoIds.filter((x) => x !== tirar) }); toast('Prática tirada da turma. Ela continua em Práticas.'); carregar(); }
      catch (e) { toast(e.message); }
    }
  }

  await carregar();
  return store.observar(carregar);
}
