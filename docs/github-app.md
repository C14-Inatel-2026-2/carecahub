# GitHub App institucional

A instituição mantém um GitHub App privado na organização que hospeda os
repositórios acadêmicos. A instalação dá ao CarecaHub acesso de leitura aos
repositórios selecionados. Os alunos autorizam o mesmo App para confirmar a
identidade do GitHub a partir de uma sessão do CarecaHub.

Para autorizar o App privado, cada aluno participante precisa ser membro da
organização proprietária no GitHub e já ter aceitado o convite de adesão.
Ter acesso a um repositório apenas como colaborador externo não dá permissão
para autorizar o App. [Visibilidade de GitHub Apps](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/making-a-github-app-public-or-private) ·
[Colaboradores externos](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-outside-collaborators/adding-outside-collaborators-to-repositories-in-your-organization)

## 1. Registrar o App na organização

1. Como proprietário da organização, abra **Settings** → **Developer settings**
   → **GitHub Apps** → **New GitHub App** nas configurações da organização.
2. Escolha um nome para o App e informe a URL pública da interface do CarecaHub
   em **Homepage URL**.
3. Em **Callback URL**, informe `${API_URL}/auth/github/callback`. Use a URL
   pública HTTPS da API, sem barra final, no lugar de `${API_URL}`. Por exemplo,
   `https://api.example.com/auth/github/callback`. Deixe **Request user
   authorization (OAuth) during installation** desmarcado e **Setup URL** em
   branco. O aluno inicia a autorização pelo CarecaHub.
4. Em **Webhook**, marque **Active**, informe
   `${API_URL}/github/webhooks` (por exemplo,
   `https://api.example.com/github/webhooks`) e gere um valor aleatório para
   **Webhook secret**. Guarde esse valor no gerenciador de segredos da API.
5. Em **Repository permissions**, conceda acesso **Read-only** a **Contents**
   e **Pull requests**. Mantenha **Metadata** com a permissão padrão de
   leitura. Deixe as demais permissões de repositório, organização e conta
   sem acesso.
6. Em **Subscribe to events**, marque **Push** (`push`) e **Pull request**
   (`pull_request`). O GitHub envia `installation` e
   `installation_repositories` automaticamente.
7. Em **Where can this GitHub App be installed?**, escolha **Only on this
   account** e clique em **Create GitHub App**.

[Registro de GitHub Apps](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app) ·
[Eventos de webhook](https://docs.github.com/en/webhooks/webhook-events-and-payloads)

## 2. Gerar as credenciais e instalar

1. Nas configurações do App, copie o **App ID** e o **Client ID**. Gere um
   segredo de cliente em **Client secrets** e baixe uma chave privada RSA
   em formato PEM em **Credentials** → **Key pairs**.
2. Abra **Install App**, selecione a organização institucional e escolha
   **Only select repositories**. Selecione somente os repositórios usados
   pelos projetos acadêmicos e confirme a instalação.
3. Nas configurações da organização, abra a configuração do App instalado.
   O **Installation ID** é o número no final da URL
   `https://github.com/organizations/ORGANIZACAO/settings/installations/ID`.
   Copie esse número para `GITHUB_APP_INSTALLATION_ID`.

[Instalação com repositórios selecionados](https://docs.github.com/en/apps/creating-github-apps/writing-code-for-a-github-app/building-a-github-app-that-responds-to-webhook-events#install-your-app) ·
[Chaves privadas de GitHub Apps](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/managing-private-keys-for-github-apps)

## 3. Configurar e publicar a API

Preencha as variáveis no serviço da API. Os valores entre ângulos identificam
o que deve ser obtido nas etapas anteriores.

| Variável | Valor |
| --- | --- |
| `ENV_SCOPE` | `production` no ambiente de produção |
| `API_URL` | URL pública HTTPS da API, como `https://api.example.com` |
| `WEB_URL` | URL pública HTTPS da interface, como `https://app.example.com` |
| `GITHUB_APP_ENABLED` | `true` em produção |
| `GITHUB_APP_ID` | `<APP_ID>`, ID numérico do App |
| `GITHUB_APP_CLIENT_ID` | `<CLIENT_ID>` do App |
| `GITHUB_APP_CLIENT_SECRET` | `<CLIENT_SECRET>` gerado no GitHub |
| `GITHUB_APP_PRIVATE_KEY` | `<PRIVATE_KEY_PEM>`, conteúdo integral do PEM, com quebras de linha reais ou representadas por `\n` |
| `GITHUB_APP_WEBHOOK_SECRET` | `<WEBHOOK_SECRET>`, o mesmo valor salvo no webhook do App |
| `GITHUB_APP_INSTALLATION_ID` | `<INSTALLATION_ID>`, ID numérico da instalação |
| `GITHUB_APP_CALLBACK_URL` | `${API_URL}/auth/github/callback`, exatamente como registrado no GitHub |

`GITHUB_BASE_URL` e `GITHUB_TIMEOUT` são opcionais e têm como valores padrão
`https://api.github.com` e `5000` milissegundos, respectivamente.

Com `ENV_SCOPE=production`, a API encerra a inicialização se o App estiver
desativado ou se a configuração exigida estiver ausente ou for inválida. A
validação de inicialização confere a configuração local, incluindo se a chave
PEM consegue assinar com RSA de pelo menos 2048 bits e se o callback HTTPS corresponde à URL da API. A comunicação com o GitHub é verificada quando a
integração é usada. Nos escopos `local` e `test`, mantenha
`GITHUB_APP_ENABLED=false` e deixe as sete variáveis do App sem definir.

Nos hosts Render separados do README, o cookie de sessão de produção usa
`SameSite=Strict`. Publique as requisições autenticadas da interface pela sua
própria origem. Por exemplo, configure `VITE_API_URL=/api` no build da
interface e encaminhe `/api/*` à API por proxy HTTPS, preservando método,
corpo e `Set-Cookie`. Configure `DOMAIN_URL` da API com a origem da
interface para esse proxy. Mantenha `API_URL` e o callback no host público
da API. O ticket de vínculo atravessa os hosts sem enviar o cookie de
sessão para o GitHub.

Aplique as migrações com `pnpm db:m` no diretório `api/` antes de publicar a
nova versão. Mantenha a chave privada e os segredos no ambiente da API.

Como a instalação é criada antes de a API receber a configuração de produção,
após publicar abra as configurações do App em **Advanced** → **Recent
deliveries** e reentregue o webhook `installation` com a ação `created`. O
GitHub mantém entregas para reentrega por três dias e não reenvia falhas
automaticamente. Se essa entrega já não estiver disponível, reinstale o App
como operação de manutenção, selecionando novamente os mesmos repositórios.
Atualize `GITHUB_APP_INSTALLATION_ID` com o novo identificador, publique a
API e confirme o estado **Ativa** antes de sincronizar. [Reentregar webhooks de GitHub
Apps](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/redelivering-webhooks)

## 4. Validar e sincronizar

1. Entre no CarecaHub como administrador, professor ou monitor. No menu
   lateral, abra **Integração GitHub**. **Instalação** indica se a integração
   está configurada na API. Após a primeira entrega de ciclo de vida da
   instalação configurada, o painel exibe **Ativa**, **Suspensa**, **Removida**
   ou **Restabelecida**. Até lá, exibe **Aguardando confirmação**.
   **Última entrega** indica quando a API recebeu o webhook mais recente.
   A sincronização em lote só fica disponível nos estados **Ativa** e
   **Restabelecida**.
2. Clique em **Sincronizar repositórios**. A operação verifica em lote os
   repositórios ativos dos projetos ativos, inclusive os já integrados, e
   mostra o resultado por repositório. Para **Fora da instalação**, confira a
   URL cadastrada e a seleção de repositórios no GitHub. Para
   **Erro na sincronização**, confira a configuração e a disponibilidade do
   GitHub e execute novamente.
3. Confira em **Recent deliveries**, nas configurações do App, se um evento
   de um dos repositórios selecionados recebeu resposta HTTP 2xx. Compare a
   entrega com **Última entrega** no CarecaHub. Os webhooks são validados e
   registrados, e a sincronização em lote é iniciada pela equipe na interface.
4. Use uma conta de aluno cujo usuário do GitHub já tenha aceitado o convite
   para a organização proprietária do App. Em **Meu perfil** →
   **Conectar GitHub**, autorize o App com esse usuário e confirme que o
   CarecaHub exibe a conta conectada. Ao iniciar o vínculo, a interface
   envia um ticket de uso único por navegação do navegador à API. A API
   valida a origem da interface, grava o cookie de vínculo e redireciona
   ao GitHub. O retorno precisa usar o mesmo host público da API.

Depois de validar a integração, remova a variável do PAT antigo do ambiente
da API. O titular do PAT deve excluí-lo no GitHub em **Settings** →
**Developer settings** → **Personal access tokens**. Se o mesmo token tiver
sido reutilizado por outro serviço, como o checkout do Jenkins, migre esse
consumidor para uma credencial própria antes de revogar o token. [Gerenciamento
de personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)

## Rotação de credenciais

| Credencial | Procedimento |
| --- | --- |
| Chave privada | Gere uma nova chave no App e atualize `GITHUB_APP_PRIVATE_KEY`. Publique a API e valide a sincronização antes de excluir a chave anterior no GitHub. |
| Segredo do cliente | Gere outro segredo no App e atualize `GITHUB_APP_CLIENT_SECRET`. Publique a API e valide uma nova conexão de aluno antes de excluir o segredo anterior. |
| Segredo do webhook | Gere um novo valor e coordene a atualização do **Webhook secret** no GitHub e de `GITHUB_APP_WEBHOOK_SECRET` em todas as instâncias da API. A API aceita um segredo por vez, então entregas durante a troca podem falhar. Confira **Recent deliveries** e valide uma nova entrega após publicar a configuração. |
