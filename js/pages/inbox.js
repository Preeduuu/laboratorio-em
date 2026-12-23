// CAIXA DE ENTRADA do professor: pedidos de material que o aluno não achou na lista.
// Para cada pedido o professor escolhe: adicionar ao inventário (com a quantidade real, 0 se não tem),
// dizer que já está cadastrado (com outro nome) ou recusar. Em "adicionar" e "já existe" dá para lançar
// também o registro que o aluno fez (retirada, falta…).

import { $, esc, toast, normalizar } from '../ui/dom.js';
import { TIPOS } from '../core/stock.js';
import { STATUS_PEDIDO, itemDoPedido, movimentoDoPedido, parecidos } from '../core/pedidos.js';
import { fmtData } from '../core/dates.js';

export async function render(main, store) {
  let pedidos, itens;

  async function carregar() {
    [pedidos, itens] = await Promise.all([store.listarPedidos(), store.listarItens()]);
    itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    desenhar();
  }

  const linha = (p) => `
    <li>
      <div class="linha"><b>${p.qtd} × ${esc(p.nome)}</b>
        ${p.status === 'pendente' ? `<button type="button" class="prim" data-abrir="${esc(p.id)}">Decidir</button>` : `<span class="tag">${esc(STATUS_PEDIDO[p.status] || p.status)}</span>`}</div>
      <p class="muted small">${esc(TIPOS[p.tipo]?.label || p.tipo)}, ${esc(p.professor)}, ${fmtData(p.data)}${p.temFoto ? ', com foto' : ''}</p>
      ${p.obs ? `<p class="small">“${esc(p.obs)}”</p>` : ''}
      ${p.resultado ? `<p class="small muted">${esc(p.resultado)}</p>` : ''}
    </li>`;

  function desenhar() {
    const pend = pedidos.filter((p) => p.status === 'pendente');
    const feitos = pedidos.filter((p) => p.status !== 'pendente');
    main.innerHTML = `<div id="inbox-raiz">
      <div class="cab"><div><h1>Pedidos dos alunos</h1>
        <p>Materiais que eles não acharam na lista. O estoque só muda quando você decidir.</p></div></div>
      <section>
        <div class="sec-cab"><h2>Para decidir</h2><p>${pend.length}</p></div>
        ${pend.length ? `<ul class="lista">${pend.map(linha).join('')}</ul>` : '<div class="vazio">Nenhum pedido esperando.</div>'}
      </section>
      ${feitos.length ? `<section><details><summary>Já decididos (${feitos.length})</summary><ul class="lista">${feitos.map(linha).join('')}</ul></details></section>` : ''}
    </div>`;
    $('#inbox-raiz', main).addEventListener('click', (e) => {
      const id = e.target.closest('[data-abrir]')?.dataset.abrir;
      if (id) decidir(pedidos.find((p) => p.id === id));
    });
  }

  async function decidir(p) {
    const sugestoes = parecidos(p.nome, itens, normalizar);
    const cats = [...new Set(itens.map((i) => i.categoria).filter(Boolean))].sort();
    const locais = [...new Set(itens.map((i) => i.local).filter(Boolean))].sort();
    const acao = `${TIPOS[p.tipo]?.label || p.tipo} de ${p.qtd}`;
    const dlg = document.createElement('dialog');
    dlg.innerHTML = `
      <form id="fd" novalidate>
        <div class="dlg-cab"><h2>${esc(p.nome)}</h2><button type="button" class="link" data-fechar>Fechar</button></div>
        <div class="dlg-corpo">
          <p class="small">${esc(acao)}, ${esc(p.professor)}, ${fmtData(p.data)}.${p.obs ? ` “${esc(p.obs)}”` : ''}</p>
          <div id="foto-pedido"></div>
          ${sugestoes.length ? `<p class="small muted">Cadastrados com nome parecido: ${sugestoes.map((i) => esc(i.nome)).join(', ')}.</p>` : ''}

          <div class="seg" role="radiogroup" aria-label="Decisão" style="margin-top:12px">
            <label><input type="radio" name="decisao" value="adicionar" checked><span>Adicionar</span></label>
            <label><input type="radio" name="decisao" value="vincular"><span>Já existe</span></label>
            <label><input type="radio" name="decisao" value="recusar"><span>Recusar</span></label>
          </div>

          <div data-parte="adicionar" class="campos" style="margin-top:12px">
            <label class="largo"><span class="req">Nome no inventário</span><input name="nome" maxlength="80" value="${esc(p.nome)}"></label>
            <label>Categoria<input name="categoria" list="cats-ped"><datalist id="cats-ped">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
            <label>Local<input name="local" list="locais-ped"><datalist id="locais-ped">${locais.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
            <label><span class="req">Quantos tem hoje</span><input name="qtdReal" type="number" min="0" step="1" inputmode="numeric" value="0"></label>
            <label>Mínimo<input name="minimo" type="number" min="0" step="1" inputmode="numeric" value="0"></label>
            <p class="small muted largo">Se o laboratório não tem nenhum, deixe 0: o item entra zerado e aparece na reposição. Se o aluno retirou peças, conte também as que estão com ele: o registro dele desconta.</p>
          </div>

          <div data-parte="vincular" hidden style="margin-top:12px">
            <label><span class="req">Qual item é</span>
              <select name="itemId"><option value="">Escolha</option>
                ${sugestoes.length ? `<optgroup label="Nome parecido">${sugestoes.map((i) => `<option value="${esc(i.id)}">${esc(i.nome)}</option>`).join('')}</optgroup>` : ''}
                <optgroup label="Todos">${itens.map((i) => `<option value="${esc(i.id)}">${esc(i.nome)}</option>`).join('')}</optgroup>
              </select></label>
          </div>

          <div data-parte="recusar" hidden style="margin-top:12px">
            <label>Motivo (opcional)<input name="motivo" maxlength="120" placeholder="Ex.: material do aluno, não é do laboratório"></label>
          </div>

          <label class="check" data-parte-lancar style="margin-top:12px;display:flex;gap:8px;align-items:center">
            <input type="checkbox" name="lancar" checked> Lançar também o registro do aluno (${esc(acao)})
          </label>
          <div class="erros" id="derros" role="alert"></div>
        </div>
        <div class="dlg-pe"><button type="submit" class="prim" id="dok">Adicionar ao inventário</button></div>
      </form>`;
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.querySelector('[data-fechar]').onclick = () => dlg.close();
    const f = dlg.querySelector('#fd');
    const ROTULO = { adicionar: 'Adicionar ao inventário', vincular: 'Confirmar item', recusar: 'Recusar pedido' };
    const trocar = () => {
      const d = f.decisao.value;
      dlg.querySelectorAll('[data-parte]').forEach((el) => { el.hidden = el.dataset.parte !== d; });
      dlg.querySelector('[data-parte-lancar]').hidden = d === 'recusar';
      dlg.querySelector('#dok').textContent = ROTULO[d];
      dlg.querySelector('#dok').classList.toggle('perigo', d === 'recusar');
    };
    f.addEventListener('change', (e) => { if (e.target.name === 'decisao') trocar(); });

    let foto = null;
    if (p.temFoto) {
      foto = await store.obterFoto(`pedido_${p.id}`).catch(() => null);
      if (foto) dlg.querySelector('#foto-pedido').innerHTML = `<img src="${foto}" alt="Foto enviada pelo aluno" style="max-width:100%;max-height:220px;border-radius:6px;margin-top:8px">`;
    }

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const erro = (t) => { dlg.querySelector('#derros').textContent = t; };
      const d = f.decisao.value;
      const btn = dlg.querySelector('#dok');
      try {
        if (d === 'recusar') {
          await store.resolverPedido(p.id, { status: 'recusado', resultado: f.motivo.value.trim() ? `Recusado: ${f.motivo.value.trim()}` : 'Recusado.' });
          dlg.close(); toast('Pedido recusado.'); carregar(); return;
        }
        let item;
        if (d === 'adicionar') {
          const novo = itemDoPedido(p, { nome: f.nome.value, categoria: f.categoria.value, local: f.local.value, qtdReal: f.qtdReal.value, minimo: f.minimo.value });
          if (novo.nome.length < 2) return erro('Informe o nome do item.');
          if (itens.some((i) => normalizar(i.nome) === normalizar(novo.nome))) return erro('Já existe um item com esse nome. Use “Já existe”.');
          item = { ...novo };
        } else {
          item = itens.find((i) => i.id === f.itemId.value);
          if (!item) return erro('Escolha qual item é.');
        }
        // confere o registro do aluno ANTES de gravar qualquer coisa
        const lancar = f.lancar.checked;
        const prova = lancar ? movimentoDoPedido(p, { ...item, id: item.id || 'novo' }) : null;
        if (prova?.erros.length) return erro(`${prova.erros.join(' ')} Desmarque “Lançar também o registro do aluno” ou corrija a quantidade.`);

        btn.disabled = true;
        if (d === 'adicionar') {
          item.temFoto = !!foto;
          item.id = await store.salvarItem(item);
          if (foto) await store.salvarFoto(item.id, foto).catch(() => {});
        }
        if (lancar) await store.registrarMovimento(movimentoDoPedido(p, item).mov);
        await store.resolverPedido(p.id, {
          status: d === 'adicionar' ? 'adicionado' : 'vinculado', itemId: item.id,
          resultado: `${d === 'adicionar' ? `Cadastrado com ${item.qtd} em estoque` : `É o item “${item.nome}”`}${lancar ? '; registro do aluno lançado' : ''}.`,
        });
        dlg.close();
        toast(d === 'adicionar' ? `${item.nome} entrou no inventário.` : 'Pedido ligado ao item.');
        carregar();
      } catch (err) { btn.disabled = false; erro(err.message); }
    });
    trocar();
    dlg.showModal();
  }

  await carregar();
  return store.observar(carregar);
}
