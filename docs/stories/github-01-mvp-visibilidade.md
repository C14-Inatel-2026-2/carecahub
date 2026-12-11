# Plano 01 — MVP: visibilidade técnica

**Stories:** GH-01–GH-06 ([E01](../../stories/github-01-epico.md)). Recorte principal: GH-01–05; GH-06 complementa confiabilidade. Sem novas permissões, páginas obrigatórias ou serviços externos. GH-07 (substituição do gráfico) entra na fase 2, mas remover a exposição comparativa antiga já nesta fase e usar placeholder coletivo ou resumo disponível até a série confiável.

## Tarefas de implementação
- [ ] Inventariar módulos GitHub, autorização, serviços de projetos, DTOs, componentes Home/Meu Projeto/Projetos/Detalhes e testes reais; confirmar padrões de rotas e comandos do workspace.
- [ ] Criar testes de autorização: aluno só em projeto autorizado; monitor/professor/admin respeitam turma/contexto; projeto removido ou repo fora da instalação não retorna dados privados.
- [ ] Estender serviço GitHub com consultas paginadas de PRs, branches e metadados; reutilizar token/cache existente, limitar concorrência e tratar falhas parciais.
- [ ] Implementar resumo de repositório e projeto; agregar em lote e representar coverage explicitamente; não usar githubIntegrated como sinônimo de acessível.
- [ ] Implementar consulta de revisões diretas por ID numérico; filtrar abertas, incluir indicação draft, não incluir assignees ou equipes.
- [ ] Implementar listagem de PRs por estado/repo; distinguir merge e fechamento; testar paginação e escopo.
- [ ] Expor booleano de vínculo verificado nos integrantes; manter githubName histórico e evitar ID numérico no frontend quando não necessário.
- [ ] Atualizar Home aluno, cards Meu Projeto e Projetos, seção PR nos detalhes; preservar busca, ações e navegação atuais. Adicionar loading, vazio real, parcial, indisponível e sem vínculo.
- [ ] Remover gráfico comparativo da home e acesso do aluno ao payload correspondente (não apenas CSS); se endpoint também serve equipe pedagógica, separar autorização/DTO.
- [ ] Enriquecer diagnóstico operacional sem mudar semântica da sincronização existente; expor última verificação e causas conhecidas.
- [ ] Executar testes unitários, integração e E2E; validar build/lint/typecheck conforme scripts reais; testar GitHub com mocks e piloto autorizado.

## Aceite e entrega
Todos critérios GH-01–06; nenhuma regressão em atividades, vínculo ou gestão de grupo; links GitHub legítimos; sem segredos em respostas/logs. Medir tempo de localizar PR e diagnosticar repo com usuários piloto. Sem histórico fictício nem tendência antes de GH-07. Notificações automáticas ficam no plano 02.

## Rollback
Desativar novas seções e rotas via mecanismo adotado; preservar vínculo e sincronização atuais. Não restaurar acesso comparativo do aluno. Sem migração obrigatória neste MVP.
