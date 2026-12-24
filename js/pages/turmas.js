// TURMAS: a tela principal do professor, no estilo do Classroom.
//  1. Laboratório sem inventário → "Comece pelo inventário" (tudo depende dele).
//  2. Com inventário → o que resolver agora, os cartões das turmas e o que chegou pelo QR.
// O seletor de professor filtra a tela inteira e fica lembrado neste aparelho.

import { $, esc, menuMais, toast, baixarArquivo, partesData, abasTurmas, capaDaTurma } from '../ui/dom.js';
import { icone } from '../ui/icones.js';
import { desenhoDe } from '../ui/figuras.js';
import { dialogoTurma, abrirDialogo } from '../ui/dialogos.js';
import { listaRegistros, ligarFotosDeRegistro } from '../ui/registros.js';
import { relatorioReposicao, comOQueVolta, materialEmUso, calibracoesProximas } from '../core/stock.js';
import { etapasDaAula } from '../core/aulas.js';
import { aulasDaTurma, aulasDeTurmasAtivas, ehDoProfessor, ehOcorrencia, materiaisDaTurma, ocorrenciasRecentes, planejarMigracao, proximaAulaDaTurma, registrosDaTurma, roteirosDaTurma } from '../core/turmas.js';
import { fmtData, hojeISO, diasAtrasISO } from '../core/dates.js';

const CHAVE_PROF = 'labestoque:professor-painel';
const lerProf = () => { try { return localStorage.getItem(CHAVE_PROF) || ''; } catch { return ''; } };
const gravarProf = (v) => { try { localStorage.setItem(CHAVE_PROF, v); } catch { /* ok */ } };

export async function render(main, store, param, { sair } = {}) {
  let d;
  let idProf = lerProf();

  async function carregar() {
    const [itens, experimentos, movimentos, aulas, professores, turmas, pedidos] = await Promise.all([
      store.listarItens(), store.listarExperimentos(), store.listarMovimentos(), store.listarAulas(),
      store.listarProfessores(), store.listarTurmas(), store.listarPedidos(),
    ]);
    const totais = comOQueVolta(itens, movimentos);
    d = { itens, totais, experimentos, movimentos, aulas, professores, turmas, pedidos,
      porId: new Map(totais.map((i) => [i.id, i])), exps: new Map(experimentos.map((e) => [e.id, e])) };
    desenhar();
  }
  const ctx = () => ({ store, ...d, professorId: idProf, aoSalvar: carregar });

  function desenhar() {
    if (!d.itens.length) { telaInventario(); return; }
    const professores = d.professores.filter((p) => p.ativo !== false);
    const prof = professores.find((p) => p.id === idProf) || null;
    const meu = (x) => !prof || ehDoProfessor(x, prof);
    const ativas = d.turmas.filter((t) => t.ativa !== false && meu(t)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const arquivadas = d.turmas.filter((t) => t.ativa === false && meu(t));
    const chegou = d.movimentos.filter((m) => meu(m) && ['retirada', 'devolucao', 'falta', 'avaria'].includes(m.tipo) && m.data >= diasAtrasISO(14));
    // o que deu problema vem antes; dentro de cada grupo, o mais novo primeiro (já vem ordenado)
    const registros = [...chegou.filter(ehOcorrencia), ...chegou.filter((m) => !ehOcorrencia(m))].slice(0, 6);
    const migracao = planejarMigracao(d);
    const [primeira, ...resto] = pendencias(meu);

    main.innerHTML = `<div id="turmas-raiz">
      <div class="cab"><h1>Turmas</h1>
        <div class="barra">
          ${menuMais(['<button type="button" data-acao="nova">Nova turma</button>', '<a href="#inbox">Pedidos dos alunos</a>', '<a href="#professores">Professores</a>', '<a href="#qr">Etiquetas QR</a>',
            '<button type="button" data-acao="backup">Baixar backup</button>', '<button type="button" data-tema>Mudar para claro ou escuro</button>', '<button type="button" data-acao="sair">Sair do modo professor</button>'])}
        </div>
      </div>
      ${abasTurmas('turmas')}

      ${migracao.aulas.length ? `<div class="faixa-acao"><p><b>${migracao.aulas.length} ${migracao.aulas.length === 1 ? 'aula ainda não está ligada' : 'aulas ainda não estão ligadas'} a uma turma.</b> O sistema cria as turmas pelo nome escrito em cada aula. Estoque e registros não mudam.</p>
        <button type="button" data-acao="migrar">Organizar em turmas</button></div>` : ''}

      ${primeira ? `<section>
        <div class="proximo ${primeira.nivel}"><div><p>${primeira.texto}</p><small>${primeira.detalhe}</small></div><a class="btn" href="${primeira.link}">${primeira.botao}</a></div>
        ${resto.length ? `<details class="outras"><summary>Mais ${resto.length} ${resto.length === 1 ? 'pendência' : 'pendências'}</summary>
          <ul>${resto.map((x) => `<li><span>${x.texto}<small class="muted" style="display:block">${x.detalhe}</small></span><a class="btn" href="${x.link}">${x.botao}</a></li>`).join('')}</ul></details>` : ''}
      </section>` : ''}

      <section>
        ${professores.length > 1 ? `<div class="filtros"><select id="filtro-prof" aria-label="Mostrar turmas de"><option value="">Turmas de todos</option>${professores.map((p) => `<option value="${esc(p.id)}" ${p === prof ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></div>` : ''}
        ${ativas.length ? '' : `<p class="muted" style="margin-bottom:16px">${prof ? `${esc(prof.nome)} ainda não tem turma.` : 'Nenhuma turma ainda.'} A turma junta as práticas, as aulas e o material de cada prática.</p>`}
        <ul class="turmas">${ativas.map(cartao).join('')}<li><button type="button" class="turma-nova" data-acao="nova">${icone('registrar')}Nova turma</button></li></ul>
        ${arquivadas.length ? `<details><summary>Turmas arquivadas (${arquivadas.length})</summary><ul class="lista">${arquivadas.map((t) => `<li><a href="#turma-${esc(t.id)}">${esc(t.nome)}</a> <span class="muted small">${esc(t.periodo || '')}</span></li>`).join('')}</ul></details>` : ''}
      </section>

      <section>
        <div class="sec-cab"><h2>O que os alunos registraram</h2><a href="#historico">Ver tudo</a></div>
        ${registros.length ? listaRegistros(registros, { exps: d.exps, turmas: new Map(d.turmas.map((t) => [t.id, t])) })
          : '<div class="vazio">Nenhum registro nos últimos 14 dias.</div>'}
      </section>
    </div>`;

    const raiz = $('#turmas-raiz', main);
    ligarFotosDeRegistro(raiz, store);
    $('#filtro-prof', main)?.addEventListener('change', (e) => { idProf = e.target.value; gravarProf(idProf); desenhar(); });
    raiz.addEventListener('click', async (e) => {
      const acao = e.target.closest('[data-acao]')?.dataset.acao;
      if (acao === 'nova') dialogoTurma(null, { ...ctx(), aoSalvar: (id) => { location.hash = `#turma-${id}`; } });
      if (acao === 'backup') fazerBackup();
      if (acao === 'sair') sair?.();
      if (acao === 'migrar') {
        e.target.disabled = true;
        try { await store.aplicarMigracao(migracao); toast('Aulas organizadas em turmas.'); carregar(); }
        catch (err) { e.target.disabled = false; toast(`Não deu para organizar: ${err.message}`); }
      }
    });
  }

  /** Cartão da turma: quem, próxima aula e o estado do material. O cartão inteiro abre a turma. */
  function cartao(t) {
    const prox = proximaAulaDaTurma(t, d.aulas);
    const roteiros = roteirosDaTurma(t, d.experimentos, d.aulas);
    const faltam = materiaisDaTurma(t, { ...d, itens: d.totais }).filter((m) => m.estado === 'falta');
    const oc = ocorrenciasRecentes(registrosDaTurma(t, d.movimentos, d.aulas));
    const p = prox && partesData(prox.data);
    const estado = !roteiros.length ? ['', 'Sem práticas ainda']
      : faltam.length ? ['alta', `Falta ${faltam.slice(0, 2).map((m) => esc(m.nome)).join(', ')}${faltam.length > 2 ? ` e mais ${faltam.length - 2}` : ''}`]
        : ['ok', 'Material completo'];
    return `<li><a class="turma" href="#turma-${esc(t.id)}">
      <span class="turma-topo ${capaDaTurma(t, d.turmas)}">${desenhoDe(roteiros[0]?.nome || t.nome, true)}<b>${esc(t.disciplina || t.nome)}</b><span>${[t.codigo, t.professor].filter(Boolean).map(esc).join(', ')}</span></span>
      <span class="turma-corpo">
        <span class="turma-prox">${prox ? `<b>${esc(d.exps.get(prox.experimentoId)?.nome || 'Prática removida')}</b><span class="small muted">${prox.data === hojeISO() ? 'hoje' : `${p.semana}, ${p.dia} ${p.mes}`}${prox.horaInicio ? `, ${esc(prox.horaInicio)}` : ''}</span>` : '<span class="muted">Sem aula marcada</span>'}</span>
        <span class="st ${estado[0]}">${estado[1]}</span>
        ${oc.length ? `<span class="small muted">${oc.length} ${oc.length === 1 ? 'problema registrado' : 'problemas registrados'} este mês</span>` : ''}
      </span>
    </a></li>`;
  }

  /** O que resolver, do mais urgente para o menos. Estoque e pedidos são do laboratório todo; aulas, do professor. */
  function pendencias(meu) {
    const lista = [];
    const aulas = aulasDeTurmasAtivas(d.aulas, d.turmas).filter(meu)
      .map((a) => ({ a, exp: d.exps.get(a.experimentoId), et: etapasDaAula(a, d.exps.get(a.experimentoId), d.porId) }))
      .filter((x) => x.exp && !x.et.concluida);
    const linkDaAula = ({ a }) => { const t = d.turmas.find((x) => aulasDaTurma(x, [a]).length); return t ? `#turma-${esc(t.id)}` : '#aulas'; };
    const quando = (a) => { const p = partesData(a.data); return `${p.semana}, ${fmtData(a.data).slice(0, 5)}`; };

    for (const x of aulas.filter((y) => !y.et.jaAconteceu && y.et.etapas.material === 'falta' && y.a.data <= diasAtrasISO(-14)).slice(0, 2)) {
      lista.push({ nivel: 'alta', texto: `Falta material para <b>${esc(x.exp.nome)}</b> (${quando(x.a)}).`, detalhe: `${x.et.viabilidade.faltando.map((f) => `${f.falta} ${esc(f.nome)}`).join(', ')}.`, link: linkDaAula(x), botao: 'Ver turma' });
    }
    const separar = aulas.filter((x) => !x.et.jaAconteceu && x.a.data <= diasAtrasISO(-2) && x.et.etapas.separacao === 'pendente' && x.et.etapas.material === 'ok');
    if (separar.length) lista.push({ nivel: '', texto: `Separar o material de <b>${separar.length} ${separar.length === 1 ? 'aula' : 'aulas'}</b> até ${quando(separar.at(-1).a)}.`, detalhe: separar.map((x) => esc(x.exp.nome)).join(', '), link: linkDaAula(separar[0]), botao: 'Separar' });
    const semPos = aulas.filter((x) => x.et.etapas.posAula === 'pendente');
    if (semPos.length) lista.push({ nivel: '', texto: `<b>${semPos.length} ${semPos.length === 1 ? 'aula aconteceu' : 'aulas aconteceram'}</b> e ${semPos.length === 1 ? 'falta' : 'faltam'} o pós-aula.`, detalhe: 'O que faltou ou quebrou vira registro no estoque.', link: semPos.length === 1 ? linkDaAula(semPos[0]) : '#aulas', botao: 'Registrar' });
    const pedidos = d.pedidos.filter((p) => p.status === 'pendente' && meu(p));
    if (pedidos.length) lista.push({ nivel: '', texto: `<b>${pedidos.length} ${pedidos.length === 1 ? 'material' : 'materiais'}</b> que o aluno não achou na lista.`, detalhe: pedidos.slice(0, 3).map((p) => esc(p.nome)).join(', '), link: '#inbox', botao: 'Decidir' });
    const comprar = relatorioReposicao(d.itens, d.experimentos, d.movimentos, Date.now(), d.aulas, d.turmas).filter((l) => l.sugestao > 0);
    const urgentes = comprar.filter((l) => l.prioridade === 'alta').length;
    if (comprar.length) lista.push({ nivel: '', texto: `<b>${comprar.length} ${comprar.length === 1 ? 'item' : 'itens'}</b> para repor${urgentes ? `, ${urgentes} com urgência` : ''}.`, detalhe: 'O pedido de compra sai pronto para enviar.', link: '#reposicao', botao: 'Ver reposição' });
    const calib = calibracoesProximas(d.itens);
    if (calib.length) lista.push({ nivel: calib.some((c) => c.vencida) ? 'alta' : '', texto: `<b>${calib.length} ${calib.length === 1 ? 'equipamento' : 'equipamentos'}</b> com calibração vencida ou a vencer em 30 dias.`, detalhe: calib.slice(0, 3).map((c) => `${esc(c.item.nome)} (${fmtData(c.data)})`).join(', '), link: '#itens', botao: 'Ver estoque' });
    const fora = materialEmUso(d.itens, d.movimentos).filter((g) => g.dias >= 3 && meu(g));
    if (fora.length) lista.push({ nivel: '', texto: `<b>${fora.reduce((s, g) => s + g.qtd, 0)} peças</b> fora do armário há 3 dias ou mais.`, detalhe: fora.slice(0, 3).map((g) => `${g.qtd} ${esc(g.nome)} (${esc(g.professor)}, há ${g.dias} dias)`).join('; '), link: '#itens-fora', botao: 'Ver com quem' });
    return lista;
  }

  function telaInventario() {
    main.innerHTML = `
      <div class="cab"><div><h1>Comece pelo inventário</h1>
        <p>A conferência das aulas, a lista de separação e a reposição dependem de saber o que o laboratório tem. As turmas vêm depois.</p></div></div>
      <ol class="passos">
        <li><div><b>Preencha a planilha modelo e importe</b><p>Uma linha por material. Só nome e quantidade são obrigatórios. Uma prévia mostra as linhas com problema antes de gravar.</p></div><a class="btn prim" href="#itens-importar">Importar planilha</a></li>
        <li><div><b>Ou cadastre item a item</b><p>Bom para poucas peças ou para tirar a foto com o material na mão.</p></div><a class="btn" href="#itens-novo">Cadastrar item</a></li>
        <li><div><b>Cadastre os professores</b><p>Os nomes aparecem na lista que o aluno vê ao ler o QR.</p></div><a class="btn" href="#professores">Professores</a></li>
        <li><div><b>Cole as etiquetas QR</b><p>Uma na porta e uma em cada armário.</p></div><a class="btn" href="#qr">Etiquetas</a></li>
      </ol>`;
  }

  /** Um arquivo .json com tudo, menos as fotos (deixariam o arquivo enorme). */
  async function fazerBackup() {
    try {
      const [movimentos, contagens] = await Promise.all([store.listarMovimentos({ desde: '2000-01-01', incluirAnulados: true }), store.listarContagens()]);
      const { itens, experimentos, aulas, professores, turmas, pedidos } = d;
      const backup = { formato: 'labestoque-backup', versao: 2, geradoEm: new Date().toISOString(), itens, experimentos, turmas, aulas, professores, movimentos, contagens, pedidos };
      baixarArquivo(`backup-laboratorio-${hojeISO()}.json`, JSON.stringify(backup, null, 1), 'application/json');
      abrirDialogo({ titulo: 'Backup gerado', corpo: '<p>Guarde o arquivo fora deste aparelho (Drive ou pen drive). As fotos não vão junto.</p>' });
    } catch (e) { toast(`Não deu para gerar o backup: ${e.message}`); }
  }

  await carregar();
  return store.observar(carregar);
}
