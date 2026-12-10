# Prompt para brainstorm: CarecaHub + GitHub

> Copie o conteúdo a partir de **Contexto** e envie ao ChatGPT para iniciar o brainstorm.

## Contexto

Quero fazer um brainstorm de funcionalidades e informações úteis que o **CarecaHub** pode apresentar a partir do GitHub. Antes de sugerir soluções, entenda o cenário atual abaixo e trate-o como restrição do produto e da base de código.

O CarecaHub é uma plataforma acadêmica voltada à gestão e ao acompanhamento de projetos em grupo. Ela organiza turmas, alunos, monitores, professores, administradores, grupos, projetos, repositórios, atividades, entregas e notificações. O objetivo é dar visibilidade ao trabalho desenvolvido pelos estudantes sem transformar a plataforma em uma cópia do GitHub ou em uma ferramenta de vigilância individual.

O contexto principal é uma instituição de ensino. Os projetos são feitos por grupos de alunos, acompanhados por professores e monitores. Um mesmo projeto pode ter mais de um repositório GitHub. A integração deve ajudar em acompanhamento pedagógico, transparência do trabalho do grupo, orientação e identificação precoce de problemas — sempre com cuidado para não usar métricas superficiais como se fossem avaliação automática de desempenho.

Hoje, o CarecaHub tem uma API NestJS/TypeScript com PostgreSQL e Drizzle, e um frontend React/Vite/TypeScript. A autenticação normal do CarecaHub usa cookies `HttpOnly`; tokens do GitHub não são expostos ao frontend.

## Papéis no CarecaHub

- **Aluno:** participa de um grupo e de seus projetos; pode vincular a própria conta GitHub.
- **Monitor:** acompanha grupos e projetos; pode consultar a área operacional da integração GitHub.
- **Professor:** acompanha grupos e projetos; também pode consultar a área operacional da integração.
- **Administrador:** gerencia contexto institucional e também pode consultar a área operacional da integração.

Os dados e telas precisam respeitar autorização e contexto acadêmico. Um usuário não deve receber dados de repositórios ou grupos aos quais não teria acesso no CarecaHub.

## Como o GitHub entra no produto hoje

### 1. Perfil e identificação de pessoas

Historicamente, o cadastro de usuários pode conter `githubName`, isto é, o login público do GitHub. Esse valor aparece em alguns contextos de perfis, busca de usuários e membros de grupos.

Existe agora um vínculo mais confiável, exclusivo para **alunos ativos**:

- Após entrar no CarecaHub, um aluno sem vínculo pode receber um diálogo convidando-o a vincular a conta GitHub.
- O aluno inicia o fluxo em **Meu perfil** e autoriza o GitHub App institucional.
- Ao finalizar, o CarecaHub grava o login público retornado pelo GitHub e o identificador numérico imutável da conta GitHub.
- Uma mesma conta GitHub só pode estar vinculada a um aluno do CarecaHub.
- O aluno pode desvincular a conta. A desvinculação remove a comprovação pelo identificador numérico, mas preserva o `githubName` público já registrado para não apagar a referência histórica exibida em perfis e grupos.
- No produto, é importante distinguir **um login GitHub informado/publicamente visível** de **uma conta efetivamente vinculada e verificada**.

O vínculo existe para confirmar autoria de forma mais segura e habilitar funcionalidades futuras. Ele não armazena token OAuth do aluno para uso posterior.

### 2. Repositórios de projetos

Cada repositório do CarecaHub possui uma URL GitHub e pertence a um projeto. A URL é validada como URL HTTPS de `github.com`.

Quando possível, o CarecaHub associa o repositório cadastrado ao ID numérico imutável do repositório no GitHub. Esse estado é exposto na interface como `githubIntegrated`:

- `true`: o repositório foi encontrado dentro da instalação do GitHub App;
- `false`: ele ainda não foi encontrado, está fora da seleção da instalação, ou a validação não pôde ser concluída.

Projetos e repositórios inativos ou removidos logicamente não entram na sincronização operacional.

### 3. Informações GitHub já consumidas pela aplicação

Dependendo da tela e do caso de uso, a API já consegue buscar:

- perfil público GitHub: login, avatar, URL do perfil, bio, data de criação e quantidade de repositórios públicos;
- metadados de um repositório: nome, descrição, visibilidade, linguagem principal, tópicos, estrelas, forks, issues abertas, data de criação/atualização/último push, branch padrão, estado de arquivamento e se é fork;
- branches: nome, proteção, indicação de branch padrão e quantidade estimada de commits por branch;
- imagem social/Open Graph do repositório;
- estatísticas de contribuidores por repositório;
- resumo atual de contribuições de um projeto: soma de commits por login GitHub, agregada entre os repositórios do projeto e associada aos membros do grupo pelo `githubName`.

Esse resumo de commits é uma informação de apoio. Ele não é uma medida completa de esforço, qualidade, participação em revisão, trabalho fora do código ou contribuição coletiva.

## GitHub App institucional atual

O CarecaHub usa um **GitHub App privado instalado na organização GitHub institucional**, e não um Personal Access Token compartilhado.

O modelo é:

1. A organização instala o App selecionando apenas os repositórios acadêmicos necessários.
2. A API assina um JWT de curta duração com a chave privada do App.
3. A API troca esse JWT por um token de instalação temporário.
4. A API usa esse token para ler dados apenas dos repositórios selecionados na instalação.
5. O token de instalação é mantido apenas em memória no servidor, reutilizado até perto da expiração e nunca enviado ao navegador.

As permissões configuradas para o App são deliberadamente mínimas e de leitura:

- **Repository metadata:** leitura padrão;
- **Contents:** leitura;
- **Pull requests:** leitura.

Não há intenção atual de permitir escrita no GitHub, criar repositórios, fazer commits, alterar permissões, aprovar pull requests ou executar ações em nome dos alunos.

Para o vínculo de identidade, o mesmo GitHub App oferece uma autorização OAuth/PKCE. O CarecaHub usa a autorização apenas para obter a identidade do usuário autenticado no GitHub (ID numérico e login) e concluir o vínculo. O fluxo tem estado, PKCE, ticket de uso único e cookie temporário próprio para reduzir risco de vincular a conta errada.

## Webhooks atuais

O GitHub App está inscrito em eventos de:

- `installation`;
- `installation_repositories`;
- `push`;
- `pull_request`.

A API recebe webhooks em `/github/webhooks`, preserva o corpo bruto e valida a assinatura HMAC SHA-256 usando o segredo do webhook. As entregas são deduplicadas pelo `delivery_id` do GitHub.

Atualmente, a aplicação persiste informações operacionais da entrega, como:

- ID da entrega;
- tipo do evento;
- ação, quando houver;
- ID do repositório GitHub, quando houver;
- horário de recebimento e processamento;
- resultado (`processed` ou `ignored`);
- ID da instalação e horário da transição da instalação, para eventos de ciclo de vida.

Os eventos de instalação determinam se a instalação está `active`, `suspended`, `removed`, `restored` ou ainda `unknown`. A área de integração exibe a última entrega recebida e esse estado.

Os eventos `push` e `pull_request` de repositórios já mapeados são reconhecidos e registrados como eventos acompanhados, mas **ainda não geram atualizações pedagógicas, notificações, histórico de atividade, indicadores, jobs em fila ou automações de negócio**. Hoje os manipuladores desses eventos apenas registram a chegada no log. Essa distinção é essencial: não suponha que já exista processamento detalhado de commits ou pull requests.

## Área operacional atual da integração

Administradores, professores e monitores têm acesso a uma página chamada **Integração GitHub**. Ela mostra:

- se o GitHub App está configurado na API;
- estado operacional da instalação;
- data/hora do último webhook recebido;
- total de repositórios de projetos ativos que já foram integrados;
- lista de repositórios de projetos ativos ainda pendentes;
- resultado da última sincronização manual em lote.

Esses papéis podem executar uma sincronização manual de repositórios. A operação percorre todos os repositórios de projetos ativos e verifica se cada um pertence à instalação selecionada do App. O resultado por repositório é:

- `integrated`;
- `outsideInstallation`;
- `error`.

A sincronização só fica disponível quando a instalação está `active` ou `restored`. Ela serve para manter o mapeamento entre a URL cadastrada no CarecaHub e o ID imutável do repositório no GitHub. Não é um coletor histórico de commits, PRs ou eventos.

## Restrições e princípios importantes

- Não sugerir uso de tokens pessoais, scraping, credenciais de alunos ou armazenamento de token OAuth do aluno sem justificar muito claramente a necessidade e o risco.
- Preservar o princípio de menor privilégio do GitHub App. Se uma ideia exigir nova permissão, indicar exatamente qual, por que é necessária e o impacto de privacidade/segurança.
- A organização escolhe quais repositórios ficam disponíveis para o App. Ideias não podem pressupor acesso a todos os repositórios pessoais dos alunos.
- Não tratar contagem de commits, linhas alteradas, streaks ou tempo de atividade como nota automática. Essas métricas podem apoiar conversa e acompanhamento, mas são incompletas e facilmente distorcidas.
- Não expor informações de repositórios privados para usuários sem autorização no CarecaHub.
- Evitar notificações excessivas para cada commit ou alteração pequena.
- Respeitar LGPD e o contexto educacional: coleta mínima, finalidade explícita, retenção limitada e transparência sobre o que é exibido e para quem.
- Evitar soluções especulativas e complexas. O projeto prefere implementações diretas, compreensíveis e incrementais.
- Não assumir que há filas, workers, data warehouse, mecanismo de analytics, cache distribuído adicional ou processamento assíncrono de webhook já pronto. Se forem recomendados, explicar por que são necessários, qual o menor desenho possível e qual problema concreto resolvem.

## O que eu quero do brainstorm

Conduza um brainstorm estruturado e pragmático para descobrir funcionalidades e informações valiosas que podem ser visíveis no CarecaHub a partir do GitHub. Priorize valor pedagógico e operacional sobre dashboards decorativos.

Quero que você:

1. Comece propondo perguntas de descoberta para entender como professores, monitores e alunos usam projetos, atividades e avaliação hoje. Não comece despejando uma lista genérica de métricas.
2. Depois de obter respostas suficientes, proponha ideias separadas por público: aluno, grupo, monitor/professor e administrador.
3. Para cada ideia, explique:
   - problema que resolve;
   - informação GitHub necessária;
   - evento, endpoint ou consulta que poderia fornecer essa informação;
   - se os dados já estão acessíveis com as permissões atuais ou se exigiriam nova permissão;
   - onde a informação apareceria no CarecaHub;
   - nível de esforço e dependências técnicas;
   - riscos de privacidade, interpretação pedagógica ou ruído;
   - critério para saber se a funcionalidade foi útil.
4. Diferencie explicitamente as ideias em três grupos:
   - **aproveitar agora**: usa dados, permissões e estrutura já existentes;
   - **próxima etapa**: exige armazenar/processar dados de webhooks ou ampliar endpoints, mas sem mudar significativamente o modelo de segurança;
   - **explorar com cautela**: exige permissões novas, mudança de arquitetura ou traz risco pedagógico/privacidade maior.
5. Dê preferência a propostas que aproveitem `push`, `pull_request`, estado de repositório, branches, contribuidores e associação verificada de aluno ↔ conta GitHub, mas sem confundir autoria técnica com qualidade acadêmica.
6. Sugira maneiras de apresentar dados qualitativos e contextualizados. Por exemplo: tendências por período, evidências para conversa de orientação, alertas com explicação, ou resumos por projeto — em vez de rankings individuais simplistas.
7. Ao final, gere uma matriz de priorização com impacto pedagógico, valor operacional, custo, risco e dependências; depois recomende um primeiro recorte pequeno e implementável.

Antes de sugerir automações, confirme comigo se elas devem apenas informar pessoas, criar notificações, atualizar estados de atividades ou executar ações externas. Não recomende automatizar avaliação ou punir alunos com base somente em eventos GitHub.

Faça perguntas uma por vez quando elas mudarem significativamente as prioridades do brainstorm. Use português do Brasil, seja específico ao contexto acadêmico e desafie premissas frágeis quando necessário.
