// Lista de registros vindos do QR, usada na tela de turmas e dentro de cada turma.

import { esc, toast } from './dom.js';
import { abrirDialogo } from './dialogos.js';
import { TIPOS } from '../core/stock.js';
import { ehOcorrencia } from '../core/turmas.js';
import { fmtData } from '../core/dates.js';

/** `exps` e `turmas` = Map por id. Registro antigo, sem turma, diz isso em vez de esconder. */
export function listaRegistros(movs, { exps, turmas = null }) {
  return `<ul class="lista registros">${movs.map((m) => {
    const contexto = [turmas ? turmas.get(m.turmaId)?.nome || 'Sem turma informada' : '', exps.get(m.experimentoId)?.nome].filter(Boolean);
    return `<li>
      <span class="tag ${ehOcorrencia(m) ? 'alta' : ''}">${esc(TIPOS[m.tipo]?.label || m.tipo)}</span>
      <div><b>${m.qtd} × ${esc(m.itemNome || m.itemId)}</b>
        ${contexto.length ? `<p class="muted small">${contexto.map(esc).join(', ')}</p>` : ''}
        ${m.obs ? `<p class="small">${esc(m.obs)}</p>` : ''}</div>
      <div class="lado"><span class="muted small num">${fmtData(m.data).slice(0, 5)}</span>
        ${m.temFoto ? `<button type="button" class="link" data-ver-foto="${esc(m.id)}">Ver foto</button>` : ''}</div>
    </li>`;
  }).join('')}</ul>`;
}

export function ligarFotosDeRegistro(raiz, store) {
  raiz.addEventListener('click', async (e) => {
    const id = e.target.closest('[data-ver-foto]')?.dataset.verFoto;
    if (!id) return;
    const url = await store.obterFoto(`mov_${id}`).catch(() => null);
    if (!url) { toast('A foto deste registro não foi salva.'); return; }
    abrirDialogo({ titulo: 'Foto do registro', corpo: `<img src="${esc(url)}" alt="Foto enviada no registro" style="max-width:100%;border-radius:8px">` });
  });
}
