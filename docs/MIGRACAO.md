# Atualização para a visão por turmas

## O que muda no Firebase

Só uma coleção nova. Nenhuma coleção existente é renomeada ou apagada.

| Coleção | Mudança |
|---|---|
| `turmas` (nova) | `nome`, `disciplina`, `codigo`, `periodo`, `professorId`, `professor`, `experimentoIds[]`, `ativa` |
| `aulas` | ganha `turmaId` e `professorId` (opcionais); `turma` e `professor` em texto continuam |
| `movimentos`, `pedidosItem` | ganham `professorId`, `turmaId`, `experimentoId`, `aulaId` (opcionais) |
| `items`, `experimentos`, `professores`, `contagens`, `fotos`, `admins` | iguais |

Registros antigos não são reescritos. Eles aparecem no painel do professor pelo nome.

## O que muda nos arquivos

| Arquivo | Papel |
|---|---|
| `js/core/turmas.js` (novo) | Regras: material por turma, contexto do QR, plano de migração |
| `js/pages/turmas.js`, `turma.js`, `reposicao.js` (novos) | Tela principal, tela de uma turma, lista de compra |
| `js/ui/dialogos.js`, `registros.js` (novos) | Diálogos e lista de registros usados por várias telas |
| `js/core/stock.js`, `relatorio.js` | A demanda vem dos roteiros das turmas ativas |
| `js/data/*-store.js` | Lê e grava turmas; aplica a migração |
| `js/pages/registrar.js` | Uma pergunta por tela; a aula do dia já vem marcada em "Qual aula?" com a aula do dia |
| `js/pages/painel.js` | Só redireciona para Turmas (celulares com a versão antiga) |
| `firestore.rules` | Reescrito: aceita registro com e sem os campos novos; recusa quantidade negativa ou quebrada, também do professor |
| `firestore.indexes.json` (novo) | Tira o índice do texto das fotos: grava mais rápido e ocupa menos espaço |

## Ordem para atualizar sem parar o QR

1. **Backup.** No sistema atual, menu ⋮, "Baixar backup". As fotos não vão no arquivo.
2. **Regras primeiro.** Compare `firestore.rules` com as regras publicadas hoje, teste-as (veja abaixo) e publique. Elas aceitam os celulares que ainda estão na versão antiga.
3. **Configuração.** Preencha `js/config/firebase-config.js` com os dados do seu projeto. O arquivo vem com `null`, que é o modo demonstração. Se o seu repositório já tem esse arquivo preenchido, mantenha o seu.
4. **Site.** Envie os arquivos para o GitHub Pages **no mesmo endereço**. Os QRs impressos apontam para ele.
5. **Turmas.** Entre como professor e toque em "Organizar em turmas". O botão aparece se houver aulas com turma escrita e sem vínculo.
6. **Confira.** Leia um QR impresso, registre uma falta e veja se ela aparece na turma. Depois, use "Desfazer".

## Pontos de atenção

- **Endereços dos QRs.** `#registrar` e `#registrar-<id do item>` continuam iguais. Não mude o nome do repositório nem os ids dos itens.
- **Regras fora de ordem.** Se o site subir antes das regras, o registro do aluno entra sem a turma, em vez de falhar. As turmas só gravam depois das regras.
- **Celular com versão guardada.** A versão nova vale na abertura seguinte. A cada publicação, mude `VERSAO` em `sw.js`.
- **Nomes de turma.** A migração junta nomes iguais sem diferenciar acento, maiúscula ou pontuação. "Física III T01" e "Fis 3 T01" viram duas turmas: corrija na aula e arquive a que sobrar.
- **Turma com dois professores.** Fica com o professor da primeira aula encontrada. Confira em "Editar turma".
- **Reposição.** Depois da primeira turma criada, só contam práticas de turmas ativas. Prática sem turma deixa de gerar compra.
- **Rodar de novo.** Repetir a migração não duplica turmas.
- **Dados de teste.** Não misture com os reais. Use outro projeto Firebase para testar. "Começar vazio" apaga apenas a demonstração deste navegador.
- **Voltar atrás.** O site antigo ignora os campos novos. Republicar a versão anterior funciona sem mexer no banco.

## Testar

```powershell
npm test
```

```powershell
npm start
```

O segundo comando abre o app em `http://localhost:5173`.

As regras do Firestore foram testadas em 22/12/2026 no projeto `laboratorio-em`, com gravações reais de contas de teste (41 casos, todos com o resultado esperado). Ao mudar as regras, repita pelo menos estes casos:

| Situação | Esperado |
|---|---|
| Aluno retira 2 de um item com 5 | aceita, saldo 3 |
| Aluno muda a quantidade sem criar registro | recusa |
| Registro sem `turmaId` (versão antiga) | aceita |
| Aluno desfaz o próprio registro em até 2 minutos | aceita, saldo volta |
| Aluno desfaz o registro de outra pessoa | recusa |
| Aluno cria ou edita turma | recusa |
