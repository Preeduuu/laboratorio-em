# Bancada

**Laboratório de Eletricidade e Magnetismo, IFMA.** Controle de estoque e de aulas práticas do laboratório de Física. Funciona no navegador do celular e do computador, sem instalar nada.

**Aluno:** lê o QR Code e responde a três perguntas: o que aconteceu, com qual material, quantos. Não precisa de conta.

**Professor:** vê as turmas, o material de cada prática, o que falta e o que comprar.

## O que tem

| Tela | Para quê |
|---|---|
| Como funciona | Passo a passo para aluno e professor, com as dúvidas comuns |
| Registrar | Peguei, devolvi, faltou, quebrou. Kit da bancada de uma vez, devolução em um toque, leitor de etiqueta. Guarda no celular se faltar internet |
| Procurar | Lupa ou tecla `/`: materiais, turmas, práticas e telas. Aceita apelido e erro de digitação |
| Turmas | Práticas de cada turma, material conferido com o estoque, próxima aula, registros dos alunos |
| Práticas e Agenda | Passo a passo, material por bancada, separação antes da aula com aviso de material disputado, "como foi" depois |
| Estoque | O que está acabando, quem está com o quê, cadastro com foto, mínimo, histórico, compras, importação de planilha, contagem do armário |
| Reposição | Lista de compra por prioridade, com o motivo de cada item, botão "Chegou" para dar entrada, e relatório. Material emprestado há até 30 dias não vira compra |
| Etiquetas QR | Uma para a porta, outras para gavetas e armários |

Tudo é calculado por regras fixas. Não há inteligência artificial em execução.

## Rodar no computador

Precisa só do [Node.js](https://nodejs.org). Não há dependências para instalar.

```powershell
npm start
```

Abra `http://localhost:5173`. Para rodar os testes:

```powershell
npm test
```

## Modo de teste

O site está em **modo de teste**: na entrada, **Professor** abre direto, sem login. Os dados são de exemplo e ficam só no navegador de quem abriu; o banco real não é lido nem alterado.

| Endereço | O que abre |
|---|---|
| https://preeduuu.github.io/laboratorio-em/ | teste, enquanto `SITE_EM_TESTE` for `true` em [`js/config/app-config.js`](js/config/app-config.js) |
| `...?real` | sempre o banco real, com login do professor |
| `...?teste` | sempre os dados de exemplo |

Para começar a usar de verdade, troque `SITE_EM_TESTE` por `false` e aumente `VERSAO` em `sw.js`.

## Ligar ao Firebase

Sem configuração, o app abre em **modo demonstração**: dados de exemplo, salvos só no navegador de quem abriu.

1. No [console do Firebase](https://console.firebase.google.com), abra ou crie o projeto e ative o **Firestore**.
2. Em Authentication, ative os provedores **Anônimo** (alunos) e **Google** (professores).
3. Em Authentication, Configurações, Domínios autorizados, adicione o domínio do site (`usuario.github.io`).
4. Em Firestore, Regras, cole o conteúdo de [`firestore.rules`](firestore.rules), teste no simulador e publique. **Faça isso antes do passo 5.**
5. Em Configurações do projeto, Seus apps, copie o `firebaseConfig` para [`js/config/firebase-config.js`](js/config/firebase-config.js).
6. Entre no site como professor uma vez. Copie seu UID em Authentication, Usuários, e crie no Firestore o documento `admins/{seu UID}`, que pode ficar vazio. É isso que dá permissão de editar.

O `firebaseConfig` pode ficar público: ele só identifica o projeto. Quem protege os dados são as regras. Nunca publique uma chave de conta de serviço.

Já tem dados de uma versão anterior? Leia [`docs/MIGRACAO.md`](docs/MIGRACAO.md).

## Banco de dados

| Coleção | Guarda | Quem escreve |
|---|---|---|
| `items` | Material, quantidade, mínimo, local | Professor. O aluno só muda a quantidade, junto com um registro |
| `movimentos` | Cada registro. Nunca é apagado, só anulado | Aluno e professor |
| `turmas`, `aulas`, `experimentos`, `professores` | Organização das aulas | Professor |
| `pedidosItem` | Material que o aluno não achou na lista | Aluno cria, professor decide |
| `contagens` | Resultado de cada contagem do armário | Professor |
| `fotos` | Fotos comprimidas | Aluno envia, professor gerencia |
| `admins` | Quem é professor | Só pelo console |

## Código

```
js/core    regras de estoque, turmas e relatórios (sem tela e sem banco, com testes)
js/data    acesso aos dados: Firebase ou demonstração, com a mesma interface
js/pages   uma tela por arquivo
js/ui      peças de interface e desenhos
```

Ao publicar uma mudança, troque `VERSAO` em `sw.js`, para os celulares baixarem os arquivos novos.
