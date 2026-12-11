# E01 — Visibilidade imediata

[Especificação geral](github-00-especificacao.md) · Estado: proposta para implementação.

## GH-01 — Revisões solicitadas

**User story:** Como aluno vinculado, quero ver PRs abertas que solicitam diretamente minha revisão, para agir sem pesquisar cada repositório.

**Local:** Home aluno.

**Requisitos:** Consultar PRs abertas paginadas; comparar requested_reviewers.id com ID verificado; mostrar título, número, autor, repo, link e estado draft; não confundir assignee ou equipe.

**Dependências:** F01; GH-02; REST pulls.

### Critérios de aceite
- [ ] Dado vínculo válido e PR aberta com reviewer correspondente, quando acesso a home, então a PR aparece.
- [ ] Dada PR fechada, reviewer removido ou apenas assignee, então não aparece após atualização.
- [ ] Dado aluno sem vínculo ou falha parcial, então mostrar orientação ou cobertura parcial, nunca falso zero.

**Indicador de utilidade:** Revisões encontradas sem abrir cada repo. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-02 — Identidade verificada

**User story:** Como integrante de grupo, quero distinguir vínculo verificado de login informado, para entender a cobertura da identificação.

**Local:** Meu Projeto.

**Requisitos:** Usar presença do ID verificado interno, sem expor ID desnecessariamente; preservar login histórico após desvinculação.

**Dependências:** F03/F16; vínculo existente.

### Critérios de aceite
- [ ] Dado login sem ID, então mostrar Login informado; dado ID verificado, mostrar Conexão verificada.
- [ ] Após desvincular, o selo desaparece sem apagar githubName.
- [ ] Usuário externo ao grupo não recebe dados privados.

**Indicador de utilidade:** Menos associações incorretas. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-03 — Cards de repositório

**User story:** Como aluno, quero consultar estado técnico resumido, para identificar acesso e atividade.

**Local:** Meu Projeto.

**Requisitos:** Mostrar último push, branches, PRs abertas, branch padrão e estado de integração; preservar ações existentes.

**Dependências:** F05/F14; metadata/branches/pulls.

### Critérios de aceite
- [ ] Dado repo acessível, apresentar metadados e contagens com atualização.
- [ ] Dado repo pendente, arquivado ou inacessível, mostrar condição específica quando conhecida e ocultar números não confiáveis.
- [ ] Monorepo e multirepo respeitam autorização.

**Indicador de utilidade:** Menos consultas externas para diagnóstico. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-04 — Cards institucionais

**User story:** Como professor, monitor ou administrador, quero consultar resumo técnico de vários projetos, para preparar orientação.

**Local:** Projetos.

**Requisitos:** Preservar thumbnail, tags, busca e navegação; adicionar último push, PRs abertas e cobertura; tendência temporal somente após GH-07.

**Dependências:** F08; GH-03; agregação.

### Critérios de aceite
- [ ] Dado projeto multirepo, agregar repositórios autorizados sem duplicar; mostrar cobertura parcial.
- [ ] Busca existente continua funcional.
- [ ] Aluno não ganha acesso à lista institucional.

**Indicador de utilidade:** Menor tempo para localizar projeto relevante. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-05 — Consulta de PRs

**User story:** Como usuário autorizado ao projeto, quero consultar PRs por estado e repositório, para compreender mudanças técnicas.

**Local:** Detalhes do projeto.

**Requisitos:** Listar abertas, integradas e fechadas sem merge, com título, autor, datas, branches e link; paginação e filtros.

**Dependências:** F07; REST pulls.

### Critérios de aceite
- [ ] Dada PR closed com merged_at preenchido, classificar integrada; sem merge, fechada sem integração.
- [ ] Filtrar por repo/estado preserva escopo.
- [ ] Falhas não são apresentadas como lista vazia.

**Indicador de utilidade:** Consultar PRs multirepo em um lugar. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-06 — Diagnóstico operacional

**User story:** Como administrador, professor ou monitor, quero distinguir falha de integração de ausência de trabalho, para restaurar observabilidade.

**Local:** Integração GitHub.

**Requisitos:** Preservar sincronização manual e estados da instalação; distinguir mapeamento, disponibilidade, arquivamento e última verificação; não ampliar acesso institucional.

**Dependências:** F14/F15; serviços existentes.

### Critérios de aceite
- [ ] Dado githubIntegrated true e erro temporário, mostrar indisponibilidade de consulta sem apagar vínculo.
- [ ] Dada suspensão/remoção, interromper consultas conforme estado.
- [ ] Sincronização continua retornando integrated/outsideInstallation/error.

**Indicador de utilidade:** Identificação mais rápida de falhas. Validar qualitativamente em piloto, sem monitoramento individual adicional.
