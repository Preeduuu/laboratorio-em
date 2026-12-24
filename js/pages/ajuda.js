// COMO FUNCIONA: mostra em vez de explicar.
//  - Aluno: três quadrinhos e um celular de treino; o que se toca nele muda o armário desenhado ao lado.
//  - Professor: a conta do material (bancadas × quantidade) e a lista do que já foi configurado.
// #ajuda abre a parte de quem está usando; #ajuda-aluno e #ajuda-professor escolhem uma.

import { $, $$ } from '../ui/dom.js';
import { icone } from '../ui/icones.js';
import { cena, desenhoDe, lampadaAcesa, lugarVazio } from '../ui/figuras.js';
import { contaDaPratica, ensaiar, INICIO, limiteDoEnsaio } from '../core/ensaio.js';

const multimetros = (n) => `${n} ${n === 1 ? 'multímetro' : 'multímetros'}`;
const repetir = (n, fn) => Array.from({ length: n }, fn).join('');
const perguntas = (lista) => `<section><h2>E se…</h2><dl class="perguntas">${lista.map(([p, r]) => `<div><dt>${p}</dt><dd>${r}</dd></div>`).join('')}</dl></section>`;

// ---------- aluno ----------

const ACOES = [
  { tipo: 'retirada', nome: 'Peguei', quantos: 'Quantos você pegou?', recado: (n) => `Um aluno pegou ${multimetros(n)}.` },
  { tipo: 'devolucao', nome: 'Devolvi', quantos: 'Quantos você devolveu?', recado: (n) => `Um aluno devolveu ${multimetros(n)}.` },
  { tipo: 'falta', nome: 'Faltou', quantos: 'Quantos faltaram?', recado: (n) => `${n === 1 ? 'Faltou' : 'Faltaram'} ${multimetros(n)} na aula. Entra na conta da compra.` },
  { tipo: 'avaria', nome: 'Quebrou', quantos: 'Quantos quebraram?', recado: (n) => `${n === 1 ? 'Quebrou' : 'Quebraram'} ${multimetros(n)}. Entra na conta da compra.` },
];

const paginaAluno = () => `
  <section><h2 class="oculto">Em três passos</h2>
    <ol class="quadrinhos">
      <li>${cena('celular')}<b>Aponte a câmera</b><span>Para a etiqueta da porta ou da gaveta. Não precisa de conta nem de instalar nada.</span></li>
      <li>${cena('retirada')}<b>Toque no que aconteceu</b><span>Pegou, devolveu, faltou ou quebrou. Depois, no material e em quantos.</span></li>
      <li>${desenhoDe('lâmpada', true)}<b>A lâmpada acendeu?</b><span>Está registrado. O professor já consegue ver.</span></li>
    </ol>
  </section>
  <section id="ensaio"><h2>Treine aqui</h2><p>Toque no celular e veja o que muda no laboratório. Nada disto é gravado.</p>
    <div class="ensaio"><div class="fone" id="fone"></div><div class="efeito" id="efeito" aria-live="polite"></div></div>
  </section>
  ${perguntas([
    ['Peguei várias coisas?', 'Em “Aulas”, abra a sua e toque em “Pegar o kit da bancada”. Uma pessoa registra por todos.'],
    ['Vou devolver tudo?', 'O celular lembra o que você pegou. Toque em “Devolver”, no começo da tela Registrar.'],
    ['Registrei errado?', 'Toque em “Errei, desfazer”. Vale por 2 minutos. Depois disso, avise o professor.'],
    ['Estou sem internet?', 'Registre do mesmo jeito. Fica guardado no celular e vai sozinho quando a internet voltar.'],
    ['O material não está na lista?', 'Toque em “Não achei o meu” e escreva o nome. O professor confere e coloca.'],
    ['Quebrou na minha mão?', 'Registre, com foto se puder. É assim que o laboratório sabe que precisa de outro.'],
  ])}
  <p><a class="btn prim" href="#registrar">Registrar de verdade</a></p>`;

/** O celular de treino: as mesmas perguntas do registro, com um material só. */
function ligarEnsaio(main) {
  const fone = $('#fone', main), efeito = $('#efeito', main);
  let estado = INICIO, recado = '';

  function mostrarEfeito() {
    efeito.innerHTML = `
      <div><h3>No armário: ${multimetros(estado.armario)}</h3>
        <div class="prateleira">${repetir(estado.armario, () => desenhoDe('multímetro', true))}${repetir(INICIO.armario - estado.armario, lugarVazio)}</div></div>
      <div class="recado"><h3>O professor vê</h3><p>${recado || '<span class="muted">Nada ainda.</span>'}</p>
        ${estado.comigo ? `<p class="muted">${multimetros(estado.comigo)} fora do armário.</p>` : ''}</div>`;
  }
  const focar = () => $('button', fone)?.focus({ preventScroll: true });
  function perguntarAcao() {
    fone.innerHTML = `<h3>O que aconteceu?</h3><div class="duas">${ACOES.map((a) => `<button type="button" data-tipo="${a.tipo}" ${limiteDoEnsaio(estado, a.tipo) ? '' : 'disabled'}>${cena(a.tipo)}${a.nome}</button>`).join('')}</div>`;
    $$('[data-tipo]', fone).forEach((b) => { b.onclick = () => { perguntarQuantos(ACOES.find((a) => a.tipo === b.dataset.tipo)); focar(); }; });
  }
  function perguntarQuantos(acao) {
    const max = limiteDoEnsaio(estado, acao.tipo);
    let n = 1;
    fone.innerHTML = `<h3>${acao.quantos}</h3><div>
      <div class="mini-qtd"><button type="button" data-soma="-1" aria-label="Diminuir">−</button><output>1</output><button type="button" data-soma="1" aria-label="Aumentar">+</button></div>
      <button type="button" class="prim" id="ensaio-ok">Pronto, registrar</button><button type="button" class="link" id="ensaio-volta">Voltar</button></div>`;
    const travar = () => { $('output', fone).textContent = n; $('[data-soma="-1"]', fone).disabled = n <= 1; $('[data-soma="1"]', fone).disabled = n >= max; };
    $$('[data-soma]', fone).forEach((b) => { b.onclick = () => { n += Number(b.dataset.soma); travar(); }; });
    $('#ensaio-volta', fone).onclick = () => { perguntarAcao(); focar(); };
    $('#ensaio-ok', fone).onclick = () => { estado = ensaiar(estado, acao.tipo, n); recado = acao.recado(n); mostrarEfeito(); mostrarPronto(); focar(); };
    travar();
  }
  function mostrarPronto() {
    fone.innerHTML = `<h3>Pronto!</h3><div>${lampadaAcesa()}<button type="button" class="prim" id="ensaio-outro">Registrar outro</button><button type="button" class="link" id="ensaio-zero">Começar de novo</button></div>`;
    $('#ensaio-outro', fone).onclick = () => { perguntarAcao(); focar(); };
    $('#ensaio-zero', fone).onclick = () => { estado = INICIO; recado = ''; mostrarEfeito(); perguntarAcao(); focar(); };
  }
  perguntarAcao();
  mostrarEfeito();
}

// ---------- professor ----------

const POR_BANCADA = 2, TEM = 8;

const paginaProfessor = (professor) => `
  <section id="conta"><h2>A conta que o sistema faz por você</h2>
    <p>Você diz o que uma bancada usa. Ele multiplica, compara com o armário e avisa o que comprar. Mude o número de bancadas:</p>
    <div class="conta-bancadas"><div class="mini-qtd"><button type="button" data-soma="-1" aria-label="Menos bancadas">−</button><output>4</output><button type="button" data-soma="1" aria-label="Mais bancadas">+</button></div>
      <span>bancadas, com ${POR_BANCADA} multímetros em cada uma</span></div>
    <div class="prateleira"></div><p class="resultado" aria-live="polite"></p>
  </section>
  <section><h2>Para começar</h2><p>${professor ? 'Nesta ordem. O que já está feito aparece marcado.' : 'O professor faz isto uma vez, nesta ordem.'}</p>
    <ol class="comecar" id="comecar"></ol>
  </section>
  <section><h2>No dia da aula</h2>
    <ol class="quadrinhos">
      <li>${cena('prancheta')}<b>Antes: separe</b><span>Na turma, toque em “Separar material”. A lista segue a ordem dos armários e pode ser impressa.</span></li>
      <li>${cena('celular')}<b>Durante: os alunos registram</b><span>Pelo QR Code. Você não precisa anotar nada.</span></li>
      <li>${cena('avaria')}<b>Depois: conte como foi</b><span>Diga só o que faltou ou quebrou. Isso já entra na lista de compra.</span></li>
    </ol>
  </section>
  ${perguntas([
    ['Não sei com quem está um material?', 'Em Estoque, toque em “Fora do armário”. Se já voltou e ninguém registrou, toque em “Voltou”.'],
    ['O número do estoque não bate?', 'Em Estoque, abra o menu ⋮ e escolha “Fazer contagem”. O sistema mostra a diferença e corrige.'],
    ['Um aluno registrou errado?', 'Em Reposição, abra “Registros” e toque em “Anular”. O estoque volta ao que era.'],
    ['A compra chegou?', 'Em Reposição, toque em “Chegou” e diga quantos. Eles somam no estoque.'],
    ['Preciso achar algo rápido?', 'Use “Procurar”. Vale nome, apelido e até palavra com erro de digitação.'],
    ['Duas aulas usam o mesmo material?', 'Se forem no mesmo horário, a lista de separação avisa quando não dá para as duas.'],
  ])}`;

function ligarConta(main) {
  const raiz = $('#conta', main);
  let n = 4;
  const mostrar = () => {
    const { precisa, falta } = contaDaPratica(n, POR_BANCADA, TEM);
    $('output', raiz).textContent = n;
    $('[data-soma="-1"]', raiz).disabled = n <= 1;
    $('[data-soma="1"]', raiz).disabled = n >= 8;
    $('.prateleira', raiz).innerHTML = repetir(Math.min(precisa, TEM), () => desenhoDe('multímetro', true)) + repetir(falta, lugarVazio);
    $('.resultado', raiz).innerHTML = `Precisa de ${precisa}, tem ${TEM}. ${falta ? `<b class="texto-alerta">Comprar ${falta}.</b>` : '<b class="st ok">Dá para a aula.</b>'}`;
  };
  $$('[data-soma]', raiz).forEach((b) => { b.onclick = () => { n += Number(b.dataset.soma); mostrar(); }; });
  mostrar();
}

/** Os passos de configuração, com o que já existe no banco. Sem acesso de professor, só os passos. */
async function listarComeco(main, store, professor) {
  const contar = async (fn) => { try { return (await fn()).length; } catch { return null; } };
  const [itens, praticas, turmas, aulas] = professor
    ? await Promise.all([contar(() => store.listarItens()), contar(() => store.listarExperimentos()), contar(() => store.listarTurmas()), contar(() => store.listarAulas())]) : [];
  const el = $('#comecar', main);
  if (!el) return; // a pessoa já saiu da tela
  const passo = (titulo, texto, rota, botao, n, um, varios) => `<li><div><b>${titulo}</b><p>${texto}</p>${n ? `<span class="st ok">Feito: ${n} ${n === 1 ? um : varios}</span>` : ''}</div>${professor ? `<a class="btn" href="#${rota}">${botao}</a>` : ''}</li>`;
  el.innerHTML = [
    passo('Cadastre o material', 'Por planilha ou um a um. A foto e os detalhes podem ficar para depois.', 'itens', 'Abrir estoque', itens, 'material', 'materiais'),
    passo('Monte as práticas', 'O que uma bancada usa em cada experimento.', 'experimentos', 'Abrir práticas', praticas, 'prática', 'práticas'),
    passo('Crie as turmas', 'Cada turma junta as suas práticas.', 'turmas', 'Abrir turmas', turmas, 'turma', 'turmas'),
    passo('Marque as aulas', 'Se faltar material, o aviso aparece em Turmas.', 'aulas', 'Abrir agenda', aulas, 'aula', 'aulas'),
    passo('Cole as etiquetas', 'Uma na porta e uma em cada gaveta.', 'qr', 'Abrir etiquetas'),
  ].join('');
}

// ---------- tela ----------

export function render(main, store, param) {
  const professor = store.podeEditar();
  let quem = ['aluno', 'professor'].includes(param) ? param : professor ? 'professor' : 'aluno';

  const desenhar = () => {
    const aluno = quem === 'aluno';
    main.innerHTML = `<div class="ajuda">
      <h1 tabindex="-1">Como funciona</h1>
      <div class="alternar" role="group" aria-label="Explicação para">
        <button type="button" data-quem="aluno" aria-pressed="${aluno}">Para o aluno</button>
        <button type="button" data-quem="professor" aria-pressed="${!aluno}">Para o professor</button>
      </div>
      ${aluno ? paginaAluno() : paginaProfessor(professor)}
      <section><button type="button" data-tema>${icone('tema')}Mudar para claro ou escuro</button></section>
    </div>`;
    if (aluno) ligarEnsaio(main);
    else { ligarConta(main); listarComeco(main, store, professor); }
    $$('[data-quem]', main).forEach((b) => { b.onclick = () => { quem = b.dataset.quem; desenhar(); $('[aria-pressed=true]', main).focus(); }; });
  };
  desenhar();
}
