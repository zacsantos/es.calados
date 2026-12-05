# es.calados

[Português](#portugues) · [Español](#espanol) · [English](#english)

<a id="portugues"></a>
## Português

Aplicação local para criar escalas mensais, associar pessoas a cargos e visualizar as atribuições em grafo ou planilha. Os dados da primeira versão ficam no IndexedDB do navegador; criar, editar, consultar e exportar escalas não depende da API.

### Requisitos

- Node.js 20 ou mais recente
- npm 10 ou mais recente

### Desenvolvimento

```sh
npm install
npm run dev
```

O frontend fica em `http://localhost:5173`. Para iniciar a API opcional em outro terminal:

```sh
npm run dev:api
```

A API escuta em `http://localhost:3001` e responde em `GET /health`. Defina `PORT` no ambiente para escolher outra porta. O frontend não chama a API.

### Build e tipos

```sh
npm run typecheck
npm run build
```

### Dados locais

Cada navegador guarda suas próprias escalas. Limpar os dados do site remove as escalas e os rascunhos deste dispositivo. Exporte PNG, PDF ou Excel para compartilhar resultados; a primeira versão ainda não oferece backup e restauração da escala completa nem sincronização entre dispositivos.

### Uso offline

Na versão publicada, abra o site uma vez com conexão para que o navegador salve a interface. Depois disso, você pode reabrir o site sem internet e continuar criando, editando e exportando escalas neste dispositivo. Os dados continuam no IndexedDB; o cache da interface não é um backup das escalas. O modo offline requer HTTPS (ou `localhost`) e depende de o navegador não limpar os dados do site.

Cada build recebe um identificador de data e hora, mesmo quando o código não muda. Quando uma nova build for publicada, o navegador baixa os arquivos em segundo plano e mostra uma barra de atualização. O site verifica novas versões ao voltar para a aba ou recuperar a conexão e, enquanto ela estiver aberta, a cada hora. Clique em **Atualizar agora** para concluir a troca do cache e recarregar a página. Se houver uma gravação local pendente ou com erro, a atualização aguarda para proteger os dados.

### Estrutura

- `packages/domain`: entidades, datas locais, validações e regras de integridade.
- `apps/web`: interface React, controlador de tela, repositório IndexedDB e exportações locais.
- `apps/api`: servidor TypeScript opcional com rota de saúde e tratamento básico de erros.

<a id="espanol"></a>
## Español

Aplicación local para crear calendarios mensuales de turnos, asignar personas a cargos y visualizar las asignaciones en un grafo o una hoja de cálculo. Los datos de la primera versión se guardan en IndexedDB en el navegador; crear, editar, consultar y exportar los calendarios no depende de la API.

### Requisitos

- Node.js 20 o posterior
- npm 10 o posterior

### Desarrollo

```sh
npm install
npm run dev
```

El frontend está disponible en `http://localhost:5173`. Para iniciar la API opcional, abre otra terminal y ejecuta:

```sh
npm run dev:api
```

La API escucha en `http://localhost:3001` y responde en `GET /health`. Define `PORT` en el entorno para elegir otro puerto. El frontend no utiliza la API.

### Compilación y tipos

```sh
npm run typecheck
npm run build
```

### Datos locales

Cada navegador guarda sus propios calendarios. Si borras los datos del sitio, se eliminan los calendarios y borradores de este dispositivo. Puedes exportar PNG, PDF o Excel para compartir los resultados; la primera versión todavía no permite hacer copias de seguridad y restaurar calendarios completos ni sincronizar datos entre dispositivos.

### Uso sin conexión

En la versión publicada, abre el sitio una vez con conexión para que el navegador guarde la interfaz. Después podrás volver a abrirlo sin conexión y seguir creando, editando y exportando calendarios en este dispositivo. Los datos permanecen en IndexedDB; la caché de la interfaz no es una copia de seguridad de los calendarios. El modo sin conexión requiere HTTPS (o `localhost`) y depende de que el navegador no borre los datos del sitio.

Cada compilación recibe un identificador de fecha y hora, aunque el código no cambie. Cuando se publique una nueva versión, el navegador descargará los archivos en segundo plano y mostrará una barra de actualización. El sitio buscará nuevas versiones al volver a la pestaña o recuperar la conexión y, mientras permanezca abierto, cada hora. Haz clic en **Atualizar agora** para completar la actualización de la caché y recargar la página. Si hay una escritura local pendiente o con errores, la actualización esperará para proteger los datos.

### Estructura

- `packages/domain`: entidades, fechas locales, validaciones y reglas de integridad.
- `apps/web`: interfaz React, controlador de pantalla, repositorio IndexedDB y exportaciones locales.
- `apps/api`: servidor TypeScript opcional con una ruta de estado y manejo básico de errores.

<a id="english"></a>
## English

Local application for creating monthly schedules, assigning people to roles, and viewing assignments as a graph or spreadsheet. In the first version, data is stored in the browser's IndexedDB; creating, editing, viewing, and exporting schedules does not depend on the API.

### Requirements

- Node.js 20 or newer
- npm 10 or newer

### Development

```sh
npm install
npm run dev
```

The frontend runs at `http://localhost:5173`. To start the optional API, run this in another terminal:

```sh
npm run dev:api
```

The API listens at `http://localhost:3001` and responds to `GET /health`. Set the `PORT` environment variable to use another port. The frontend does not call the API.

### Build and type checking

```sh
npm run typecheck
npm run build
```

### Local data

Each browser stores its own schedules. Clearing the site's data removes the schedules and drafts on that device. Export PNG, PDF, or Excel files to share results; the first version does not yet support backing up and restoring a complete schedule or syncing between devices.

### Offline use

On the published site, open the app once while connected so the browser can cache the interface. After that, you can reopen it offline and continue creating, editing, and exporting schedules on that device. Data remains in IndexedDB; the interface cache is not a backup of your schedules. Offline mode requires HTTPS (or `localhost`) and depends on the browser retaining the site's data.

Each build gets a date and time identifier, even when the code has not changed. When a new build is published, the browser downloads its files in the background and displays an update banner. The site checks for new versions when you return to the tab or reconnect and, while the tab remains open, every hour. Click **Atualizar agora** to finish switching the cache and reload the page. If a local write is pending or has failed, the update waits to protect the data.

### Structure

- `packages/domain`: entities, local dates, validations, and integrity rules.
- `apps/web`: React interface, screen controller, IndexedDB repository, and local exports.
- `apps/api`: optional TypeScript server with a health endpoint and basic error handling.
