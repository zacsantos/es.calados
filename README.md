# es.calados

Aplicação local para criar escalas mensais, associar pessoas a cargos e visualizar as atribuições em grafo ou planilha. Os dados da primeira versão ficam no IndexedDB do navegador; criar, editar, consultar e exportar escalas não depende da API.

## Requisitos

- Node.js 20 ou mais recente
- npm 10 ou mais recente

## Desenvolvimento

```sh
npm install
npm run dev
```

O frontend fica em `http://localhost:5173`. Para iniciar a API opcional em outro terminal:

```sh
npm run dev:api
```

A API escuta em `http://localhost:3001` e responde em `GET /health`. Defina `PORT` no ambiente para escolher outra porta. O frontend não chama a API.

## Build e tipos

```sh
npm run typecheck
npm run build
```

## Dados locais

Cada navegador guarda suas próprias escalas. Limpar os dados do site remove as escalas e os rascunhos deste dispositivo. Exporte PNG, PDF ou Excel para compartilhar resultados; a primeira versão ainda não oferece backup e restauração da escala completa nem sincronização entre dispositivos.

## Uso offline

Na versão publicada, abra o site uma vez com conexão para que o navegador salve a interface. Depois disso, você pode reabrir o site sem internet e continuar criando, editando e exportando escalas neste dispositivo. Os dados continuam no IndexedDB; o cache da interface não é um backup das escalas. O modo offline requer HTTPS (ou `localhost`) e depende de o navegador não limpar os dados do site.

Cada build recebe um identificador de data e hora, mesmo quando o código não muda. Quando uma nova build for publicada, o navegador baixa os arquivos em segundo plano e mostra uma barra de atualização. O site verifica novas versões ao voltar para a aba ou recuperar a conexão e, enquanto ela estiver aberta, a cada hora. Clique em **Atualizar agora** para concluir a troca do cache e recarregar a página. Se houver uma gravação local pendente ou com erro, a atualização aguarda para proteger os dados.

## Estrutura

- `packages/domain`: entidades, datas locais, validações e regras de integridade.
- `apps/web`: interface React, controlador de tela, repositório IndexedDB e exportações locais.
- `apps/api`: servidor TypeScript opcional com rota de saúde e tratamento básico de erros.
