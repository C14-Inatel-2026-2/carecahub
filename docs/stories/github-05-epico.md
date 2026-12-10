# E05 — Contribuições pessoais e pedagógicas

[Especificação geral](github-00-especificacao.md) · Estado: proposta para implementação.

## GH-17 — Contribuições pessoais

**User story:** Como aluno vinculado, quero ver minhas contribuições acadêmicas, para verificar atribuição.

**Local:** Meu Perfil.

**Requisitos:** Mostrar commits identificados, PRs abertas por mim/integradas de minha autoria e reviews realizadas, separadamente; filtros temporais; links; não coletar repos pessoais.

**Dependências:** F04; GH-09; D05.

### Critérios de aceite
- [ ] Comparar ID GitHub verificado, não login isolado.
- [ ] Commits sem autor associado não são atribuídos por suposição.
- [ ] Aluno não pode consultar indicadores pessoais de outro aluno; desvinculação segue D05.

**Indicador de utilidade:** Aluno consegue reconhecer e questionar atribuições. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-18 — Contribuições individuais restritas

**User story:** Como equipe institucional autorizada, quero consultar distribuição observada por integrante, para contextualizar colaboração.

**Local:** Detalhes do projeto.

**Requisitos:** Separar commits, autoria de PRs e reviews; mostrar cobertura, período e tamanho do grupo; não combinar em score; sem ordenação de mérito.

**Dependências:** F09; GH-09/17; D01/D02/D05.

### Critérios de aceite
- [ ] Aluno não recebe payload comparativo mesmo por chamada direta.
- [ ] Autor desconhecido e não membro são categorias distintas.
- [ ] Pair programming, squash e trabalho fora do código são limitações explícitas.

**Indicador de utilidade:** Conversas contextualizadas sem avaliação automática. Validar qualitativamente em piloto, sem monitoramento individual adicional.
