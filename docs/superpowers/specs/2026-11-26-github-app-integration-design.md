# Integração Institucional com GitHub App — Design

## Intenção

Substituir o token pessoal compartilhado usado hoje pelo provider GitHub por uma GitHub App privada, pertencente à instituição e instalada na organização onde vivem os repositórios das turmas. A integração precisa ter duas funções independentes e coerentes: o CarecaHub atua sobre os repositórios autorizados pela instalação e cada aluno pode comprovar, por autorização do mesmo App, qual é sua conta GitHub.

A base também deve receber webhooks de forma segura e idempotente, para que automações futuras possam reagir a eventos de repositório sem redesenhar autenticação, instalação ou auditoria.

## Objetivos

- Uma única GitHub App privada, administrada pela instituição, é instalada na organização acadêmica e recebe acesso somente aos repositórios selecionados.
- O provider usa tokens temporários de instalação da App para todas as leituras de repositório hoje realizadas pelo token `GITHUB_TOKEN`.
- Um aluno vincula uma conta GitHub por um fluxo de autorização da própria GitHub App; o vínculo é comprovado por identificador estável do GitHub, não por texto digitado.
- O sistema recebe eventos `installation`, `installation_repositories`, `push` e `pull_request`, verifica sua assinatura e trata cada entrega no máximo uma vez.
- Eventos de repositórios não cadastrados são reconhecidos e ignorados com segurança; não criam projeto, repositório, atividade, entrega, nota ou notificação automaticamente.
- A equipe pode enxergar se a integração institucional está configurada e se um repositório cadastrado pertence à instalação, sem expor segredos ou tokens.

## Não objetivos

- Trocar o login local por "Entrar com GitHub".
- Pedir ou manter acesso aos repositórios pessoais dos alunos.
- Persistir tokens de acesso do aluno; o primeiro uso do fluxo individual é exclusivamente para confirmar a identidade.
- Criar regras pedagógicas automáticas a partir de push ou pull request nesta fundação, como submissão automática, alteração de prazo, nota ou notificação.
- Criar filas, barramentos de eventos, workers externos, marketplace público ou suporte a múltiplas organizações GitHub nesta etapa.

## Decisões e premissas

- A App é privada e de propriedade da instituição. A instalação inicial é uma única organização acadêmica; o administrador da organização seleciona os repositórios das turmas na página de instalação do GitHub.
- A equipe que consulta a integração institucional é composta por `admin`, `teacher` e `mentor`; alunos não recebem rota, tela nem acesso a esse diagnóstico.
- O CarecaHub usa a mesma App para os dois modos de autenticação do GitHub:
  - **server-to-server:** assina um JWT com a chave privada da App e obtém token de instalação de vida curta para consultar os repositórios autorizados;
  - **user-to-server:** redireciona um aluno autenticado para a autorização GitHub e confirma sua identidade no callback.
- O vínculo do aluno é opcional na fundação e é solicitado somente a `student`. Se uma futura automação depender do vínculo, a regra será aplicada no endpoint de negócio correspondente, não apenas pelo dialog web.
- O perfil GitHub atual do usuário continua útil como informação pública. O estado "conectado" será uma propriedade separada e não será inferido de `githubName`, pois esse campo já pode ser informado administrativamente e o login do GitHub pode mudar.
- O evento recebido é processado no próprio request depois da verificação de assinatura e de idempotência. Falhas transitórias respondem como erro para que o provedor possa tentar novamente; não será criada uma fila interna nesta fase. O registro mínimo de entrega permite diagnóstico e reconciliação futura.
- A App terá permissões mínimas: `Contents: read` para leituras atuais de repositório e branches, `Pull requests: read` para eventos e automações futuras de PR, além de `Metadata: read` quando exigido pelo GitHub. Não solicitará escrita em código, issues, checks, deployments, administração ou dados de organização. Alterações futuras de permissão exigem decisão explícita e eventual nova aprovação da instalação.
- As inscrições de webhook iniciais são `installation`, `installation_repositories`, `push` e `pull_request`. A chegada de um evento não modifica dados pedagógicos nesta etapa.

## Configuração e segredos

O ambiente passa a fornecer somente configurações da GitHub App:

- `GITHUB_APP_ID`;
- `GITHUB_APP_CLIENT_ID`;
- `GITHUB_APP_CLIENT_SECRET`;
- `GITHUB_APP_PRIVATE_KEY` (PEM codificado de forma apropriada para variável de ambiente);
- `GITHUB_APP_WEBHOOK_SECRET`;
- `GITHUB_APP_INSTALLATION_ID`;
- `GITHUB_APP_CALLBACK_URL`.

`GITHUB_APP_CALLBACK_URL` aponta para a API pública, e a URL de webhook também precisa ser pública em HTTPS. Segredos não são retornados por API, não entram em logs e não são enviados ao frontend. Depois da migração validada, `GITHUB_TOKEN` deixa de ser obrigatório e o token pessoal atual é revogado/rotacionado fora do repositório.

Em produção, todas as variáveis da GitHub App são obrigatórias: configuração ausente ou inválida impede a inicialização da API. Desenvolvimento e testes podem declarar a integração explicitamente desabilitada, com fakes locais e sem qualquer fallback para um token pessoal.

## Modelo de dados

### Vínculo de usuário

`User` recebe campos anuláveis de vínculo comprovado:

- `githubUserId`: identificador estável retornado por `GET /user`, único entre usuários;
- `githubLinkedAt`: momento da confirmação.

`githubName` permanece como o login público exibido hoje. Uma autorização bem-sucedida atualiza-o para o login devolvido pelo GitHub e preenche os novos campos. Nomes legados permanecem dados de perfil, mas não se tornam vínculos confirmados por migração automática.

Uma conta GitHub já vinculada a outro usuário causa conflito explícito e não substitui o vínculo existente. Desconectar limpa somente `githubUserId` e `githubLinkedAt`; preserva o último `githubName` público para não apagar informação preenchida anteriormente.

### Repositório institucional

`Repository` recebe `githubRepositoryId`, único e anulável durante a migração. O ID, e não a URL ou o nome, conecta um webhook ao repositório interno. Os repositórios existentes são validados contra a instalação e enriquecidos com o ID retornado pela API GitHub por uma ação administrativa em lote; URLs fora da organização, inacessíveis ou ausentes permanecem sem ID e são mostradas como não integradas até correção da equipe. A ação mostra o resultado individual de cada repositório e pode ser repetida depois da correção de uma URL ou da instalação da App.

### Entrega de webhook

Uma tabela pequena `GitHubWebhookDelivery` registra o envelope operacional, sem gravar o payload integral:

- `deliveryId` do cabeçalho GitHub, único;
- `eventName`, `action` quando houver e `githubRepositoryId` quando aplicável;
- `receivedAt`, `processedAt` e uma descrição sanitizada de falha/ignorância.

O índice único de `deliveryId` torna reentregas idempotentes. O payload só vive durante o request; logs registram ID da entrega, tipo de evento e IDs internos seguros, nunca assinatura, token ou corpo completo.

## API e fluxo de vínculo

O recurso GitHub deixa de ser apenas um service auxiliar e ganha um módulo registrado no `AppModule`, com controller de integração e serviços diretos, sem factories ou camadas genéricas.

- `POST /auth/github/link`: protegido; somente aluno autenticado inicia o vínculo. A API gera `state` aleatório, código/verificador PKCE e retorno permitido, persiste-os no cache com uso único e TTL curto, e devolve/redireciona para a URL de autorização GitHub.
- `GET /auth/github/callback`: público; não depende dos cookies CarecaHub, porque o retorno cross-site pode não enviá-los. Valida e consome `state`, troca o `code` no servidor, consulta `GET /user`, aplica a regra de unicidade e redireciona ao frontend com resultado não sensível.
- `DELETE /auth/github/link`: protegido; aluno remove seu próprio vínculo comprovado.
- `GET /auth/me`: passa a expor `githubConnected` e o login público atual; nunca expõe tokens, estados ou identificadores de entrega.
- `POST /github/webhooks`: público apenas para o GitHub. Lê o corpo bruto, valida `X-Hub-Signature-256` em tempo constante com `GITHUB_APP_WEBHOOK_SECRET`, exige `X-GitHub-Event` e `X-GitHub-Delivery`, grava/consulta a entrega idempotente e só então interpreta o evento.
- Uma rota administrativa de leitura, restrita à equipe, mostra o estado da instalação e os repositórios internos sem ID GitHub ou fora da instalação. Não há rotas para editar segredos pelo produto.

O callback troca o código no backend, usa `state` e PKCE e descarta o token user-to-server após obter a identidade. Isso evita credenciais GitHub no browser e evita armazenamento de token de aluno que não seria usado pela fundação.

## Provider e chamadas ao GitHub

O `GitHubService` existente mantém a responsabilidade direta de detalhes de usuário público, repositório, branches, commits, contribuidores e imagem social. Sua autenticação muda para receber um token de instalação obtido pelo novo serviço da App antes de uma operação de repositório. A consulta pública de perfil pode continuar sem token de aluno; o vínculo usa uma chamada autenticada a `GET /user` no callback. Ao validar que uma URL pertence à instalação institucional, uma resposta de metadados do repositório não basta — especialmente para repositórios públicos. O provider também consulta a instalação daquele repositório com autenticação da App e compara o ID com `GITHUB_APP_INSTALLATION_ID`.

O serviço de App assina JWTs de curta duração com a chave privada e solicita o token da instalação configurada. Se a instalação perder um repositório ou for suspensa/removida, as chamadas falham de forma controlada e a área administrativa mostra o estado; a aplicação não volta silenciosamente ao token pessoal legado.

O controller GitHub atual não está registrado no seu módulo. A implementação registra explicitamente os controllers necessários no módulo, mantendo as rotas públicas externas distintas dos endpoints administrativos autenticados.

## Webhooks e automações futuras

Na fundação, cada evento aprovado passa pelos seguintes limites:

1. assinatura válida e cabeçalhos obrigatórios;
2. `deliveryId` nunca processado;
3. instalação esperada e repositório pertencente à instalação;
4. correspondência por `githubRepositoryId` com um `Repository` ativo do CarecaHub;
5. handler específico para o nome de evento, com eventos desconhecidos registrados como ignorados.

`installation` e `installation_repositories` atualizam apenas o diagnóstico da integração. `push` e `pull_request` são aceitos e auditáveis, mas não provocam ações pedagógicas até que uma regra seja aprovada.

Uma futura regra deve ser implementada como handler explícito e testado, por exemplo: atualizar uma visão de atividade, avisar o grupo de um pull request aberto ou sugerir entrega. Ela precisa declarar quais eventos e ações aceita, como identifica grupo/atividade, o que acontece em reentregas e se exige revisão humana. Nenhum handler pode transformar um push em entrega ou nota por dedução implícita.

## Experiência web

- Após carregar o usuário autenticado, `AuthLayout` abre um dialog restrito a aluno com `githubConnected: false`. O dialog explica que o vínculo confirma autoria e habilita integrações futuras; **Conectar GitHub** inicia o redirect e **Agora não** fecha o aviso sem bloquear o sistema.
- A página de perfil mostra login GitHub, estado de vínculo e ação de conectar/desconectar. O usuário vê uma mensagem clara após callback com sucesso, cancelamento, conflito ou falha.
- `admin`, `teacher` e `mentor` dispõem de uma tela pequena de **Integração GitHub**: organização/instalação conectada, data da última entrega recebida, quantidade de repositórios integrados e lista de repositórios pendentes. Ela inclui a ação administrativa em lote para validar e associar os repositórios existentes, exibindo o resultado individual de cada item. Não revela IDs de segredo, token ou payload.
- Formulários atuais de projeto/repositório continuam aceitando a URL. Ao salvar, o backend valida a URL e, se o repositório estiver na instalação, persiste o ID GitHub. A interface informa quando a URL não pertence à integração institucional.

## Autorização, resiliência e auditoria

- Alunos só iniciam/removem o próprio vínculo. Papéis da equipe só leem o estado institucional; a configuração da instalação acontece no GitHub por administrador da organização.
- O webhook não usa sessão, CORS ou API secret como autenticação. A assinatura HMAC do corpo bruto é a barreira de autenticação.
- Estados OAuth são aleatórios, de uso único e expiram rapidamente. `redirect` não aceita URL arbitrária: somente a rota de retorno do CarecaHub é permitida.
- Callbacks e handlers retornam erros genéricos ao browser/GitHub e preservam detalhes sanitizados para diagnóstico interno.
- Métricas já existentes continuam falhando de modo degradado quando GitHub está indisponível; a indisponibilidade não derruba dashboards nem cria dados pedagógicos falsos.

## Estratégias consideradas

1. **Uma GitHub App privada para organização e vínculo individual — escolhida.** Reúne instalações, permissões granulares, webhooks e autorização user-to-server em uma única identidade institucional. Permite começar só com leitura e ampliar permissões apenas quando uma automação concreta justificar.
2. **GitHub App organizacional e OAuth App separada para vínculo — descartada.** Funciona, mas duplica registro, callback, segredos, consentimentos e operação sem benefício para este escopo.
3. **Instalação individual por aluno — descartada.** Daria acesso a repositórios pessoais, mas transfere à turma o ônus de instalações e permissões heterogêneas; contradiz a organização acadêmica como fonte dos repositórios.

## Restrições de implementação e testes

- Manter Nest, Drizzle/PostgreSQL, React/SWR, cache e `ScheduleModule` já existentes. Não adicionar SDK, fila ou abstração genérica se chamadas HTTP e serviços diretos cobrem o fluxo.
- Seguir o padrão de resources do projeto para rotas e DTOs; manter a autenticação do GitHub encapsulada no provider.
- A captura de corpo bruto será habilitada de forma compatível com Nest somente para validação de assinatura, sem registrar corpos sensíveis.
- Testes cobrem: assinatura válida/inválida, entrega duplicada, evento/repositório/instalação desconhecido, remoção de repositório da instalação, conflito de conta GitHub entre alunos, `state` expirado/reutilizado, callback sem cookie local, autorização por papel, e ausência de tokens/respostas sensíveis no frontend e logs.
- Testes de integração usam requests e assinaturas fabricadas localmente; não chamam a API GitHub real nem usam credenciais de produção.

## Etapas de entrega propostas

1. **Registro e migração:** configurar a App no GitHub, adicionar variáveis obrigatórias em produção, tabelas/campos e a ação administrativa em lote para associar os repositórios existentes aos IDs GitHub.
2. **Provider de instalação:** gerar JWT/token de instalação e trocar as leituras atuais de repositório para essa credencial; remover a dependência operacional de `GITHUB_TOKEN`.
3. **Vínculo do aluno:** implementar início, callback, status, desconexão, dialog e perfil, sem persistir token user-to-server.
4. **Webhook seguro:** captura do corpo bruto, validação HMAC, idempotência, diagnóstico e handlers inertes para os quatro eventos iniciais.
5. **Operação:** tela administrativa e documentação de instalação, rotação/revogação e recuperação de repositórios fora da instalação.
6. **Automações aprovadas posteriormente:** cada regra pedagógica entra como uma especificação e tarefa separadas, apoiada sobre a fundação acima.
