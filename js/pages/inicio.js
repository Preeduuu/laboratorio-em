// ENTRADA: quem abre o site sem link de QR Code escolhe se é aluno ou professor.

import { $ } from '../ui/dom.js';
import { cena, cenaDaBancada } from '../ui/figuras.js';

export function render(main, store, param, { entrar }) {
  main.innerHTML = `
    <div class="parede">
      <h1>Bancada</h1>
      <p>O material do Laboratório de Eletricidade e Magnetismo: o que saiu, o que voltou e o que falta.</p>
      ${cenaDaBancada()}
    </div>
    <div class="entrada">
      <h2>Quem é você?</h2>
      <button type="button" id="aluno">${cena('celular')}<span><b>Sou aluno</b>Peguei, devolvi ou quebrei um material</span></button>
      <button type="button" id="professor">${cena('prancheta')}<span><b>Sou professor</b>Vou ver turmas, estoque e compras</span></button>
      <a href="#ajuda">Primeira vez? Veja como funciona</a>
    </div>`;
  $('#aluno', main).onclick = () => { location.hash = '#registrar'; };
  $('#professor', main).onclick = entrar;
}
