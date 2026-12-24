// ENTRADA: quem abre o site sem link de QR Code escolhe se é aluno ou professor.

import { $ } from '../ui/dom.js';
import { icone } from '../ui/icones.js';

export function render(main, store, param, { entrar }) {
  main.innerHTML = `
    <div class="inicio">
      <h1>Quem é você?</h1>
      <p>A Bancada cuida do material do Laboratório de Eletricidade e Magnetismo.</p>
      <div class="acoes-grandes">
        <button type="button" class="acao-grande retirada" id="aluno">${icone('professores')}<b>Aluno</b><span>Peguei, devolvi ou quebrou</span></button>
        <button type="button" class="acao-grande falta" id="professor">${icone('turmas')}<b>Professor</b><span>Turmas, estoque e compras</span></button>
      </div>
      <a class="btn grande" href="#ajuda">Primeira vez? Veja como funciona</a>
    </div>`;
  $('#aluno', main).onclick = () => { location.hash = '#registrar'; };
  $('#professor', main).onclick = entrar;
}
