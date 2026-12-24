// REPOSIÇÃO: o que comprar, em ordem de prioridade, e por quê. Cruza os roteiros das turmas ativas,
// o saldo do estoque e as faltas e avarias registradas pelo QR (core/stock.js → relatorioReposicao).

import { $, $$, esc, fmtMoeda, thumb, carregarFotosVisiveis, copiarTexto, baixarArquivo, abasRelatorio, ROTULO_PRIORIDADE } from '../ui/dom.js';
import { abrirDialogo, dialogoChegou } from '../ui/dialogos.js';
import { relatorioReposicao, textoPedidoCompra } from '../core/stock.js';
import { paraCSV } from '../core/csv.js';
import { fmtData, hojeISO } from '../core/dates.js';

const GRUPOS = [
  ['alta', 'Compre primeiro', 'Sem isto alguma aula para.'],
  ['media', 'Compre em breve', 'Está acabando.'],
  ['baixa', 'Confira o mínimo', 'Tem o bastante, mas gasta rápido.'],
];

export async function render(main, store) {
  let linhas = [], temTurmas = false;
  let filtroTurma = '';

  async function carregar() {
    const [itens, experimentos, movimentos, aulas, turmas] = await Promise.all([
      store.listarItens(), store.listarExperimentos(), store.listarMovimentos(), store.listarAulas(), store.listarTurmas(),
    ]);
    temTurmas = turmas.length > 0;
    linhas = relatorioReposicao(itens, experimentos, movimentos, Date.now(), aulas, turmas).filter((l) => l.prioridade !== 'ok' || l.sugestao > 0);
    desenhar();
  }
  const visiveis = () => linhas.filter((l) => !filtroTurma || l.turmas.includes(filtroTurma));

  function desenhar() {
    const turmas = [...new Set(linhas.flatMap((l) => l.turmas))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    if (!turmas.includes(filtroTurma)) filtroTurma = '';
    const vis = visiveis();
    const comprar = vis.filter((l) => l.sugestao > 0);
    const semPreco = comprar.filter((l) => !l.custoEstimado).length;
    main.innerHTML = `<div id="rep-raiz">
      <div class="cab"><div><h1>Reposição</h1>
        <p>${comprar.length ? `${comprar.length} ${comprar.length === 1 ? 'item' : 'itens'} para comprar, cerca de ${fmtMoeda(comprar.reduce((s, l) => s + l.custoEstimado, 0))}${semPreco ? ` (${semPreco} sem preço cadastrado)` : ''}.` : 'Nada para comprar agora.'}
        ${temTurmas ? '' : 'Conta todas as práticas, porque ainda não há turmas.'}</p></div>
        ${comprar.length ? '<div class="barra"><button type="button" id="csv">Baixar planilha</button><button type="button" class="prim" id="pedido">Gerar pedido</button></div>' : ''}
      </div>
      ${abasRelatorio('reposicao')}
      ${turmas.length > 1 ? `<div class="filtros"><select id="turma" aria-label="Filtrar por turma"><option value="">Todas as turmas</option>${turmas.map((t) => `<option ${t === filtroTurma ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>` : ''}
      ${GRUPOS.map(([p, titulo, explica]) => {
        // item 'ok' com sugestão não acontece hoje, mas se acontecer aparece em "Revisar", não some
        const ls = vis.filter((l) => l.prioridade === p || (p === 'baixa' && l.prioridade === 'ok'));
        return ls.length ? `<section><div class="sec-cab"><h2>${titulo}</h2><p>${explica}</p></div><ul class="rep-lista">${ls.map(linha).join('')}</ul></section>` : '';
      }).join('') || '<div class="vazio">O estoque cobre todas as práticas e mínimos.</div>'}
    </div>`;
    carregarFotosVisiveis(main, store);
    $('#turma', main)?.addEventListener('change', (e) => { filtroTurma = e.target.value; desenhar(); });
    $('#csv', main)?.addEventListener('click', () => baixarArquivo(`reposicao-${hojeISO()}.csv`, csv()));
    $('#pedido', main)?.addEventListener('click', abrirPedido);
    $('#rep-raiz', main).addEventListener('click', (e) => {
      const id = e.target.closest('[data-chegou]')?.dataset.chegou;
      const l = id && linhas.find((x) => x.item.id === id);
      if (l) dialogoChegou(l.item, l.sugestao, { store, aoSalvar: carregar });
    });
  }

  const linha = (l) => `<li>
    ${thumb(l.item)}
    <div><a href="#itens-item.${esc(l.item.id)}"><b>${esc(l.item.nome)}</b></a>
      <p class="conta">Tem <b>${l.tem}</b>${l.fora ? ` (${l.fora} fora do armário)` : ''}, precisa de <b>${l.alvo}</b>${l.custoEstimado ? `, custa ${fmtMoeda(l.custoEstimado)}` : l.sugestao ? ', sem preço' : ''}</p>
      ${l.motivos.length > 1 ? `<details class="por-que"><summary>Por quê?</summary><ul class="motivos">${l.motivos.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></details>` : `<p class="motivos">${esc(l.motivos[0] || '')}</p>`}</div>
    ${l.sugestao ? `<div class="comprar-lado"><div class="comprar"><span>Comprar</span> <b>${l.sugestao}</b></div><button type="button" data-chegou="${esc(l.item.id)}" aria-label="Chegou: ${esc(l.item.nome)}">Chegou</button></div>` : ''}
  </li>`;

  const csv = () => paraCSV(visiveis(), [
    { titulo: 'Prioridade', valor: (l) => ROTULO_PRIORIDADE[l.prioridade] },
    { titulo: 'Item', valor: (l) => l.item.nome },
    { titulo: 'Especificação', valor: (l) => l.item.especificacoes },
    { titulo: 'Turmas', valor: (l) => l.turmas.join(' | ') },
    { titulo: 'Estoque', valor: (l) => l.item.qtd },
    { titulo: 'Fora do armário', valor: (l) => l.fora },
    { titulo: 'Mínimo', valor: (l) => l.item.minimo },
    { titulo: 'Demanda das práticas', valor: (l) => l.demandaExp },
    { titulo: 'Faltas em 30 dias', valor: (l) => l.faltas30 },
    { titulo: 'Avarias em 90 dias', valor: (l) => l.avarias90 },
    { titulo: 'Comprar', valor: (l) => l.sugestao },
    { titulo: 'Custo estimado', valor: (l) => l.custoEstimado.toFixed(2).replace('.', ',') },
    { titulo: 'Motivos', valor: (l) => l.motivos.join(' | ') },
  ]);

  function abrirPedido() {
    const texto = textoPedidoCompra(visiveis(), { data: fmtData(hojeISO()), fmtMoeda });
    const { dlg } = abrirDialogo({
      titulo: 'Pedido de compra',
      corpo: `<p class="muted small">Texto pronto para colar no e-mail ou ofício.</p><pre class="pedido">${esc(texto)}</pre>`,
      pe: '<button type="button" data-baixar>Baixar .txt</button><button type="button" class="prim" data-copiar>Copiar texto</button>',
    });
    $$('[data-copiar]', dlg).forEach((b) => { b.onclick = () => copiarTexto(texto, 'Pedido copiado.'); });
    $$('[data-baixar]', dlg).forEach((b) => { b.onclick = () => baixarArquivo(`pedido-compra-${hojeISO()}.txt`, texto, 'text/plain;charset=utf-8'); });
  }

  await carregar();
  return store.observar(carregar);
}
