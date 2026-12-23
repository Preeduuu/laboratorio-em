// Cadastro de professores (v3).
// Esta lista serve para o ALUNO escolher o nome do professor da aula (sem digitar),
// e para o histórico casar retirada e devolução da mesma pessoa.
// Atenção: estar nesta lista NÃO dá permissão de editar. A permissão vem do login
// (no Firebase: documento em /admins/{uid}; veja o README).

import { $, esc, toast, confirmar } from '../ui/dom.js';
import { abrirDialogo } from '../ui/dialogos.js';
import { ehDoProfessor } from '../core/turmas.js';
import { hojeISO } from '../core/dates.js';

export async function render(main, store) {
  let professores = [];

  async function carregar() {
    professores = await store.listarProfessores();
    desenhar();
  }

  function desenhar() {
    const ativos = professores.filter((p) => p.ativo !== false);
    const inativos = professores.filter((p) => p.ativo === false);
    main.innerHTML = `<div id="prof-raiz">
      <div class="cab"><div>
        <h1>Professores</h1>
        <p>O aluno escolhe um destes nomes ao registrar.</p>
      </div></div>

      <form id="novo-prof" class="barra" style="margin-bottom:24px" novalidate>
        <label class="oculto" for="nome-prof">Nome do professor</label>
        <input id="nome-prof" placeholder="Ex.: Prof. João Silva" maxlength="80" style="flex:1 1 260px;width:auto">
        <button type="submit" class="prim">Adicionar</button>
      </form>

      ${ativos.length ? `<ul class="lista">${ativos.map((p) => `
        <li class="linha"><b>${esc(p.nome)}</b>
          <span class="barra"><button type="button" class="link" data-renomear="${esc(p.id)}">Renomear</button>
          <button type="button" class="link" data-desativar="${esc(p.id)}">Tirar da lista</button></span></li>`).join('')}</ul>`
        : '<div class="vazio">Nenhum professor cadastrado. Sem nomes aqui, o aluno precisa digitar o nome na hora do registro.</div>'}

      ${inativos.length ? `<section><details><summary>Fora da lista (${inativos.length})</summary><ul class="lista">${inativos.map((p) => `
        <li class="linha"><span class="muted">${esc(p.nome)}</span>
          <span class="barra"><button type="button" class="link" data-ativar="${esc(p.id)}">Voltar para a lista</button>
          <button type="button" class="link perigo" data-excluir="${esc(p.id)}">Excluir</button></span></li>`).join('')}</ul></details></section>` : ''}

      <p class="muted small" style="margin-top:28px">“Tirar da lista” esconde o nome do registro, mas mantém o histórico dele. Use quando um professor sair do laboratório.</p>
    </div>`;

    $('#novo-prof', main).addEventListener('submit', async (e) => {
      e.preventDefault();
      const nome = $('#nome-prof', main).value.trim();
      if (!nome) { toast('Digite o nome do professor.'); return; }
      if (professores.some((p) => p.nome.toLowerCase() === nome.toLowerCase())) { toast('Esse nome já está cadastrado.'); return; }
      await store.salvarProfessor({ nome, ativo: true });
      toast('Professor adicionado.');
      carregar();
    });

    $('#prof-raiz', main).addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-renomear], button[data-desativar], button[data-ativar], button[data-excluir]');
      if (!b) return;
      const id = b.dataset.renomear || b.dataset.desativar || b.dataset.ativar || b.dataset.excluir;
      const p = professores.find((x) => x.id === id);
      if (b.dataset.desativar) { await store.salvarProfessor({ ...p, ativo: false }); toast('Tirado da lista.'); }
      if (b.dataset.ativar) { await store.salvarProfessor({ ...p, ativo: true }); toast('De volta à lista.'); }
      if (b.dataset.excluir) {
        if (!(await confirmar(`Excluir "${p.nome}" do cadastro? Os registros antigos continuam com o nome.`, { ok: 'Excluir', perigo: true }))) return;
        await store.excluirProfessor(id); toast('Excluído.');
      }
      if (b.dataset.renomear) { renomear(p); return; }
      carregar();
    });
  }

  function renomear(p) {
    const { dlg, form, erro } = abrirDialogo({
      titulo: 'Mudar o nome', form: true,
      corpo: `<label>Nome<input name="nome" value="${esc(p.nome)}" maxlength="80"></label>
        <p class="muted small">Muda nas turmas e nas próximas aulas. Registros antigos continuam com o nome da época.</p>`,
      pe: '<button type="submit" class="prim">Salvar</button>',
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nome = form.nome.value.trim();
      if (!nome) { erro('Digite o nome.'); return; }
      try {
        const [turmas, aulas] = await Promise.all([store.listarTurmas(), store.listarAulas({ desde: hojeISO() })]);
        await store.salvarProfessor({ ...p, nome });
        // grava também o id: assim o vínculo não depende mais do nome escrito
        for (const t of turmas.filter((x) => ehDoProfessor(x, p))) await store.salvarTurma({ ...t, professor: nome, professorId: p.id });
        for (const a of aulas.filter((x) => ehDoProfessor(x, p))) await store.salvarAula({ ...a, professor: nome, professorId: p.id });
        dlg.close(); toast('Nome atualizado.'); carregar();
      } catch (err) { erro(err.message); }
    });
  }

  await carregar();
}
