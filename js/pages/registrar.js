// REGISTRO RÁPIDO (alvo do QR Code): uma pergunta por tela, com figuras.
//   1. O que aconteceu?   2. Com qual material?   3. Quantos e com qual professor?
// Tocar na resposta já avança. Com a etiqueta do item (QR), a pergunta 2 é pulada.
// Dois atalhos na primeira tela: pegar o kit inteiro da bancada e devolver o que está com a pessoa.
// Endereços: #registrar (porta), #registrar-<itemId> (etiqueta do item), #registrar-aula.<aulaId> (roteiro),
//            #registrar-kit.<aulaId> (kit da bancada daquela aula).

import { $, $$, esc, toast, thumb, carregarFotosVisiveis } from '../ui/dom.js';
import { icone } from '../ui/icones.js';
import { cena, desenhoDe, lampadaAcesa } from '../ui/figuras.js';
import { abrirLeitor } from '../ui/leitor-qr.js';
import { validarMovimento } from '../core/stock.js';
import { hojeISO, diasAtrasISO, fmtData } from '../core/dates.js';
import { comprimirImagem } from '../core/image.js';
import { validarPedido } from '../core/pedidos.js';
import { contextoDaAula } from '../core/aulas.js';
import { procurar } from '../core/busca.js';
import { devolucaoDe, kitDaBancada, quantosComigo, registrosDeAvaria } from '../core/comigo.js';
import { aulaAgora, contextosParaRegistro, ehDoProfessor } from '../core/turmas.js';
import { guardarNaFila, ehErroDeRede, filaPendente, filaComErro, enviarFila, limparErrosFila } from '../data/fila.js';
import { anotarComigo, lerComigo } from '../data/comigo.js';

const CHAVE_PROF = 'labestoque:professor';
const lerProf = () => { try { return localStorage.getItem(CHAVE_PROF) || ''; } catch { return ''; } };
const gravarProf = (v) => { try { localStorage.setItem(CHAVE_PROF, v); } catch { /* ok */ } };

const ACOES = [
  { tipo: 'retirada', nome: 'Peguei', ajuda: 'Tirei do armário', quantos: 'Quantos você pegou?' },
  { tipo: 'devolucao', nome: 'Devolvi', ajuda: 'Guardei de volta', quantos: 'Quantos você devolveu?' },
  { tipo: 'falta', nome: 'Faltou', ajuda: 'Não tinha o bastante', quantos: 'Quantos faltaram?' },
  { tipo: 'avaria', nome: 'Quebrou', ajuda: 'Estragou ou queimou', quantos: 'Quantos quebraram?' },
];
const NOME_ACAO = Object.fromEntries(ACOES.map((a) => [a.tipo, a.nome]));
const MAX_BOTOES_PROF = 6; // acima disso vira uma lista suspensa
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export async function render(main, store, param) {
  // Turmas, aulas e roteiros só ajudam a organizar: se algum falhar, o registro continua funcionando.
  const opcional = (fn) => Promise.resolve().then(fn).then((l) => l || []).catch(() => []);
  const [itens, cadastrados, turmas, aulas, experimentos] = await Promise.all([
    store.listarItens(), store.listarProfessores(),
    opcional(() => store.listarTurmas()), opcional(() => store.listarAulas({ desde: diasAtrasISO(30) })), opcional(() => store.listarExperimentos()),
  ]);
  itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const porId = new Map(itens.map((i) => [i.id, i]));
  const ativos = cadastrados.filter((p) => p.ativo !== false);

  const [, tipoLink, aulaLink] = /^(aula|kit)\.(.+)$/.exec(param || '') || [];
  const aulaDoLink = aulaLink ? aulas.find((a) => a.id === aulaLink) : null;
  const itemDoLink = param && !aulaLink ? porId.get(param) : null;
  // quem já vem marcado: o professor da aula do link, o da aula acontecendo agora ou o último usado neste celular
  const aulaInicial = aulaDoLink || aulaAgora(aulas);
  const roteiroInicial = aulaInicial && experimentos.find((e) => e.id === aulaInicial.experimentoId);
  const profDaAula = aulaInicial && ativos.find((p) => ehDoProfessor(aulaInicial, p))?.nome;
  const profLembrado = lerProf();
  // material que está com a pessoa; o que foi apagado do estoque deixa de aparecer
  const comigo = () => lerComigo().filter((x) => porId.has(x.itemId));

  /** Tudo o que a pessoa já respondeu. As telas só leem e escrevem aqui. */
  const r = {
    tipo: null, item: itemDoLink, nomeLivre: null, // nomeLivre = material que não está na lista (vira pedido)
    qtd: 1, professor: profDaAula || (!ativos.length || ativos.some((p) => p.nome === profLembrado) ? profLembrado : ''),
    data: aulaDoLink && aulaDoLink.data < hojeISO() ? aulaDoLink.data : hojeISO(),
    contexto: null, obs: '', foto: null, // contexto null = usar a sugestão
    acabou: false, // quis pegar e não tinha: virou aviso de falta
  };
  const acao = () => ACOES.find((a) => a.tipo === r.tipo);
  const passos = itemDoLink ? ['tipo', 'detalhes'] : ['tipo', 'item', 'detalhes'];

  // ---------- moldura das perguntas ----------

  /** O progresso é um fio que vai até a lâmpada; ela acende quando o registro termina. */
  const fio = (n, total) => `<div class="fio" role="img" aria-label="Passo ${n} de ${total}">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'feito' : ''}"></i>`).join('')}${desenhoDe('lâmpada')}</div>`;

  function pintar({ titulo, corpo, aoVoltar = null, progresso = '' }) {
    main.innerHTML = `<div class="rapido">
      <div id="aviso-fila"></div>
      <div class="progresso">
        ${aoVoltar ? `<button type="button" class="redondo" id="voltar" aria-label="Voltar">${icone('voltar')}</button>` : ''}${progresso}
      </div>
      <h1 tabindex="-1">${titulo}</h1>
      ${corpo}
    </div>`;
    if (aoVoltar) $('#voltar', main).onclick = () => ir(aoVoltar);
    avisoFila();
    window.scrollTo(0, 0);
  }
  function moldura(passo, titulo, corpo) {
    const n = passos.indexOf(passo);
    pintar({ titulo, corpo, progresso: fio(n + 1, passos.length), aoVoltar: n ? TELAS[passos[n - 1]] : null });
  }
  const TELAS = { tipo: telaTipo, item: telaItem, detalhes: telaDetalhes };
  function ir(tela) { tela(); $('h1', main)?.focus({ preventScroll: true }); }
  const avancar = (passo) => ir(TELAS[passos[passos.indexOf(passo) + 1]]);

  /** Registros guardados no celular (sem internet) esperando envio. */
  function avisoFila() {
    const el = $('#aviso-fila', main);
    if (!el) return;
    const n = filaPendente().length, comErro = filaComErro();
    el.innerHTML = (n ? `<div class="faixa-acao"><p>${plural(n, 'registro guardado', 'registros guardados')} neste celular, esperando internet.</p><button type="button" id="enviar-fila">Enviar agora</button></div>` : '')
      + (comErro.length ? `<div class="erros">Não deu para enviar ${comErro.length === 1 ? 'um registro guardado' : `${comErro.length} registros guardados`}: ${comErro.map((x) => esc(x.erro)).join('; ')}. Avise o professor. <button type="button" class="link" id="ok-erros">Entendi</button></div>` : '');
    $('#enviar-fila', el)?.addEventListener('click', async () => { const x = await enviarFila(store); toast(x.enviados ? plural(x.enviados, 'enviado.', 'enviados.') : 'Ainda sem internet.'); avisoFila(); });
    $('#ok-erros', el)?.addEventListener('click', () => { limparErrosFila(); avisoFila(); });
  }

  // ---------- 1. o que aconteceu ----------

  function telaTipo() {
    const meus = itemDoLink ? [] : comigo();
    const pecas = meus.reduce((s, x) => s + x.qtd, 0);
    const temKit = !itemDoLink && roteiroInicial && !meus.some((x) => x.aulaId === aulaInicial.id) && kitDaBancada(roteiroInicial, porId).length > 0;
    moldura('tipo', 'O que aconteceu?', `
      ${itemDoLink ? `<div class="escolhido">${thumb(itemDoLink)}<div><b>${esc(itemDoLink.nome)}</b><span>${esc(itemDoLink.local || '')}</span></div></div>` : ''}
      ${temKit ? `<div class="atalho"><p><b>${esc(roteiroInicial.nome)}</b><span>Pegue de uma vez o material da sua bancada.</span></p><button type="button" id="kit">Pegar o kit</button></div>` : ''}
      ${meus.length ? `<div class="atalho"><p><b>${plural(pecas, 'peça está', 'peças estão')} com você</b><span>${meus.slice(0, 2).map((x) => esc(porId.get(x.itemId).nome)).join(', ')}${meus.length > 2 ? ` e mais ${meus.length - 2}` : ''}</span></p><button type="button" id="devolver">Devolver</button></div>` : ''}
      <div class="acoes-grandes">${ACOES.map((a) => `
        <button type="button" class="acao-grande ${a.tipo}" data-tipo="${a.tipo}">${cena(a.tipo)}<b>${a.nome}</b><span>${a.ajuda}</span></button>`).join('')}</div>`);
    $$('[data-tipo]', main).forEach((b) => {
      b.onclick = () => { r.tipo = b.dataset.tipo; r.acabou = false; if (itemDoLink) escolher(itemDoLink); avancar('tipo'); };
    });
    $('#kit', main)?.addEventListener('click', () => ir(telaKit));
    $('#devolver', main)?.addEventListener('click', () => ir(telaDevolver));
    carregarFotosVisiveis(main, store);
  }

  /** Guarda o material escolhido e já adianta o que dá para saber dele. */
  function escolher(item) {
    r.item = item; r.nomeLivre = null; r.qtd = 1; r.acabou = false;
    if (r.tipo === 'retirada' && item.qtd <= 0) { r.tipo = 'falta'; r.acabou = true; }
    const meu = comigo().filter((x) => x.itemId === item.id);
    if (r.tipo === 'devolucao' && meu.length) {
      r.qtd = quantosComigo(meu, item.id);
      r.professor = meu[0].professor || r.professor;
    }
  }

  // ---------- atalhos: kit da bancada e devolver o que está comigo ----------

  /**
   * Vários materiais de uma vez, cada um com − n +.
   * `linhas` = [{ item, qtd, max, nota, alerta }]; `montar()` devolve os registros a gravar.
   */
  function telaVarios({ titulo, explica, linhas, botao, montar, resumo }) {
    pintar({ titulo, aoVoltar: telaTipo, corpo: `
      <p class="muted">${explica}</p>
      <ul class="lista varios">${linhas.map((l, i) => `<li data-i="${i}">${thumb(l.item)}
        <div><b>${esc(l.item.nome)}</b><span class="small ${l.alerta ? 'texto-alerta' : 'muted'}">${esc(l.nota)}</span></div>
        <div class="mini-qtd"><button type="button" data-soma="-1" aria-label="Diminuir ${esc(l.item.nome)}">−</button><output>${l.qtd}</output><button type="button" data-soma="1" aria-label="Aumentar ${esc(l.item.nome)}">+</button></div></li>`).join('')}</ul>
      <div class="erros" id="erros" role="alert"></div>
      <button type="button" class="prim grande" id="enviar">${botao}</button>` });
    const atualizar = () => $$('[data-i]', main).forEach((li) => {
      const l = linhas[li.dataset.i];
      $('output', li).textContent = l.qtd;
      li.classList.toggle('fora', l.qtd === 0);
      $('[data-soma="-1"]', li).disabled = l.qtd <= 0;
      $('[data-soma="1"]', li).disabled = l.qtd >= l.max;
    });
    $('.varios', main).addEventListener('click', (e) => {
      const b = e.target.closest('[data-soma]');
      if (!b) return;
      linhas[b.closest('li').dataset.i].qtd += Number(b.dataset.soma);
      atualizar();
    });
    atualizar();
    $('#enviar', main).onclick = () => {
      const movs = montar();
      if (!movs.length) { $('#erros', main).textContent = 'Escolha pelo menos um material.'; return; }
      gravar(movs, resumo);
    };
    carregarFotosVisiveis(main, store);
  }

  function telaKit() {
    const linhas = kitDaBancada(roteiroInicial, porId).map((k) => ({
      ...k, qtd: k.pegar, max: k.pegar, alerta: k.falta > 0,
      nota: !k.falta ? k.item.local || '' : k.pegar ? `só tem ${k.pegar} de ${k.pede}` : 'acabou',
    }));
    const base = { professor: aulaInicial.professor || r.professor, data: hojeISO(), temFoto: false, ...contextoDaAula(aulaInicial) };
    telaVarios({
      titulo: 'Kit da sua bancada', linhas, botao: 'Peguei tudo isso',
      explica: `${esc(roteiroInicial.nome)}. Só uma pessoa da bancada registra.${linhas.some((l) => l.falta) ? ' O que faltar vira um aviso para o professor.' : ''}`,
      montar: () => linhas.flatMap((l) => [
        ...(l.qtd ? [{ ...base, itemId: l.item.id, tipo: 'retirada', qtd: l.qtd, obs: 'Kit da bancada' }] : []),
        ...(l.falta ? [{ ...base, itemId: l.item.id, tipo: 'falta', qtd: l.falta, obs: 'Faltou para o kit da bancada' }] : []),
      ]),
      resumo: { professor: base.professor, data: base.data, rotulo: aulaInicial.turma || '' },
    });
  }

  function telaDevolver() {
    const linhas = comigo().map((x) => ({ entrada: x, item: porId.get(x.itemId), qtd: x.qtd, max: x.qtd, nota: `pegou em ${fmtData(x.desde).slice(0, 5)}` }));
    telaVarios({
      titulo: 'O que você devolveu?', linhas, botao: 'Devolvi tudo isso',
      explica: 'Diminua o que ainda vai ficar com você.',
      montar: () => linhas.filter((l) => l.qtd).map((l) => devolucaoDe(l.entrada, l.qtd, hojeISO())),
      resumo: { professor: [...new Set(linhas.map((l) => l.entrada.professor))].join(', '), data: hojeISO(), rotulo: '' },
    });
  }

  // ---------- 2. qual material ----------

  function telaItem() {
    const doRoteiro = new Set((roteiroInicial?.materiais || []).map((m) => m.itemId));
    const meus = new Set(['devolucao', 'avaria'].includes(r.tipo) ? comigo().map((x) => x.itemId) : []);
    moldura('item', 'Qual material?', `
      <div class="busca-qr">
        <input id="busca" class="busca" type="search" autocomplete="off" placeholder="Digite o nome" aria-label="Procurar material">
        <button type="button" id="ler-qr">${icone('qr')}Ler etiqueta</button>
      </div>
      <div id="res"></div>
      <button type="button" class="grande" id="nao-achei">Não achei o meu</button>`);
    const busca = $('#busca', main), res = $('#res', main);
    const cartao = (i) => `<button type="button" class="escolha-item" data-id="${esc(i.id)}">${thumb(i)}<b>${esc(i.nome)}</b><span class="${i.qtd ? '' : 'texto-alerta'}">${meus.has(i.id) ? `${quantosComigo(comigo(), i.id)} com você` : i.qtd ? `tem ${i.qtd}` : 'acabou'}</span></button>`;
    const grupo = (titulo, lista) => (lista.length ? `${titulo ? `<h2>${titulo}</h2>` : ''}<div class="escolha-itens">${lista.map(cartao).join('')}</div>` : '');
    const filtrar = () => {
      if (busca.value.trim()) {
        res.innerHTML = grupo('', procurar(itens, busca.value, (i) => [i.nome, i.categoria, i.especificacoes])) || '<p class="vazio">Nada com esse nome. Tente outra palavra ou toque em “Não achei o meu”.</p>';
      } else {
        const comVoce = itens.filter((i) => meus.has(i.id));
        const daAula = itens.filter((i) => doRoteiro.has(i.id) && !meus.has(i.id));
        const outros = itens.filter((i) => !doRoteiro.has(i.id) && !meus.has(i.id));
        res.innerHTML = grupo('Com você', comVoce) + grupo('Desta aula', daAula) + grupo(comVoce.length || daAula.length ? 'Outros' : '', outros);
      }
      carregarFotosVisiveis(res, store);
    };
    busca.addEventListener('input', filtrar);
    res.addEventListener('click', (e) => {
      const id = e.target.closest('[data-id]')?.dataset.id;
      if (id) { escolher(porId.get(id)); avancar('item'); }
    });
    $('#ler-qr', main).onclick = () => abrirLeitor((id) => {
      const item = porId.get(id);
      if (!item) return 'Esta etiqueta é de um material que saiu da lista. Procure pelo nome.';
      escolher(item); avancar('item');
      return '';
    });
    $('#nao-achei', main).onclick = () => { r.item = null; r.qtd = 1; r.nomeLivre = busca.value.trim(); avancar('item'); };
    filtrar();
  }

  // ---------- 3. quantos, com quem ----------

  /** Aulas e turmas do professor escolhido; a do dia já vem marcada. */
  function contextos() {
    const prof = ativos.find((p) => p.nome === r.professor) || { nome: r.professor };
    const c = contextosParaRegistro({ aulas, turmas, experimentos }, prof, r.data);
    const doLink = aulaDoLink && `aula.${aulaDoLink.id}`;
    const padrao = c.opcoes.some((o) => o.valor === doLink) ? doLink : c.sugerida;
    const marcada = r.contexto !== null && (r.contexto === '' || c.opcoes.some((o) => o.valor === r.contexto)) ? r.contexto : padrao;
    return { opcoes: c.opcoes, escolha: c.opcoes.find((o) => o.valor === marcada) || null };
  }

  /** Quanto dá para pegar ou quebrar: o que está no armário mais o que está com a pessoa (só na avaria). */
  const limite = () => (r.nomeLivre !== null || !['retirada', 'avaria'].includes(r.tipo) ? Infinity
    : r.item.qtd + (r.tipo === 'avaria' ? quantosComigo(comigo(), r.item.id) : 0));

  function telaDetalhes() {
    const pedido = r.nomeLivre !== null;
    const max = limite();
    moldura('detalhes', acao().quantos, `
      <form id="f" novalidate>
        ${pedido ? `<label>Nome do material<input id="nome-livre" maxlength="80" autocomplete="off" value="${esc(r.nomeLivre)}" placeholder="Como vocês chamam"></label>
            <p class="muted small">Ele não está na lista, então o professor vai conferir antes de entrar no estoque.</p>`
          : `<div class="escolhido">${thumb(r.item)}<div><b>${esc(r.item.nome)}</b><span>${r.item.qtd ? `tem ${r.item.qtd} no estoque` : 'acabou no estoque'}</span></div></div>`}
        ${r.acabou ? '<p class="faixa">Não tem nenhum para pegar. Diga de quantos você precisa e o professor recebe o aviso.</p>' : ''}
        <div class="contador-qtd">
          <button type="button" data-soma="-1" aria-label="Diminuir">−</button>
          <input id="qtd" type="number" inputmode="numeric" min="1" step="1" value="${r.qtd}" aria-label="Quantidade">
          <button type="button" data-soma="1" aria-label="Aumentar">+</button>
        </div>

        <fieldset class="solto"><legend>Qual professor?</legend>
          ${!ativos.length ? `<input id="prof" autocomplete="off" value="${esc(r.professor)}" placeholder="Nome do professor" aria-label="Nome do professor">`
            : ativos.length > MAX_BOTOES_PROF ? `<select id="prof" aria-label="Professor"><option value="">Escolha</option>${ativos.map((p) => `<option ${p.nome === r.professor ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>`
              : `<div class="chips">${ativos.map((p) => `<label><input type="radio" name="prof" value="${esc(p.nome)}" ${p.nome === r.professor ? 'checked' : ''}><span>${esc(p.nome)}</span></label>`).join('')}</div>`}
        </fieldset>
        <div id="area-contexto"></div>

        <details ${r.obs || r.foto || r.data !== hojeISO() ? 'open' : ''}><summary>Foto, recado ou outro dia</summary>
          <div class="pilha">
            <div class="foto-campo">
              ${r.foto ? `<img class="foto-prev" id="foto-prev" src="${r.foto}" alt="Foto anexada">` : `<span class="foto-prev" id="foto-prev">${icone('camera')}</span>`}
              <span class="btn arquivo">Tirar foto<input id="foto" type="file" accept="image/*" capture="environment" aria-label="Tirar ou escolher foto"></span>
            </div>
            <label>Recado<input id="obs" maxlength="200" value="${esc(r.obs)}" placeholder="Ex.: ponta quebrada"></label>
            <label>Dia<input id="data" type="date" value="${esc(r.data)}"></label>
          </div>
        </details>

        <div class="erros" id="erros" role="alert"></div>
        <button class="prim grande" type="submit" id="enviar">${pedido || r.acabou ? 'Avisar o professor' : 'Pronto, registrar'}</button>
      </form>`);

    const f = $('#f', main);
    const desenharContexto = () => {
      const { opcoes, escolha } = contextos();
      const grupos = [...new Set(opcoes.map((o) => o.grupo))];
      $('#area-contexto', main).innerHTML = opcoes.length ? `<label>Qual aula?
        <select id="contexto"><option value="">Não sei</option>${grupos.map((g) => `<optgroup label="${esc(g)}">${opcoes.filter((o) => o.grupo === g).map((o) => `<option value="${esc(o.valor)}" ${o === escolha ? 'selected' : ''}>${esc(o.rotulo)}</option>`).join('')}</optgroup>`).join('')}</select></label>` : '';
    };
    desenharContexto();
    const travarBotoes = () => {
      $('[data-soma="-1"]', f).disabled = r.qtd <= 1;
      $('[data-soma="1"]', f).disabled = r.qtd >= max;
    };
    travarBotoes();

    f.addEventListener('click', (e) => {
      const soma = Number(e.target.closest('[data-soma]')?.dataset.soma || 0);
      if (soma) { r.qtd = Math.max(1, (parseInt($('#qtd', f).value, 10) || 0) + soma); $('#qtd', f).value = r.qtd; travarBotoes(); }
    });
    f.addEventListener('input', (e) => {
      const { id, name, value } = e.target;
      if (id === 'qtd') { r.qtd = parseInt(value, 10); travarBotoes(); }
      if (id === 'nome-livre') r.nomeLivre = value;
      if (id === 'obs') r.obs = value;
      if (id === 'contexto') r.contexto = value;
      if (id === 'prof' || name === 'prof') { r.professor = value.trim(); r.contexto = null; desenharContexto(); }
      if (id === 'data') { r.data = value; r.contexto = null; desenharContexto(); }
    });
    $('#foto', f).addEventListener('change', async (e) => {
      const arq = e.target.files?.[0];
      if (!arq) return;
      try {
        r.foto = await comprimirImagem(arq, { maxLado: 900 });
        $('#foto-prev', f).outerHTML = `<img class="foto-prev" id="foto-prev" src="${r.foto}" alt="Foto anexada">`;
      } catch { toast('Não consegui ler essa imagem.'); }
    });
    f.addEventListener('submit', (e) => { e.preventDefault(); enviar(); });
    carregarFotosVisiveis(main, store);
  }

  // ---------- gravação ----------

  const mostrarErro = (texto) => { $('#erros', main).textContent = texto; };

  async function enviar() {
    const pedido = r.nomeLivre !== null;
    const { escolha } = contextos();
    const vinculo = { professorId: ativos.find((p) => p.nome === r.professor)?.id, ...escolha?.dados };
    const dados = {
      ...(pedido ? { nome: r.nomeLivre.trim() } : { itemId: r.item.id }),
      tipo: r.tipo, qtd: r.qtd, professor: r.professor, data: r.data, obs: r.obs.trim(), temFoto: !!r.foto,
      ...Object.fromEntries(Object.entries(vinculo).filter(([, v]) => v)), // só os campos preenchidos
    };
    const erros = pedido ? validarPedido(dados) : validarMovimento(dados, { ...r.item, qtd: Math.max(r.item.qtd, limite() === Infinity ? 0 : limite()) });
    $('#erros', main).innerHTML = erros.map(esc).join('<br>');
    if (erros.length) return;
    const resumo = { professor: r.professor, data: r.data, rotulo: escolha?.rotulo || '' };
    if (pedido) await gravarPedido(dados, resumo);
    else await gravar(dados.tipo === 'avaria' ? registrosDeAvaria(dados, comigo()) : [dados], resumo);
  }

  /** Trava o botão enquanto grava; a função devolvida destrava. */
  function travar() {
    const btn = $('#enviar', main), rotulo = btn.textContent;
    btn.disabled = true; btn.textContent = 'Enviando…';
    return () => { btn.disabled = false; btn.textContent = rotulo; };
  }

  async function gravarPedido(dados, resumo) {
    const destravar = travar();
    try {
      const id = await store.enviarPedido(dados);
      if (r.foto) await store.salvarFoto(`pedido_${id}`, r.foto).catch(() => toast('Enviado, mas a foto não foi salva.'));
      gravarProf(resumo.professor);
      telaPronto({ linhas: [`${NOME_ACAO[dados.tipo]}: ${dados.qtd} × ${dados.nome}`], resumo, recado: 'O professor vai conferir esse material.' });
    } catch (err) {
      mostrarErro(ehErroDeRede(err) ? 'Sem internet agora. Tente de novo quando a conexão voltar.' : err.message);
      destravar();
    }
  }

  /**
   * Grava um ou vários registros, na ordem. Sem internet, cada um fica guardado no celular.
   * Um erro de regra (ex.: alguém pegou o último antes) não impede os outros; ele aparece no fim.
   */
  async function gravar(movs, resumo) {
    const destravar = travar();
    const feitos = [], erros = [];
    let offline = false;
    for (const m of movs) {
      try {
        const id = await store.registrarMovimento(m);
        feitos.push({ m, id });
        if (m.temFoto && r.foto) await store.salvarFoto(`mov_${id}`, r.foto).catch(() => toast('Registrado, mas a foto não foi salva.'));
      } catch (err) {
        if (!ehErroDeRede(err)) { erros.push(`${porId.get(m.itemId)?.nome || 'Material'}: ${err.message}`); continue; }
        guardarNaFila({ ...m, temFoto: false }); // a foto fica de fora para não lotar a memória
        feitos.push({ m, id: null }); offline = true;
      }
      if (!porId.get(m.itemId).consumivel) anotarComigo(m); // resistor e fusível não voltam: não viram lembrete
    }
    if (!feitos.length) { mostrarErro(erros.join('. ')); destravar(); return; }
    gravarProf(resumo.professor);
    // a "volta" automática da peça quebrada é conta interna: não aparece no resumo
    const visiveis = feitos.filter(({ m }) => !(m.tipo === 'devolucao' && movs.some((x) => x.tipo === 'avaria' && x.itemId === m.itemId)));
    telaPronto({
      linhas: visiveis.map(({ m }) => `${NOME_ACAO[m.tipo]}: ${m.qtd} × ${porId.get(m.itemId).nome}`),
      resumo, offline, erros, feitos: offline ? [] : feitos,
      recado: offline ? 'Sem internet agora. Ficou guardado neste celular e será enviado sozinho.' : '',
    });
  }

  function telaPronto({ linhas, resumo, recado = '', offline = false, erros = [], feitos = [] }) {
    main.innerHTML = `<div class="rapido"><div class="ok-tela" role="status">
        ${lampadaAcesa()}
        <h1 tabindex="-1">${offline ? 'Guardado!' : 'Pronto!'}</h1>
        <div>${linhas.map((l) => `<p><b>${esc(l)}</b></p>`).join('')}</div>
        <p class="muted">${[resumo.professor, fmtData(resumo.data)].filter(Boolean).map(esc).join(', ')}${resumo.rotulo ? `<br>${esc(resumo.rotulo)}` : ''}</p>
        ${recado ? `<p>${recado}</p>` : ''}
        ${erros.length ? `<div class="erros">Não entrou: ${erros.map(esc).join('; ')}</div>` : ''}
        <button class="prim grande" type="button" id="novo">Registrar outro</button>
        ${feitos.length ? '<button type="button" class="grande" id="desfazer">Errei, desfazer</button><p class="muted small" id="prazo"></p>' : ''}
        ${store.podeEditar() ? '<a href="#turmas">Voltar às turmas</a>' : ''}
      </div></div>`;
    window.scrollTo(0, 0);
    $('h1', main).focus({ preventScroll: true });
    $('#novo', main).onclick = () => render(main, store, aulaDoLink ? `aula.${aulaDoLink.id}` : null);
    if (feitos.length) ligarDesfazer(feitos);
  }

  /** Desfazer só nos 2 primeiros minutos (a regra do Firebase também exige isso). */
  function ligarDesfazer(feitos) {
    const fim = Date.now() + 120_000;
    const tique = () => {
      const s = Math.ceil((fim - Date.now()) / 1000), b = $('#desfazer', main);
      if (!b) { clearInterval(relogio); return; }
      if (s <= 0) { b.remove(); $('#prazo', main).remove(); clearInterval(relogio); return; }
      $('#prazo', main).textContent = `Dá para desfazer por mais ${s} s.`;
    };
    const relogio = setInterval(tique, 1000);
    tique();
    const restam = [...feitos];
    $('#desfazer', main).onclick = async (e) => {
      e.target.disabled = true;
      try {
        while (restam.length) { // do último para o primeiro
          const { m, id } = restam.at(-1);
          await store.anularMovimento(id, 'Desfeito por quem registrou');
          if (!porId.get(m.itemId).consumivel) anotarComigo(m, -1);
          restam.pop();
        }
        clearInterval(relogio); toast('Registro desfeito.');
        render(main, store, param);
      } catch (err) { e.target.disabled = false; toast(err.message); }
    };
  }

  if (tipoLink === 'kit' && aulaDoLink && roteiroInicial) telaKit(); else telaTipo();
}
