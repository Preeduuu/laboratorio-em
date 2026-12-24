// Diálogos usados por mais de uma tela (turma, agenda, roteiros).
// `ctx` = { store, itens, experimentos, aulas, professores, turmas, aoSalvar }: os dados já carregados
// pela tela e o que fazer depois de gravar. `totais` (opcional) = itens somados ao que está emprestado.

import { esc, toast, confirmar, copiarTexto } from './dom.js';
import { viabilidadeExperimento, listaSeparacao, validarMovimento } from '../core/stock.js';
import { conflitosDeHorario, materiaisEmDisputa, validarHorario, registrosDoPosAula } from '../core/aulas.js';
import { nomeDaTurma, idDaTurma, aulasDaTurma, ehDoProfessor } from '../core/turmas.js';
import { hojeISO, fmtData } from '../core/dates.js';

/** Abre um diálogo com título, corpo e rodapé. Com `form: true`, o conteúdo fica num <form>. */
export function abrirDialogo({ titulo, corpo, pe = '', form = false }) {
  const dlg = document.createElement('dialog');
  const miolo = `
    <div class="dlg-cab"><h2>${esc(titulo)}</h2><button type="button" class="link" data-fechar>Fechar</button></div>
    <div class="dlg-corpo">${corpo}<div class="erros" data-erros role="alert"></div></div>
    ${pe ? `<div class="dlg-pe">${pe}</div>` : ''}`;
  dlg.innerHTML = form ? `<form novalidate>${miolo}</form>` : miolo;
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.querySelector('[data-fechar]').onclick = () => dlg.close();
  dlg.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', () => dlg.close()));
  dlg.showModal();
  return { dlg, form: dlg.querySelector('form'), erro: (t) => { dlg.querySelector('[data-erros]').textContent = t; } };
}

/** Liga o envio do formulário: valida, trava o botão, grava, fecha. Erro de gravação aparece no diálogo. */
function aoEnviar(d, validar, gravar) {
  d.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erros = validar();
    d.erro(erros.join(' '));
    if (erros.length) return;
    const btn = d.form.querySelector('[type=submit]');
    btn.disabled = true;
    try { await gravar(); d.dlg.close(); }
    catch (err) { btn.disabled = false; d.erro(err.message); }
  });
}

const opcoesProfessor = (professores, sel) => {
  const ativos = professores.filter((p) => p.ativo !== false || p.id === sel.professorId);
  const atual = ativos.find((p) => ehDoProfessor(sel, p));
  // professor que saiu do cadastro continua aparecendo na aula antiga
  const solto = !atual && sel.professor ? `<option value="" selected>${esc(sel.professor)}</option>` : '<option value="">Escolha</option>';
  return solto + ativos.map((p) => `<option value="${esc(p.id)}" ${p === atual ? 'selected' : ''}>${esc(p.nome)}</option>`).join('');
};

// ---------- turma ----------

export function dialogoTurma(turma, ctx) {
  const { store, experimentos, aulas, professores, turmas, aoSalvar } = ctx;
  const nova = !turma;
  const t = turma || { disciplina: '', codigo: '', periodo: '', professorId: ctx.professorId || '', professor: '', experimentoIds: [], ativa: true };
  const daTurma = nova ? [] : aulasDaTurma(t, aulas);
  const comAula = new Set(daTurma.map((a) => a.experimentoId));
  const d = abrirDialogo({
    titulo: nova ? 'Nova turma' : 'Editar turma', form: true,
    corpo: `
      <div class="campos">
        <label><span class="req">Disciplina</span><input name="disciplina" maxlength="60" value="${esc(t.disciplina)}" placeholder="Ex.: Física III"></label>
        <label>Turma<input name="codigo" maxlength="30" value="${esc(t.codigo)}" placeholder="Ex.: T01"></label>
        <label><span class="req">Professor</span><select name="professorId">${opcoesProfessor(professores, t)}</select></label>
        <label>Período<input name="periodo" maxlength="20" value="${esc(t.periodo)}" placeholder="Ex.: 2027.1"></label>
      </div>
      <fieldset><legend>Práticas desta turma</legend>
        ${experimentos.length ? `<div class="escolhas">${experimentos.map((e) => `
          <label class="check"><input type="checkbox" name="exp" value="${esc(e.id)}" ${t.experimentoIds?.includes(e.id) || comAula.has(e.id) ? 'checked' : ''} ${comAula.has(e.id) ? 'disabled' : ''}>
            <span>${esc(e.nome)}${comAula.has(e.id) ? ' <span class="muted small">com aula marcada</span>' : ''}</span></label>`).join('')}</div>`
          : '<p class="muted small">Nenhuma prática cadastrada ainda. Crie a turma e adicione as práticas depois.</p>'}
      </fieldset>`,
    pe: `${nova ? '' : `<button type="button" class="esq ${t.ativa === false ? '' : 'perigo'}" data-arquivar>${t.ativa === false ? 'Reativar turma' : 'Arquivar turma'}</button>`}
      <button type="submit" class="prim">${nova ? 'Criar turma' : 'Salvar'}</button>`,
  });
  const f = d.form;
  const ler = () => {
    const prof = professores.find((p) => p.id === f.professorId.value);
    const dados = {
      ...t, disciplina: f.disciplina.value.trim(), codigo: f.codigo.value.trim(), periodo: f.periodo.value.trim(),
      professorId: prof?.id || '', professor: prof?.nome || t.professor || '',
      experimentoIds: [...f.querySelectorAll('[name=exp]:checked')].map((c) => c.value),
    };
    dados.nome = nomeDaTurma(dados);
    return dados;
  };
  aoEnviar(d, () => {
    const x = ler(), erros = [];
    if (!x.disciplina) erros.push('Informe a disciplina.');
    if (!x.professor) erros.push('Escolha o professor.');
    // dois períodos podem ter a mesma "Física III — T01": só bloqueia entre turmas ativas
    if (turmas.some((o) => o.id !== t.id && o.ativa !== false && idDaTurma(o.nome) === idDaTurma(x.nome))) erros.push('Já existe uma turma ativa com esse nome.');
    return erros;
  }, async () => {
    const dados = ler();
    const id = await store.salvarTurma(dados);
    // o nome fica copiado na aula (o roteiro do aluno e os relatórios usam): mantém igual
    for (const a of daTurma) if (a.turma !== dados.nome || !a.turmaId) await store.salvarAula({ ...a, turma: dados.nome, turmaId: id });
    toast(nova ? 'Turma criada.' : 'Turma salva.');
    aoSalvar(id);
  });
  d.dlg.querySelector('[data-arquivar]')?.addEventListener('click', async () => {
    const arquivar = t.ativa !== false;
    if (arquivar && !(await confirmar('Arquivar esta turma? As práticas dela deixam de contar na reposição. Aulas e registros continuam guardados.', { ok: 'Arquivar' }))) return;
    await store.salvarTurma({ ...t, ativa: !arquivar });
    d.dlg.close(); toast(arquivar ? 'Turma arquivada.' : 'Turma reativada.'); aoSalvar(t.id);
  });
}

// ---------- aula ----------

/** `inicial` pré-preenche uma aula nova (ex.: a turma e o roteiro de onde a pessoa clicou). */
export function dialogoAula(aula, ctx, inicial = {}) {
  const { store, itens, totais = itens, experimentos, aulas, professores, turmas, aoSalvar } = ctx;
  const nova = !aula;
  const primeiro = experimentos.find((e) => e.id === inicial.experimentoId) || experimentos[0];
  const a = aula || { data: hojeISO(), experimentoId: primeiro?.id || '', bancadas: primeiro?.bancadas || 4, professor: '', turma: '', obs: '', ...inicial };
  const porId = new Map(totais.map((i) => [i.id, i]));
  const turmaDe = (id) => turmas.find((t) => t.id === id);
  const d = abrirDialogo({
    titulo: nova ? 'Agendar aula' : 'Editar aula', form: true,
    corpo: `
      ${experimentos.length ? '' : '<div class="faixa">Cadastre uma prática antes de agendar. <a href="#experimentos">Ir para práticas</a></div>'}
      <div class="campos">
        <label class="largo">Turma<select name="turmaId"><option value="">${!a.turmaId && a.turma ? esc(a.turma) : 'Sem turma'}</option>
          ${turmas.filter((t) => t.ativa !== false || t.id === a.turmaId).map((t) => `<option value="${esc(t.id)}" ${t.id === a.turmaId ? 'selected' : ''}>${esc(t.nome)}</option>`).join('')}</select></label>
        <label class="largo"><span class="req">Prática</span><select name="experimentoId">${experimentos.map((e) => `<option value="${esc(e.id)}" ${e.id === a.experimentoId ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></label>
        <label><span class="req">Data</span><input name="data" type="date" value="${esc(a.data)}"></label>
        <label>Início<input name="horaInicio" type="time" value="${esc(a.horaInicio || '')}"></label>
        <label>Fim<input name="horaFim" type="time" value="${esc(a.horaFim || '')}"></label>
        <label><span class="req">Bancadas</span><input name="bancadas" type="number" min="1" step="1" value="${esc(a.bancadas)}"></label>
        <label class="largo"><span class="req">Professor</span><select name="professorId">${opcoesProfessor(professores, a)}</select></label>
        <label class="largo">Aviso para a turma<input name="obs" value="${esc(a.obs)}" maxlength="200"></label>
      </div>
      <div data-previa></div>`,
    pe: `${nova ? '' : '<button type="button" class="perigo esq" data-excluir>Excluir</button>'}<button type="submit" class="prim">${nova ? 'Agendar' : 'Salvar'}</button>`,
  });
  const f = d.form;

  const previa = () => {
    const exp = experimentos.find((e) => e.id === f.experimentoId.value);
    if (!exp) return;
    const v = viabilidadeExperimento(exp, porId, parseInt(f.bancadas.value, 10) || 1);
    const pretendida = { id: a.id, data: f.data.value, horaInicio: f.horaInicio.value, horaFim: f.horaFim.value, experimentoId: exp.id, bancadas: v.bancadas };
    const choque = conflitosDeHorario(aulas, pretendida);
    const disputa = materiaisEmDisputa(pretendida, aulas, experimentos, porId);
    d.dlg.querySelector('[data-previa]').innerHTML = (choque.length ? `<div class="erros" style="margin-bottom:8px">O laboratório já está reservado nesse horário: ${choque.map((c) => `${esc(experimentos.find((e) => e.id === c.experimentoId)?.nome || 'aula')} (${esc(c.horaInicio)}–${esc(c.horaFim)}, ${esc(c.professor || '')})`).join('; ')}.${disputa.length ? ` Também não há material para as aulas juntas: ${disputa.map((x) => `${esc(x.nome)} (precisa de ${x.precisa}, tem ${x.tem})`).join(', ')}.` : ''}</div>` : '')
      + (v.viavel ? `<p class="small">O estoque atual cobre as ${v.bancadas} bancadas.</p>`
        : `<div class="erros">Com o estoque de hoje dá para ${v.bancadasPossiveis} de ${v.bancadas} bancadas. Falta: ${v.faltando.map((x) => `${esc(x.nome)} (${x.falta})`).join(', ')}. A falta já entra na reposição.</div>`);
  };
  f.turmaId.addEventListener('change', () => {
    const t = turmaDe(f.turmaId.value);
    if (t?.professorId) f.professorId.value = t.professorId;
  });
  f.experimentoId.addEventListener('change', () => {
    const exp = experimentos.find((e) => e.id === f.experimentoId.value);
    if (exp && nova) f.bancadas.value = exp.bancadas;
    previa();
  });
  f.bancadas.addEventListener('input', previa);
  ['data', 'horaInicio', 'horaFim'].forEach((n) => f[n].addEventListener('change', previa));
  previa();

  const ler = () => {
    const t = turmaDe(f.turmaId.value);
    const prof = professores.find((p) => p.id === f.professorId.value);
    return {
      ...a, // mantém id, status e pós-aula: salvar a aula substitui o documento inteiro
      data: f.data.value, experimentoId: f.experimentoId.value, bancadas: parseInt(f.bancadas.value, 10),
      turmaId: t?.id || '', turma: t?.nome || (aula && !aula.turmaId ? aula.turma || '' : ''),
      professorId: prof?.id || '', professor: prof?.nome || a.professor || '',
      obs: f.obs.value.trim(), horaInicio: f.horaInicio.value, horaFim: f.horaFim.value,
    };
  };
  aoEnviar(d, () => {
    const x = ler(), erros = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data)) erros.push('Informe a data.');
    if (!x.experimentoId) erros.push('Escolha a prática.');
    if (!Number.isInteger(x.bancadas) || x.bancadas < 1) erros.push('Bancadas deve ser 1 ou mais.');
    if (!x.professor) erros.push('Escolha o professor.');
    return [...erros, ...validarHorario(x)];
  }, async () => {
    const x = ler();
    // mudou o que precisa ser separado: a separação antiga não vale mais
    if (x.status === 'separada' && (x.experimentoId !== a.experimentoId || x.bancadas !== a.bancadas)) delete x.status;
    await store.salvarAula(x);
    toast(nova ? 'Aula agendada.' : 'Aula salva.');
    aoSalvar();
  });
  d.dlg.querySelector('[data-excluir]')?.addEventListener('click', async () => {
    if (!(await confirmar('Excluir esta aula da agenda?', { ok: 'Excluir', perigo: true }))) return;
    await store.excluirAula(a.id); d.dlg.close(); toast('Aula excluída.'); aoSalvar();
  });
}

const CHAVE_SEPARAR = 'labestoque:separando';
const lerSeparados = () => { try { return JSON.parse(localStorage.getItem(CHAVE_SEPARAR) || '{}'); } catch { return {}; } };
const gravarSeparados = (v) => { try { localStorage.setItem(CHAVE_SEPARAR, JSON.stringify(v)); } catch { /* sem espaço */ } };

/** Imprime só o diálogo aberto (o resto da página some no papel). */
function imprimirDialogo() {
  document.body.classList.add('imprime-dialogo');
  window.addEventListener('afterprint', () => document.body.classList.remove('imprime-dialogo'), { once: true });
  try { window.print(); } catch { document.body.classList.remove('imprime-dialogo'); toast('Impressão indisponível aqui.'); }
}

/** Lista de separação com caixas de marcar. O que já foi marcado fica salvo neste aparelho até a aula ser separada. */
export function dialogoSeparar(aula, { store, itens, experimentos, aoSalvar }) {
  const exp = experimentos.find((e) => e.id === aula.experimentoId);
  const bancadas = aula.bancadas || exp.bancadas;
  const lista = listaSeparacao(exp, bancadas, new Map(itens.map((i) => [i.id, i])));
  const marcados = new Set(lerSeparados()[aula.id] || []);
  const { dlg, erro } = abrirDialogo({
    titulo: `Separar: ${exp.nome}`,
    corpo: `
      <p class="muted small">${[fmtData(aula.data), aula.turma, `${bancadas} bancadas`].filter(Boolean).map(esc).join(', ')}. Ordenado por local, para fazer uma volta só pelo laboratório.</p>
      ${aula.status === 'separada' ? '' : '<p class="st nao-imprime" data-conta></p>'}
      <ul class="lista separar">${lista.map((l, i) => `
        <li class="${marcados.has(l.itemId) ? 'feito' : ''}">
          <input type="checkbox" id="sep${i}" value="${esc(l.itemId)}" ${marcados.has(l.itemId) ? 'checked' : ''}>
          <label for="sep${i}"><span class="nome"><b>${l.total}</b> × ${esc(l.nome)}</span>
            <span class="muted small">${esc(l.local || 'sem local')}, ${l.porBancada} por bancada</span></label>
          ${l.ok ? `<span class="muted small num">tem ${l.tem}</span>` : `<span class="tag alta">só tem ${l.tem}</span>`}
        </li>`).join('')}</ul>`,
    pe: `<button type="button" data-copiar>Copiar</button><button type="button" data-imprimir>Imprimir</button>
      ${aula.status === 'separada' ? '' : '<button type="button" class="prim" data-marcar>Tudo separado</button>'}`,
  });
  const contar = () => {
    const el = dlg.querySelector('[data-conta]');
    if (!el) return;
    const n = dlg.querySelectorAll('.separar input:checked').length;
    el.textContent = n === lista.length ? 'Tudo na mão. Agora toque em “Tudo separado”.' : `${n} de ${lista.length} separados`;
    el.className = `st nao-imprime ${n === lista.length ? 'ok' : ''}`;
  };
  contar();
  dlg.querySelector('.separar').addEventListener('change', (e) => {
    e.target.closest('li').classList.toggle('feito', e.target.checked);
    gravarSeparados({ ...lerSeparados(), [aula.id]: [...dlg.querySelectorAll('.separar input:checked')].map((c) => c.value) });
    contar();
  });
  dlg.querySelector('[data-imprimir]').onclick = imprimirDialogo;
  dlg.querySelector('[data-marcar]')?.addEventListener('click', async () => {
    try {
      await store.salvarAula({ ...aula, status: 'separada' });
      const { [aula.id]: _, ...resto } = lerSeparados(); gravarSeparados(resto);
      dlg.close(); toast('Material marcado como separado.'); aoSalvar();
    } catch (e) { erro(e.message); }
  });
  dlg.querySelector('[data-copiar]').onclick = () => copiarTexto(
    `Separar para ${exp.nome} (${fmtData(aula.data)}, ${bancadas} bancadas)\n`
    + lista.map((l) => `[ ] ${l.total} × ${l.nome} (${l.local || 'sem local'})${l.ok ? '' : ` só tem ${l.tem}`}`).join('\n'), 'Lista copiada.');
}

/** Pós-aula: o que faltou ou quebrou vira registro de estoque, já ligado à turma, e a aula fica concluída. */
export function dialogoPosAula(aula, { store, itens, experimentos, aoSalvar }) {
  const exp = experimentos.find((e) => e.id === aula.experimentoId);
  const porId = new Map(itens.map((i) => [i.id, i]));
  const d = abrirDialogo({
    titulo: 'Como foi a aula?', form: true,
    corpo: `
      <p class="muted small">${[exp.nome, fmtData(aula.data), aula.turma].filter(Boolean).map(esc).join(', ')}. Deixe em branco o que deu certo. Não repita o que os alunos já registraram pelo QR.</p>
      <table class="tabela-pos"><thead><tr><th>Material</th><th>Faltou</th><th>Quebrou</th></tr></thead><tbody>
      ${exp.materiais.map((m) => { const nome = esc(porId.get(m.itemId)?.nome || m.itemId); return `<tr data-item="${esc(m.itemId)}"><td>${nome}</td>
        <td><input type="number" min="0" step="1" inputmode="numeric" data-c="faltou" aria-label="Faltou: ${nome}"></td>
        <td><input type="number" min="0" step="1" inputmode="numeric" data-c="quebrou" aria-label="Quebrou: ${nome}"></td></tr>`; }).join('')}
      </tbody></table>
      <label>Observação<input name="nota" maxlength="200" placeholder="Ex.: fonte 2 oscilando"></label>`,
    pe: '<button type="submit" class="prim">Concluir aula</button>',
  });
  let pendentes = null; // se a internet cair no meio, tentar de novo não duplica o que já entrou
  aoEnviar(d, () => [], async () => {
    if (!pendentes) {
      const relato = {};
      d.form.querySelectorAll('[data-item]').forEach((tr) => {
        relato[tr.dataset.item] = { faltou: tr.querySelector('[data-c=faltou]').value, quebrou: tr.querySelector('[data-c=quebrou]').value };
      });
      const regs = registrosDoPosAula(relato, aula, exp, aula.professor, hojeISO());
      const semSaldo = regs.find((r) => r.tipo === 'avaria' && r.qtd > (porId.get(r.itemId)?.qtd ?? 0));
      if (semSaldo) throw new Error(`Quebrou mais ${porId.get(semSaldo.itemId)?.nome || 'material'} do que há em estoque. Confira o número.`);
      pendentes = { total: regs.length, regs };
    }
    while (pendentes.regs.length) { await store.registrarMovimento(pendentes.regs[0]); pendentes.regs.shift(); }
    await store.salvarAula({ ...aula, status: 'concluida', posAula: { registradoEm: hojeISO(), problemas: pendentes.total, nota: d.form.nota.value.trim() } });
    const n = pendentes.total;
    toast(n ? `Aula concluída. ${n} ${n === 1 ? 'registro entrou' : 'registros entraram'} no estoque.` : 'Aula concluída sem problemas.');
    aoSalvar();
  });
}

// ---------- compra que chegou ----------

/** Entrada de material comprado, já com a quantidade sugerida pela reposição. */
export function dialogoChegou(item, sugestao, { store, aoSalvar }) {
  const d = abrirDialogo({
    titulo: 'Chegou material', form: true,
    corpo: `<p>Quantos <b>${esc(item.nome)}</b> chegaram? Hoje tem ${item.qtd}.</p>
      <div class="campos">
        <label>Quantos chegaram<input name="qtd" type="number" inputmode="numeric" min="1" step="1" value="${sugestao || ''}"></label>
        <label>Preço de cada (R$)<input name="preco" type="number" inputmode="decimal" min="0" step="0.01" value="${item.precoUnit ?? ''}"></label>
      </div>`,
    pe: '<button type="submit" class="prim">Somar ao estoque</button>',
  });
  const ler = () => ({
    itemId: item.id, tipo: 'entrada', qtd: parseInt(d.form.qtd.value, 10), professor: 'Compra', data: hojeISO(), obs: '',
    precoUnit: d.form.preco.value === '' ? null : Number(d.form.preco.value),
  });
  aoEnviar(d, () => validarMovimento(ler(), item), async () => {
    const m = ler();
    await store.registrarMovimento(m);
    toast(`${m.qtd} × ${item.nome} no estoque.`); aoSalvar();
  });
}

// ---------- roteiro ----------

/** Editor de roteiro: materiais por bancada × bancadas, conferidos na hora com o estoque. */
export function dialogoRoteiro(exp, { store, itens, aoSalvar }) {
  const novo = !exp;
  const e = exp ? structuredClone(exp) : { nome: '', descricao: '', bancadas: 4, ativo: true, materiais: [] };
  const porId = new Map(itens.map((i) => [i.id, i]));
  const ordenados = [...itens].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const opcoes = (sel) => '<option value="">Escolha o material</option>' + ordenados.map((i) => `<option value="${esc(i.id)}" ${i.id === sel ? 'selected' : ''}>${esc(i.nome)} (${i.qtd})</option>`).join('');
  const d = abrirDialogo({
    titulo: novo ? 'Nova prática' : e.nome, form: true,
    corpo: `
      <div class="campos">
        <label class="largo"><span class="req">Nome da prática</span><input name="nome" maxlength="80" value="${esc(e.nome)}" placeholder="Ex.: Teste de transformador"></label>
        <label><span class="req">Bancadas por aula</span><input name="bancadas" type="number" min="1" step="1" value="${esc(e.bancadas)}"></label>
        <label class="check" style="align-self:end"><input type="checkbox" name="ativo" ${e.ativo !== false ? 'checked' : ''}> Usar na lista de compras</label>
        <label class="largo">Procedimento, um passo por linha<textarea name="descricao" rows="5">${esc(e.descricao)}</textarea></label>
      </div>
      <fieldset><legend>Materiais por bancada</legend>
        <div data-mats></div>
        <button type="button" data-add style="margin-top:10px">Adicionar material</button>
      </fieldset>
      <div data-previa></div>`,
    pe: `${novo ? '' : '<button type="button" class="perigo esq" data-excluir>Excluir</button>'}<button type="submit" class="prim">${novo ? 'Cadastrar' : 'Salvar'}</button>`,
  });
  const f = d.form, mats = d.dlg.querySelector('[data-mats]');
  const lerMateriais = () => [...mats.querySelectorAll('.mat-linha')].map((l) => ({ itemId: l.querySelector('select').value, qtdPorBancada: parseInt(l.querySelector('input').value, 10) }));
  const previa = () => {
    const materiais = lerMateriais().filter((m) => m.itemId && m.qtdPorBancada > 0);
    const v = viabilidadeExperimento({ bancadas: parseInt(f.bancadas.value, 10) || 1, materiais }, porId);
    d.dlg.querySelector('[data-previa]').innerHTML = !materiais.length ? '' : v.viavel ? `<p class="small">O estoque atual cobre as ${v.bancadas} bancadas.</p>`
      : `<div class="erros">Com o estoque atual dá para ${v.bancadasPossiveis} de ${v.bancadas} bancadas. Falta: ${v.faltando.map((x) => `${esc(x.nome)} (${x.falta})`).join(', ')}.</div>`;
  };
  const desenhar = () => {
    mats.innerHTML = e.materiais.length ? e.materiais.map((m, i) => `
      <div class="mat-linha">
        <select aria-label="Material">${opcoes(m.itemId)}</select>
        <input type="number" aria-label="Quantidade por bancada" min="1" step="1" value="${esc(m.qtdPorBancada)}">
        <button type="button" data-rem="${i}" aria-label="Remover material">×</button>
      </div>`).join('') : '<p class="muted small">Nenhum material ainda.</p>';
    previa();
  };
  desenhar();
  mats.addEventListener('input', previa);
  mats.addEventListener('click', (ev) => {
    const i = ev.target.closest('[data-rem]')?.dataset.rem;
    if (i != null) { e.materiais = lerMateriais(); e.materiais.splice(Number(i), 1); desenhar(); }
  });
  f.bancadas.addEventListener('input', previa);
  d.dlg.querySelector('[data-add]').onclick = () => {
    e.materiais = [...lerMateriais(), { itemId: '', qtdPorBancada: 1 }];
    desenhar();
    mats.querySelector('.mat-linha:last-child select').focus();
  };
  const ler = () => ({
    ...(e.id ? { id: e.id } : {}), nome: f.nome.value.trim(), descricao: f.descricao.value.trim(),
    bancadas: parseInt(f.bancadas.value, 10), ativo: f.ativo.checked, materiais: lerMateriais().filter((m) => m.itemId),
  });
  aoEnviar(d, () => {
    const x = ler(), erros = [];
    if (!x.nome) erros.push('Informe o nome.');
    if (!Number.isInteger(x.bancadas) || x.bancadas < 1) erros.push('Bancadas deve ser 1 ou mais.');
    if (!x.materiais.length) erros.push('Adicione pelo menos um material.');
    if (x.materiais.some((m) => !Number.isInteger(m.qtdPorBancada) || m.qtdPorBancada < 1)) erros.push('Quantidade por bancada deve ser 1 ou mais.');
    if (new Set(x.materiais.map((m) => m.itemId)).size !== x.materiais.length) erros.push('Há material repetido na lista.');
    return erros;
  }, async () => { const id = await store.salvarExperimento(ler()); toast('Prática salva.'); await aoSalvar(id); });
  d.dlg.querySelector('[data-excluir]')?.addEventListener('click', async () => {
    if (!(await confirmar(`Excluir a prática "${e.nome}"? Aulas já marcadas com ela ficam sem prática.`, { ok: 'Excluir', perigo: true }))) return;
    await store.excluirExperimento(e.id); d.dlg.close(); toast('Prática excluída.'); aoSalvar();
  });
}
