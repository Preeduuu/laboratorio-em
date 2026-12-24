// COMO FUNCIONA: explicação curta para aluno e professor, com atalho para cada passo.
// #ajuda abre a parte de quem está usando; #ajuda-aluno e #ajuda-professor escolhem uma.

import { $ } from '../ui/dom.js';
import { icone } from '../ui/icones.js';

const ALUNO = {
  passos: [
    ['Leia o QR Code', 'Aponte a câmera do celular para a etiqueta da porta ou da gaveta. Não precisa de conta nem de instalar nada.'],
    ['Diga o que aconteceu', 'Peguei, Devolvi, Faltou ou Quebrou. Depois toque no material e diga quantos.'],
    ['Pronto, a lâmpada acende', 'O estoque muda na hora e o professor já fica sabendo.'],
  ],
  duvidas: [
    ['Peguei várias coisas. Registro uma por uma?', 'Não. Abra a sua aula em “Aulas” e toque em “Pegar o kit da bancada”. Uma pessoa por bancada registra tudo de uma vez.'],
    ['Como devolvo?', 'O celular lembra o que você pegou. Na tela Registrar, toque em “Devolver”, ao lado do aviso do que está com você.'],
    ['Quebrou. E agora?', 'Registre em “Quebrou”, com foto se puder. É assim que o professor sabe que precisa comprar outro.'],
    ['Registrei errado.', 'Toque em “Errei, desfazer”. O botão fica na tela por 2 minutos. Depois disso, avise o professor.'],
    ['Estou sem internet.', 'Registre do mesmo jeito. Fica guardado no celular e é enviado sozinho quando a internet voltar.'],
    ['Não achei o material na lista.', 'Toque em “Não achei o meu” e escreva o nome. O professor confere e coloca na lista.'],
  ],
};
const PROFESSOR = {
  passos: [
    ['Cadastre o que o laboratório tem', 'Importe uma planilha ou cadastre pela tela, com foto. Só nome e quantidade são obrigatórios.', '#itens', 'Abrir estoque'],
    ['Diga o que cada prática usa', 'Informe o material de uma bancada. O sistema multiplica pelas bancadas e confere o estoque.', '#experimentos', 'Abrir práticas'],
    ['Crie a turma e marque as aulas', 'Se faltar material para uma aula, o aviso aparece no topo de Turmas.', '#turmas', 'Abrir turmas'],
    ['Cole os QR Codes', 'Um na porta e um em cada gaveta. É por eles que os alunos registram.', '#qr', 'Abrir etiquetas'],
    ['Compre o que falta', 'A lista de compra se monta sozinha, na ordem de urgência. Quando chegar, toque em “Chegou”.', '#reposicao', 'Abrir reposição'],
  ],
  duvidas: [
    ['O que faço antes da aula?', 'Abra a turma e toque em “Separar material”. A lista vem na ordem dos armários e pode ser impressa.'],
    ['E depois da aula?', 'Toque em “Contar como foi” e diga o que faltou ou quebrou. O que deu certo fica em branco.'],
    ['Quem está com o material?', 'Em Estoque, toque em “Fora do armário”. Se já voltou e ninguém registrou, toque em “Voltou”.'],
    ['O número do estoque não bate.', 'Em Estoque, abra o menu ⋮ e escolha “Fazer contagem”. O sistema mostra a diferença e corrige.'],
    ['Um aluno registrou errado.', 'Em Reposição, abra “Registros” e toque em “Anular”. O estoque volta ao que era.'],
    ['Como acho uma coisa rápido?', 'Use a lupa. Ela procura material, turma e prática de uma vez, mesmo com erro de digitação.'],
  ],
};

export function render(main, store, param) {
  const professor = store.podeEditar();
  let quem = ['aluno', 'professor'].includes(param) ? param : professor ? 'professor' : 'aluno';

  const desenhar = () => {
    const { passos, duvidas } = quem === 'aluno' ? ALUNO : PROFESSOR;
    main.innerHTML = `<div class="ajuda">
      <h1 tabindex="-1">Como funciona</h1>
      <div class="alternar" role="group" aria-label="Explicação para">
        <button type="button" data-quem="aluno" aria-pressed="${quem === 'aluno'}">Para o aluno</button>
        <button type="button" data-quem="professor" aria-pressed="${quem === 'professor'}">Para o professor</button>
      </div>
      <ol class="passos">${passos.map(([titulo, texto, link, botao]) => `<li><div><b>${titulo}</b><p>${texto}</p></div>${link && professor ? `<a class="btn" href="${link}">${botao}</a>` : ''}</li>`).join('')}</ol>
      <section><h2>Dúvidas comuns</h2>
        ${duvidas.map(([p, resp]) => `<details><summary>${p}</summary><p>${resp}</p></details>`).join('')}
      </section>
      <div class="barra">
        ${professor ? '<a class="btn prim" href="#turmas">Ir para as turmas</a>' : `<a class="btn prim" href="${quem === 'aluno' ? '#registrar' : '#inicio'}">${quem === 'aluno' ? 'Registrar agora' : 'Voltar ao começo'}</a>`}
        <button type="button" data-tema>${icone('lampada')}Mudar para claro ou escuro</button>
      </div>
    </div>`;
    main.querySelectorAll('[data-quem]').forEach((b) => { b.onclick = () => { quem = b.dataset.quem; desenhar(); $('[aria-pressed=true]', main).focus(); }; });
  };
  desenhar();
}
