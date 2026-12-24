// Cadastro de materiais: lista com busca + editor em diálogo (foto, compra, histórico, mínimo sugerido).

import { $, menuMais, esc, fmtMoeda, toast, thumb, carregarFotosVisiveis, confirmar, escala, baixarArquivo } from '../ui/dom.js';
import { estatisticasItem, demandaPorItem, sugerirMinimo, TIPOS, validarMovimento, calibracoesProximas, itensDaPlanilha, materialEmUso, comOQueVolta } from '../core/stock.js';
import { procurar } from '../core/busca.js';
import { roteirosEmUso } from '../core/turmas.js';
import { lerCSV, paraCSV } from '../core/csv.js';
import { comprimirImagem } from '../core/image.js';
import { fmtData, hojeISO } from '../core/dates.js';

export async function render(main, store, param) {
  let itens = [], movimentos = [], emUso = []; // emUso = roteiros das turmas ativas
  let filtro = { q: '', cat: '', ver: param === 'fora' ? 'fora' : 'todos' }; // ver: todos | acabando | fora (do armário)
  const editavel = store.podeEditar();

  async function carregar() {
    let experimentos, aulas, turmas;
    [itens, movimentos, experimentos, aulas, turmas] = await Promise.all([store.listarItens(), store.listarMovimentos(), store.listarExperimentos(), store.listarAulas(), store.listarTurmas()]);
    emUso = roteirosEmUso(turmas, experimentos, aulas);
    itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    desenhar();
  }

  const CHAVE_VISAO = 'labestoque:visao-itens';
  let visao = (() => { try { return localStorage.getItem(CHAVE_VISAO) || 'lista'; } catch { return 'lista'; } })();

  function desenhar() {
    const cats = [...new Set(itens.map((i) => i.categoria).filter(Boolean))].sort();
    const demanda = demandaPorItem(emUso);
    const total = new Map(comOQueVolta(itens, movimentos).map((i) => [i.id, i])); // emprestado que volta não é "acabando"
    const nivel = (i) => { const { qtd } = total.get(i.id); return qtd === 0 ? 'alta' : qtd < (i.minimo || 0) ? 'media' : ''; };
    const baixo = (i) => nivel(i) !== '';
    const fora = materialEmUso(itens, movimentos);
    const nFora = fora.reduce((s, g) => s + g.qtd, 0);
    const vis = procurar(itens.filter((i) => (!filtro.cat || i.categoria === filtro.cat) && (filtro.ver !== 'acabando' || baixo(i))), filtro.q, (i) => [i.nome, i.categoria, i.local, i.especificacoes, i.patrimonio]);
    const foraVis = procurar(fora, filtro.q, (g) => [g.nome, g.professor]);
    const calib = new Map(calibracoesProximas(itens).map((c) => [c.item.id, c]));
    const status = (i) => ({ alta: '<span class="tag alta">Acabou</span>', media: '<span class="tag media">Acabando</span>', '': '' })[nivel(i)]
      + (calib.has(i.id) ? (calib.get(i.id).vencida ? ' <span class="tag alta">Calibração vencida</span>' : ' <span class="tag media">Calibrar logo</span>') : '');
    const esc_ = (i) => escala(total.get(i.id).qtd, { minimo: i.minimo || 0, demanda: demanda.get(i.id)?.qtd || 0 });

    main.innerHTML = `<div id="itens-raiz">
      <div class="cab">
        <h1>Estoque</h1>
        <div class="barra">${editavel ? '<button class="prim" type="button" id="novo">Novo item</button>' : ''}
          ${menuMais([editavel ? '<button type="button" id="importar">Importar planilha</button>' : '', editavel ? '<a href="#contagem">Fazer contagem</a>' : '', '<a href="#qr">Etiquetas QR</a>',
            `<button type="button" data-visao="${visao === 'lista' ? 'grade' : 'lista'}">Ver em ${visao === 'lista' ? 'fotos' : 'lista'}</button>`])}</div>
      </div>
      <div class="alternar" role="group" aria-label="O que mostrar">${[['todos', 'Tudo'], ['acabando', `Acabando ${itens.filter(baixo).length}`], ['fora', `Fora do armário ${nFora}`]].map(([v, t]) => `<button type="button" data-ver="${v}" aria-pressed="${filtro.ver === v}">${t}</button>`).join('')}</div>
      <div class="filtros">
        <input type="search" id="q" placeholder="Buscar material" value="${esc(filtro.q)}" aria-label="Buscar material">
        <select id="cat" aria-label="Categoria" ${filtro.ver === 'fora' ? 'hidden' : ''}><option value="">Todas as categorias</option>${cats.map((c) => `<option ${c === filtro.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      </div>
      ${filtro.ver === 'fora' ? listaFora(foraVis) : !vis.length ? `<div class="vazio">${filtro.q || filtro.cat ? 'Nenhum material com essa busca.' : filtro.ver === 'acabando' ? 'Nada acabando. O estoque está em dia.' : 'O estoque está vazio. Toque em “Novo item” ou importe uma planilha pelo menu ⋮.'}</div>` : visao === 'grade'
        ? `<div class="grade">${vis.map((i) => `
          <button type="button" class="cartao" data-abrir="${esc(i.id)}">
            ${thumb(i)}
            <div><b>${esc(i.nome)}</b><small>${esc(i.local || i.categoria || '')}, ${i.qtd} ${esc(i.unidade || '')}</small></div>
            ${esc_(i)}
          </button>`).join('')}</div>`
        : `<ul class="itens-lista">${vis.map((i) => `
          <li class="item-simples" data-abrir="${esc(i.id)}">
            ${thumb(i)}
            <div><button type="button" class="nome">${esc(i.nome)}</button> ${status(i)}<div class="sub">${esc(i.local || i.categoria || '')}${demanda.has(i.id) ? `, em ${demanda.get(i.id).experimentos.length} ${demanda.get(i.id).experimentos.length === 1 ? 'prática' : 'práticas'}` : ''}${total.get(i.id).fora ? `, ${total.get(i.id).fora} fora` : ''}</div></div>
            <div class="q ${nivel(i)}">${i.qtd}<small>${esc(i.unidade || 'un')}</small></div>
          </li>`).join('')}</ul>`}
    </div>`;

    main.querySelectorAll('[data-ver]').forEach((b) => { b.onclick = () => { filtro.ver = b.dataset.ver; desenhar(); $(`[data-ver=${filtro.ver}]`, main).focus(); }; });
    main.querySelectorAll('[data-voltou]').forEach((b) => { b.onclick = () => voltou(foraVis[b.dataset.voltou], b); });
    const qEl = $('#q', main);
    qEl.addEventListener('input', () => { filtro.q = qEl.value; const pos = qEl.selectionStart; desenhar(); const n = $('#q', main); n.focus(); n.setSelectionRange(pos, pos); });
    $('#cat', main).onchange = (e) => { filtro.cat = e.target.value; desenhar(); };
    $('#novo', main)?.addEventListener('click', () => abrirEditor(null));
    $('#importar', main)?.addEventListener('click', importarPlanilha);
    $('#itens-raiz', main).addEventListener('click', (e) => {
      const v = e.target.closest('[data-visao]')?.dataset.visao;
      if (v) { visao = v; try { localStorage.setItem(CHAVE_VISAO, v); } catch { /* ok */ } desenhar(); return; }
      const id = e.target.closest('[data-abrir]')?.dataset.abrir;
      if (id) abrirEditor(itens.find((i) => i.id === id));
    });
    carregarFotosVisiveis(main, store);
  }

  /** Material retirado e ainda não devolvido, com quem está. */
  const listaFora = (grupos) => (grupos.length ? `<ul class="itens-lista">${grupos.map((g, i) => `<li class="item-simples fora-linha">
      ${thumb(itens.find((x) => x.id === g.itemId))}
      <div><b>${g.qtd} × ${esc(g.nome)}</b><div class="sub">${esc(g.professor)}, ${g.dias === 0 ? 'desde hoje' : g.dias === 1 ? 'há 1 dia' : `há ${g.dias} dias`}</div></div>
      ${editavel ? `<button type="button" data-voltou="${i}" aria-label="Voltou: ${esc(g.nome)}">Voltou</button>` : ''}</li>`).join('')}</ul>`
    : '<div class="vazio">Tudo no armário. Aqui aparece o que foi retirado e ainda não voltou, com o nome do professor.</div>');

  async function voltou(g, botao) {
    if (!(await confirmar(`${g.qtd} × ${g.nome} voltou para o armário?`, { ok: 'Sim, voltou' }))) return;
    botao.disabled = true;
    const professorId = movimentos.find((m) => m.professor === g.professor && m.professorId)?.professorId;
    try {
      await store.registrarMovimento({ itemId: g.itemId, tipo: 'devolucao', qtd: g.qtd, professor: g.professor, ...(professorId ? { professorId } : {}), data: hojeISO(), obs: 'Devolução confirmada pelo professor', temFoto: false });
      toast('Voltou para o estoque.'); carregar();
    } catch (e) { botao.disabled = false; toast(e.message); }
  }

  /** Importar itens de uma planilha: .xlsx do Excel direto, ou .csv. */
  function importarPlanilha() {
    let previa = { itens: [], erros: [] };
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `
      <div class="dlg-cab"><h2>Importar planilha</h2><button type="button" class="link" data-fechar>Fechar</button></div>
      <div class="dlg-corpo">
        <p>Use o <b>modelo</b>: ele já tem as colunas certas e uma linha de exemplo para apagar. Só Nome e Quantidade são obrigatórios. Abre no Excel e no Google Planilhas.</p>
        <p><button type="button" id="modelo">Baixar o modelo</button></p>
        <p class="small muted">Fotos não vão pela planilha: depois de importar, abra o item e toque em Adicionar foto.</p>
        <span class="btn prim arquivo">Escolher planilha (.xlsx ou .csv)<input type="file" id="arq-csv" accept=".xlsx,.xls,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></span>
        <details><summary>Ou colar as linhas</summary>
          <label>Copie as linhas no Excel (com o cabeçalho) e cole aqui<textarea id="txt-csv" rows="6"></textarea></label>
        </details>
        <div id="prev-csv"></div>
      </div>
      <div class="dlg-pe"><button type="button" class="prim" id="ok-csv" disabled>Importar</button></div>`;
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.querySelector('[data-fechar]').onclick = () => dlg.close();
    dlg.querySelector('#modelo').onclick = baixarModelo;
    const mostrar = (linhas) => {
      previa = itensDaPlanilha(linhas, itens);
      dlg.querySelector('#prev-csv').innerHTML = `
        <p><b>${previa.itens.length}</b> ${previa.itens.length === 1 ? 'item pronto' : 'itens prontos'} para importar.</p>
        ${previa.erros.length ? `<div class="erros">${previa.erros.length} ${previa.erros.length === 1 ? 'linha com problema (fica de fora)' : 'linhas com problema (ficam de fora)'}:<br>${previa.erros.slice(0, 12).map(esc).join('<br>')}${previa.erros.length > 12 ? '<br>…' : ''}</div>` : ''}`;
      const b = dlg.querySelector('#ok-csv');
      b.disabled = !previa.itens.length;
      b.textContent = previa.itens.length ? `Importar ${previa.itens.length}` : 'Importar';
    };
    dlg.querySelector('#txt-csv').addEventListener('input', (e) => mostrar(lerCSV(e.target.value)));
    dlg.querySelector('#arq-csv').addEventListener('change', async (e) => {
      const arq = e.target.files?.[0];
      if (!arq) return;
      try {
        mostrar(/\.xlsx?$/i.test(arq.name) ? await linhasDoExcel(arq) : lerCSV(await textoDoArquivo(arq)));
      } catch (err) {
        dlg.querySelector('#prev-csv').innerHTML = `<div class="erros">Não consegui ler esse arquivo: ${esc(err.message)}</div>`;
      }
    });
    dlg.querySelector('#ok-csv').onclick = async (ev) => {
      ev.target.disabled = true; ev.target.textContent = 'Importando…';
      let n = 0;
      for (const item of previa.itens) { await store.salvarItem(item); n += 1; ev.target.textContent = `Importando… ${n}/${previa.itens.length}`; }
      dlg.close(); toast(`${n} itens importados.`); carregar();
    };
    dlg.showModal();
  }

  async function abrirEditor(item) {
    const novo = !item;
    const it = item || { nome: '', categoria: '', local: '', qtd: 0, minimo: 0, unidade: 'un', precoUnit: null, especificacoes: '', consumivel: false, temFoto: false };
    const st = novo ? null : estatisticasItem(it.id, movimentos);
    const dem = novo ? null : demandaPorItem(emUso).get(it.id);
    const minSug = novo ? 0 : sugerirMinimo({ demandaExp: dem?.qtd || 0, consumoMensal: st.consumoMensal });
    const hist = novo ? [] : movimentos.filter((m) => m.itemId === it.id).slice(0, 8);
    let fotoNova = null, removerFoto = false;
    const fotoAtual = it.temFoto ? await store.obterFoto(it.id).catch(() => null) : null;
    const dis = editavel ? '' : 'disabled';
    const cats = [...new Set(itens.map((i) => i.categoria).filter(Boolean))];

    const dlg = document.createElement('dialog');
    dlg.innerHTML = `
      <form method="dialog" id="fi" novalidate>
        <div class="dlg-cab"><h2>${novo ? 'Novo item' : esc(it.nome)}</h2><button type="button" class="link" data-fechar>Fechar</button></div>
        <div class="dlg-corpo">
          <div class="foto-campo">
            ${fotoAtual ? `<img class="foto-prev" id="fprev" src="${fotoAtual}" alt="">` : '<span class="foto-prev" id="fprev">Sem foto</span>'}
            ${editavel ? `<div class="barra">
              <span class="btn arquivo">${fotoAtual ? 'Trocar foto' : 'Adicionar foto'}<input type="file" id="ffoto" accept="image/*" capture="environment"></span>
              ${fotoAtual ? '<button type="button" class="link perigo" id="frem">Remover</button>' : ''}
            </div>` : ''}
          </div>
          <div class="campos">
            <label class="largo"><span class="req">Nome</span><input name="nome" required value="${esc(it.nome)}" ${dis}></label>
            <label><span class="req">${novo ? 'Quantos tem' : 'Quantos tem agora'}</span><input name="qtd" type="number" min="0" step="1" value="${it.qtd}" ${dis}></label>
            <label><span class="req">Avisar quando tiver menos de</span><input name="minimo" type="number" min="0" step="1" value="${it.minimo || 0}" ${dis}></label>
            <label>Onde fica<input name="local" value="${esc(it.local)}" placeholder="Ex.: Armário B" ${dis}></label>
            <label><span class="req">Tipo</span><input name="categoria" list="cats" value="${esc(it.categoria)}" placeholder="Ex.: Cabos" ${dis}><datalist id="cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
          </div>
          <details><summary>Mais detalhes</summary>
            <div class="campos">
              <label class="largo">Como reconhecer<textarea name="especificacoes" placeholder="Modelo, faixa, potência, cor, marcações…" ${dis}>${esc(it.especificacoes)}</textarea></label>
              <label>Unidade<input name="unidade" value="${esc(it.unidade || 'un')}" ${dis}></label>
              <label>Preço de cada (R$)<input name="precoUnit" type="number" min="0" step="0.01" value="${it.precoUnit ?? ''}" ${dis}></label>
              <label>Patrimônio<input name="patrimonio" value="${esc(it.patrimonio || '')}" placeholder="Nº da etiqueta, se tiver" ${dis}></label>
              <label>Próxima calibração<input name="proximaCalibracao" type="date" value="${esc(it.proximaCalibracao || '')}" ${dis}></label>
              <label class="check largo"><input type="checkbox" name="consumivel" ${it.consumivel ? 'checked' : ''} ${dis}> Gasta com o uso (resistor, fusível…)</label>
            </div>
          </details>
          ${novo ? '' : `
          ${editavel ? `<details><summary>Chegou compra nova</summary>
            <div class="campos">
              <label>Quantos chegaram<input id="eqtd" type="number" min="1" step="1" placeholder="0"></label>
              <label>Preço de cada (R$)<input id="epreco" type="number" min="0" step="0.01" value="${it.precoUnit ?? ''}"></label>
              <label>Dia<input id="edata" type="date" value="${hojeISO()}"></label>
            </div>
            <div class="barra" style="margin-top:12px"><button type="button" id="eok">Somar ao estoque</button></div>
          </details>` : ''}
          <details><summary>Quanto devo ter?</summary>
            <p>Mínimo sugerido: <b class="num">${minSug}</b>
              ${editavel && minSug !== (it.minimo || 0) ? '<button type="button" class="link" id="usar-min">Usar esse valor</button>' : ''}</p>
            <p class="muted small">Maior prática usa ${dem?.qtd || 0}. Consumo em 90 dias: ${st.consumo90}. Faltas em 30 dias: ${st.faltas30}. A conta é a maior prática mais 1 mês de consumo, com 20 % de folga. Gasto em 12 meses: ${fmtMoeda(st.gasto365)}.</p>
          </details>
          ${dem ? `<div>
            <h3 style="margin-bottom:8px">Usado nas práticas</h3>
            <ul class="lista">${dem.experimentos.map((e) => `<li><div class="linha"><b>${esc(e.nome)}</b><span class="small ${it.qtd < e.qtd ? 'texto-alerta' : 'muted'}">precisa de ${e.qtd}</span></div>${e.turmas.length ? `<p class="muted small">${e.turmas.map(esc).join(', ')}</p>` : ''}</li>`).join('')}</ul>
          </div>` : ''}
          <div>
            <h3 style="margin-bottom:8px">Histórico recente</h3>
            ${hist.length ? `<ul class="lista">${hist.map((m) => `<li><div class="linha"><span>${esc(TIPOS[m.tipo]?.label || m.tipo)}, <span class="num">${m.qtd}</span>${m.precoUnit != null && m.tipo === 'entrada' ? `, ${fmtMoeda(m.precoUnit)}/un` : ''}</span><span class="muted small">${fmtData(m.data)}</span></div><p class="muted small">${esc(m.professor)}${m.obs ? ', ' + esc(m.obs) : ''}</p></li>`).join('')}</ul>` : '<p class="muted small">Sem movimentações.</p>'}
          </div>`}
          </div>
        <div class="dlg-pe">
          <div class="erros" id="ierros" role="alert" style="flex:1 0 100%"></div>
          ${!novo && editavel ? `<button type="button" class="perigo esq" id="excluir">Excluir</button><a class="btn" href="#registrar-${esc(it.id)}">Registrar uso</a>` : ''}
          ${editavel ? `<button type="submit" class="prim">${novo ? 'Cadastrar' : 'Salvar'}</button>` : ''}
        </div>
      </form>`;
    document.body.append(dlg);
    const fechar = () => { dlg.close(); dlg.remove(); };
    dlg.addEventListener('close', () => dlg.remove());
    dlg.querySelector('[data-fechar]').onclick = fechar;
    dlg.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', fechar));
    const fi = dlg.querySelector('#fi');

    dlg.querySelector('#ffoto')?.addEventListener('change', async (e) => {
      const arq = e.target.files?.[0];
      if (!arq) return;
      try {
        fotoNova = await comprimirImagem(arq);
        removerFoto = false;
        dlg.querySelector('#fprev').outerHTML = `<img class="foto-prev" id="fprev" src="${fotoNova}" alt="">`;
      } catch { toast('Não consegui ler essa imagem.'); }
    });
    dlg.querySelector('#frem')?.addEventListener('click', () => {
      removerFoto = true; fotoNova = null;
      dlg.querySelector('#fprev').outerHTML = '<span class="foto-prev" id="fprev">Sem foto</span>';
    });
    dlg.querySelector('#usar-min')?.addEventListener('click', () => { fi.minimo.value = minSug; });

    dlg.querySelector('#eok')?.addEventListener('click', async () => {
      const mov = {
        itemId: it.id, tipo: 'entrada', qtd: parseInt(dlg.querySelector('#eqtd').value, 10),
        precoUnit: dlg.querySelector('#epreco').value === '' ? null : Number(dlg.querySelector('#epreco').value),
        professor: 'Compra', data: dlg.querySelector('#edata').value, obs: '',
      };
      const erros = validarMovimento(mov, it);
      if (erros.length) { dlg.querySelector('#ierros').textContent = erros.join(' '); return; }
      try { await store.registrarMovimento(mov); toast('Entrada lançada.'); fechar(); carregar(); }
      catch (err) { dlg.querySelector('#ierros').textContent = err.message; }
    });

    dlg.querySelector('#excluir')?.addEventListener('click', async () => {
      if (!(await confirmar(`Excluir "${it.nome}"? O histórico de movimentos continua guardado.`, { ok: 'Excluir', perigo: true }))) return;
      await store.excluirItem(it.id); toast('Item excluído.'); fechar(); carregar();
    });

    fi.addEventListener('submit', async (e) => {
      e.preventDefault();
      const dados = {
        nome: fi.nome.value.trim(), categoria: fi.categoria.value.trim(), local: fi.local.value.trim(),
        qtd: parseInt(fi.qtd.value, 10), minimo: parseInt(fi.minimo.value, 10), unidade: fi.unidade.value.trim() || 'un',
        precoUnit: fi.precoUnit.value === '' ? null : Number(fi.precoUnit.value),
        especificacoes: fi.especificacoes.value.trim(), consumivel: fi.consumivel.checked,
        patrimonio: fi.patrimonio.value.trim(), proximaCalibracao: fi.proximaCalibracao.value || '',
      };
      const erros = [];
      if (!dados.nome) erros.push('Informe o nome.');
      if (!dados.categoria) erros.push('Informe o tipo.');
      if (!Number.isInteger(dados.qtd) || dados.qtd < 0) erros.push('Quantidade inválida.');
      if (!Number.isInteger(dados.minimo) || dados.minimo < 0) erros.push('Mínimo inválido.');
      if (erros.length) { dlg.querySelector('#ierros').textContent = erros.join(' '); return; }

      try {
        const qtdNova = dados.qtd;
        const mudouQtd = !novo && qtdNova !== it.qtd;
        if (!novo) delete dados.qtd; // qtd de item existente só muda via movimento (fica no histórico)
        dados.temFoto = removerFoto ? false : (fotoNova ? true : !!it.temFoto);
        const id = await store.salvarItem(novo ? dados : { ...dados, id: it.id });
        if (fotoNova) await store.salvarFoto(id, fotoNova);
        if (removerFoto) await store.removerFoto(id).catch(() => {});
        if (mudouQtd) {
          await store.registrarMovimento({ itemId: id, tipo: 'ajuste', qtd: qtdNova, professor: 'Inventário', data: hojeISO(), obs: `Ajuste manual: ${it.qtd} → ${qtdNova}` });
        }
        toast(novo ? 'Item cadastrado.' : 'Alterações salvas.');
        fechar(); carregar();
      } catch (err) { dlg.querySelector('#ierros').textContent = err.message; }
    });

    dlg.showModal();
  }

  await carregar();
  // atalhos vindos do Início: #itens-importar e #itens-novo
  if (param === 'importar' && store.podeEditar()) importarPlanilha();
  if (param === 'novo' && store.podeEditar()) $('#novo', main)?.click();
  // link vindo de uma turma ou da reposição: #itens-item.<id>
  const aberto = param?.startsWith('item.') && itens.find((i) => i.id === param.slice(5));
  if (aberto) abrirEditor(aberto);
}

/** Planilha modelo (.csv): as mesmas colunas que itensDaPlanilha() entende. */
function baixarModelo() {
  const exemplo = { Nome: 'EXEMPLO (apague esta linha): Multímetro digital', Quantidade: 8, Categoria: 'Instrumentos', Local: 'Armário A', 'Mínimo': 6, Unidade: 'un', 'Preço unitário': '120,00', 'Especificações': 'True RMS, 600 V', 'Consumível': 'não', 'Patrimônio': '', 'Próxima calibração': '' };
  baixarArquivo('modelo-inventario.csv', paraCSV([exemplo], Object.keys(exemplo).map((titulo) => ({ titulo, valor: (l) => l[titulo] }))));
}

/**
 * Lê .xlsx/.xls com a biblioteca SheetJS (carregada do cdnjs só quando precisa).
 * Usa a aba "Itens" do modelo; se não existir, a primeira aba. Datas viram Date, números viram número.
 */
async function linhasDoExcel(arquivo) {
  if (!window.XLSX) {
    await new Promise((ok, falha) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      sc.onload = ok; sc.onerror = () => falha(new Error('sem internet para abrir .xlsx; tente de novo ou use .csv'));
      document.head.append(sc);
    });
  }
  const wb = window.XLSX.read(await arquivo.arrayBuffer(), { type: 'array', cellDates: true });
  const nome = wb.SheetNames.find((n) => n.trim().toLowerCase() === 'itens') || wb.SheetNames[0];
  return window.XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: '', blankrows: false });
}

/**
 * Texto de um .csv. O Excel em português às vezes salva no formato antigo (Windows-1252):
 * lido como UTF-8, "Bússola" vira "B�ssola". Se aparecer esse símbolo, relê no formato antigo.
 */
async function textoDoArquivo(arquivo) {
  const bytes = await arquivo.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  return utf8.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(bytes) : utf8;
}
