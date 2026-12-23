// REGISTRO RÁPIDO (alvo do QR Code): uma pergunta por tela, com figuras.
//   1. O que aconteceu?   2. Com qual material?   3. Quantos e com qual professor?
// Tocar na resposta já avança. Com a etiqueta do item (QR), a pergunta 2 é pulada.
// Endereços: #registrar (porta), #registrar-<itemId> (etiqueta do item), #registrar-aula.<aulaId> (roteiro).

import { $, $$, esc, toast, thumb, carregarFotosVisiveis, normalizar } from '../ui/dom.js';
import { icone } from '../ui/icones.js';
import { TIPOS, validarMovimento } from '../core/stock.js';
import { hojeISO, diasAtrasISO, fmtData } from '../core/dates.js';
import { comprimirImagem } from '../core/image.js';
import { validarPedido } from '../core/pedidos.js';
import { aulaAgora, contextosParaRegistro, ehDoProfessor } from '../core/turmas.js';
import { guardarNaFila, ehErroDeRede, filaPendente, filaComErro, enviarFila, limparErrosFila } from '../data/fila.js';

const CHAVE_PROF = 'labestoque:professor';
const lerProf = () => { try { return localStorage.getItem(CHAVE_PROF) || ''; } catch { return ''; } };
const gravarProf = (v) => { try { localStorage.setItem(CHAVE_PROF, v); } catch { /* ok */ } };

const ACOES = [
  { tipo: 'retirada', nome: 'Peguei', ajuda: 'Tirei do armário', quantos: 'Quantos você pegou?' },
  { tipo: 'devolucao', nome: 'Devolvi', ajuda: 'Guardei de volta', quantos: 'Quantos você devolveu?' },
  { tipo: 'falta', nome: 'Faltou', ajuda: 'Não tinha o bastante', quantos: 'Quantos faltaram?' },
  { tipo: 'avaria', nome: 'Quebrou', ajuda: 'Estragou ou queimou', quantos: 'Quantos quebraram?' },
];
const MAX_BOTOES_PROF = 6; // acima disso vira uma lista suspensa

export async function render(main, store, param) {
  // Turmas, aulas e roteiros só ajudam a organizar: se algum falhar, o registro continua funcionando.
  const opcional = (fn) => Promise.resolve().then(fn).then((l) => l || []).catch(() => []);
  const [itens, cadastrados, turmas, aulas, experimentos] = await Promise.all([
    store.listarItens(), store.listarProfessores(),
    opcional(() => store.listarTurmas()), opcional(() => store.listarAulas({ desde: diasAtrasISO(30) })), opcional(() => store.listarExperimentos()),
  ]);
  itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const ativos = cadastrados.filter((p) => p.ativo !== false);

  const aulaDoLink = param?.startsWith('aula.') ? aulas.find((a) => a.id === param.slice(5)) : null;
  const itemDoLink = param && !param.startsWith('aula.') ? itens.find((i) => i.id === param) : null;
  // quem já vem marcado: o professor da aula do link, o da aula acontecendo agora ou o último usado neste celular
  const aulaInicial = aulaDoLink || aulaAgora(aulas);
  const roteiroInicial = aulaInicial && experimentos.find((e) => e.id === aulaInicial.experimentoId);
  const profDaAula = aulaInicial && ativos.find((p) => ehDoProfessor(aulaInicial, p))?.nome;
  const profLembrado = lerProf();

  /** Tudo o que a pessoa já respondeu. As telas só leem e escrevem aqui. */
  const r = {
    tipo: null, item: itemDoLink, nomeLivre: null, // nomeLivre = material que não está na lista (vira pedido)
    qtd: 1, professor: profDaAula || (!ativos.length || ativos.some((p) => p.nome === profLembrado) ? profLembrado : ''),
    data: aulaDoLink && aulaDoLink.data < hojeISO() ? aulaDoLink.data : hojeISO(),
    contexto: null, obs: '', foto: null, // contexto null = usar a sugestão
  };
  const acao = () => ACOES.find((a) => a.tipo === r.tipo);
  const passos = itemDoLink ? ['tipo', 'detalhes'] : ['tipo', 'item', 'detalhes'];

  // ---------- moldura das perguntas ----------

  function moldura(passo, titulo, corpo) {
    const n = passos.indexOf(passo);
    main.innerHTML = `<div class="rapido">
      <div id="aviso-fila"></div>
      <div class="progresso">
        ${n ? `<button type="button" class="redondo" id="voltar" aria-label="Voltar">${icone('voltar')}</button>` : ''}
        <div class="trilha" role="img" aria-label="Passo ${n + 1} de ${passos.length}">${passos.map((_, i) => `<i class="${i <= n ? 'feito' : ''}"></i>`).join('')}</div>
      </div>
      <h1 tabindex="-1">${titulo}</h1>
      ${corpo}
    </div>`;
    if (n) $('#voltar', main).onclick = () => ir(passos[n - 1]);
    avisoFila();
    window.scrollTo(0, 0);
  }
  const TELAS = { tipo: telaTipo, item: telaItem, detalhes: telaDetalhes };
  function ir(passo) { TELAS[passo](); $('h1', main)?.focus({ preventScroll: true }); }
  const avancar = (passo) => ir(passos[passos.indexOf(passo) + 1]);

  /** Registros guardados no celular (sem internet) esperando envio. */
  function avisoFila() {
    const el = $('#aviso-fila', main);
    if (!el) return;
    const n = filaPendente().length, comErro = filaComErro();
    el.innerHTML = (n ? `<div class="faixa-acao"><p>${n} ${n === 1 ? 'registro guardado' : 'registros guardados'} neste celular, esperando internet.</p><button type="button" id="enviar-fila">Enviar agora</button></div>` : '')
      + (comErro.length ? `<div class="erros">Não deu para enviar ${comErro.length === 1 ? 'um registro guardado' : `${comErro.length} registros guardados`}: ${comErro.map((x) => esc(x.erro)).join('; ')}. Avise o professor. <button type="button" class="link" id="ok-erros">Entendi</button></div>` : '');
    $('#enviar-fila', el)?.addEventListener('click', async () => { const x = await enviarFila(store); toast(x.enviados ? `${x.enviados} enviados.` : 'Ainda sem internet.'); avisoFila(); });
    $('#ok-erros', el)?.addEventListener('click', () => { limparErrosFila(); avisoFila(); });
  }

  // ---------- 1. o que aconteceu ----------

  function telaTipo() {
    moldura('tipo', 'O que aconteceu?', `
      ${r.item ? `<div class="escolhido">${thumb(r.item)}<div><b>${esc(r.item.nome)}</b><span>${esc(r.item.local || '')}</span></div></div>` : ''}
      <div class="acoes-grandes">${ACOES.map((a) => `
        <button type="button" class="acao-grande ${a.tipo}" data-tipo="${a.tipo}">${icone(a.tipo)}<b>${a.nome}</b><span>${a.ajuda}</span></button>`).join('')}</div>`);
    $$('[data-tipo]', main).forEach((b) => { b.onclick = () => { r.tipo = b.dataset.tipo; avancar('tipo'); }; });
    carregarFotosVisiveis(main, store);
  }

  // ---------- 2. qual material ----------

  function telaItem() {
    const doRoteiro = new Set((roteiroInicial?.materiais || []).map((m) => m.itemId));
    moldura('item', 'Qual material?', `
      <input id="busca" class="busca" type="search" autocomplete="off" placeholder="Digite o nome" aria-label="Procurar material">
      <div id="res"></div>
      <button type="button" class="grande" id="nao-achei">Não achei o meu</button>`);
    const busca = $('#busca', main), res = $('#res', main);
    const cartao = (i) => `<button type="button" class="escolha-item" data-id="${esc(i.id)}">${thumb(i)}<b>${esc(i.nome)}</b><span>${i.qtd ? `tem ${i.qtd}` : 'acabou'}</span></button>`;
    const grupo = (titulo, lista) => (lista.length ? `${titulo ? `<h2>${titulo}</h2>` : ''}<div class="escolha-itens">${lista.map(cartao).join('')}</div>` : '');
    const filtrar = () => {
      const q = normalizar(busca.value.trim());
      const achados = itens.filter((i) => normalizar(`${i.nome} ${i.categoria} ${i.especificacoes}`).includes(q));
      if (q) res.innerHTML = grupo('', achados) || '<p class="vazio">Nada com esse nome. Toque em “Não achei o meu”.</p>';
      else {
        const daAula = itens.filter((i) => doRoteiro.has(i.id));
        res.innerHTML = grupo('Desta aula', daAula) + grupo(daAula.length ? 'Outros' : '', itens.filter((i) => !doRoteiro.has(i.id)));
      }
      carregarFotosVisiveis(res, store);
    };
    busca.addEventListener('input', filtrar);
    res.addEventListener('click', (e) => {
      const id = e.target.closest('[data-id]')?.dataset.id;
      if (!id) return;
      r.item = itens.find((i) => i.id === id); r.nomeLivre = null;
      avancar('item');
    });
    $('#nao-achei', main).onclick = () => { r.item = null; r.nomeLivre = busca.value.trim(); avancar('item'); };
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

  function telaDetalhes() {
    const pedido = r.nomeLivre !== null;
    moldura('detalhes', acao().quantos, `
      <form id="f" novalidate>
        ${pedido ? `<label>Nome do material<input id="nome-livre" maxlength="80" autocomplete="off" value="${esc(r.nomeLivre)}" placeholder="Como vocês chamam"></label>
            <p class="muted small">Ele não está na lista, então o professor vai conferir antes de entrar no estoque.</p>`
          : `<div class="escolhido">${thumb(r.item)}<div><b>${esc(r.item.nome)}</b><span>tem ${r.item.qtd} no estoque</span></div></div>`}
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
        <button class="prim grande" type="submit" id="enviar">${pedido ? 'Enviar ao professor' : 'Pronto, registrar'}</button>
      </form>`);

    const f = $('#f', main);
    const desenharContexto = () => {
      const { opcoes, escolha } = contextos();
      const grupos = [...new Set(opcoes.map((o) => o.grupo))];
      $('#area-contexto', main).innerHTML = opcoes.length ? `<label>Qual aula?
        <select id="contexto"><option value="">Não sei</option>${grupos.map((g) => `<optgroup label="${esc(g)}">${opcoes.filter((o) => o.grupo === g).map((o) => `<option value="${esc(o.valor)}" ${o === escolha ? 'selected' : ''}>${esc(o.rotulo)}</option>`).join('')}</optgroup>`).join('')}</select></label>` : '';
    };
    desenharContexto();

    f.addEventListener('click', (e) => {
      const soma = Number(e.target.closest('[data-soma]')?.dataset.soma || 0);
      if (soma) { r.qtd = Math.max(1, (parseInt($('#qtd', f).value, 10) || 0) + soma); $('#qtd', f).value = r.qtd; }
    });
    f.addEventListener('input', (e) => {
      const { id, name, value } = e.target;
      if (id === 'qtd') r.qtd = parseInt(value, 10);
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

  async function enviar() {
    const pedido = r.nomeLivre !== null;
    const { escolha } = contextos();
    const vinculo = { professorId: ativos.find((p) => p.nome === r.professor)?.id, ...escolha?.dados };
    const dados = {
      ...(pedido ? { nome: r.nomeLivre.trim() } : { itemId: r.item.id }),
      tipo: r.tipo, qtd: r.qtd, professor: r.professor, data: r.data, obs: r.obs.trim(), temFoto: !!r.foto,
      ...Object.fromEntries(Object.entries(vinculo).filter(([, v]) => v)), // só os campos preenchidos
    };
    const erros = pedido ? validarPedido(dados) : validarMovimento(dados, r.item);
    $('#erros', main).innerHTML = erros.map(esc).join('<br>');
    if (erros.length) return;

    const btn = $('#enviar', main), rotulo = btn.textContent;
    btn.disabled = true; btn.textContent = 'Enviando…';
    try {
      const id = pedido ? await store.enviarPedido(dados) : await store.registrarMovimento(dados);
      if (r.foto) await store.salvarFoto(`${pedido ? 'pedido' : 'mov'}_${id}`, r.foto).catch(() => toast('Registrado, mas a foto não foi salva.'));
      gravarProf(r.professor);
      telaPronto(dados, escolha, pedido ? {} : { id });
    } catch (err) {
      if (ehErroDeRede(err) && !pedido) {
        // sem internet: guarda no celular e manda depois (a foto fica de fora para não lotar a memória)
        guardarNaFila({ ...dados, temFoto: false });
        gravarProf(r.professor);
        telaPronto(dados, escolha, { offline: true });
        return;
      }
      $('#erros', main).textContent = ehErroDeRede(err) ? 'Sem internet agora. Tente de novo quando a conexão voltar.' : err.message;
      btn.disabled = false; btn.textContent = rotulo;
    }
  }

  function telaPronto(dados, escolha, { id = null, offline = false }) {
    const recado = offline ? 'Sem internet agora. Ficou guardado neste celular e será enviado sozinho.'
      : dados.nome ? 'O professor vai conferir esse material.' : '';
    main.innerHTML = `<div class="rapido"><div class="ok-tela" role="status">
        <span class="selo">${icone('certo')}</span>
        <h1>${offline ? 'Guardado!' : 'Pronto!'}</h1>
        <p><b>${acao().nome}: ${dados.qtd} × ${esc(dados.nome || r.item.nome)}</b></p>
        <p class="muted">${esc(dados.professor)}, ${fmtData(dados.data)}${escolha ? `<br>${esc(escolha.rotulo)}` : ''}</p>
        ${recado ? `<p>${recado}</p>` : ''}
        <button class="prim grande" type="button" id="novo">Registrar outro</button>
        ${id ? '<button type="button" class="grande" id="desfazer">Errei, desfazer</button><p class="muted small" id="prazo"></p>' : ''}
        ${store.podeEditar() ? '<a href="#turmas">Voltar às turmas</a>' : ''}
      </div></div>`;
    window.scrollTo(0, 0);
    $('#novo', main).onclick = () => render(main, store, aulaDoLink ? param : null);
    if (id) ligarDesfazer(id);
  }

  /** Desfazer só nos 2 primeiros minutos (a regra do Firebase também exige isso). */
  function ligarDesfazer(id) {
    const fim = Date.now() + 120_000;
    const tique = () => {
      const s = Math.ceil((fim - Date.now()) / 1000), b = $('#desfazer', main);
      if (!b) { clearInterval(relogio); return; }
      if (s <= 0) { b.remove(); $('#prazo', main).remove(); clearInterval(relogio); return; }
      $('#prazo', main).textContent = `Dá para desfazer por mais ${s} s.`;
    };
    const relogio = setInterval(tique, 1000);
    tique();
    $('#desfazer', main).onclick = async () => {
      try {
        await store.anularMovimento(id, 'Desfeito por quem registrou');
        clearInterval(relogio); toast('Registro desfeito.');
        render(main, store, param);
      } catch (e) { toast(e.message); }
    };
  }

  telaTipo();
}
