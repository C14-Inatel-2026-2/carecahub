# E04 — Notificações

[Especificação geral](github-00-especificacao.md) · Estado: proposta para implementação.

## GH-14 — Notificações de PR

**User story:** Como aluno integrante, quero receber avisos sobre revisão e integração, para agir ou acompanhar colaboração.

**Local:** Notificações existentes.

**Requisitos:** Revisão direta: aluno solicitado; merge: integrantes do grupo; excluir repos fora do escopo; links autorizados.

**Dependências:** F18; GH-09; D08.

### Critérios de aceite
- [ ] review_requested direto gera uma notificação ao aluno correspondente; equipe GitHub não gera aviso.
- [ ] closed com merged=true gera aviso aos integrantes, fechamento sem merge não gera.
- [ ] Reentrega do mesmo evento não duplica; nova solicitação genuína pode gerar novo aviso.

**Indicador de utilidade:** Revisões percebidas e merges comunicados. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-15 — Notificações de acompanhamento

**User story:** Como professor, monitor, líder ou administrador, quero receber avisos quando condições relevantes surgem, para agir sobre acompanhamento e falhas.

**Local:** Notificações existentes.

**Requisitos:** Inatividade: professor/monitor; repo indisponível: líder/professor/monitor; instalação suspensa/removida: administrador; apenas transições confirmadas.

**Dependências:** F18; GH-06/10/11; D06/D07.

### Critérios de aceite
- [ ] Condição persistente não gera aviso repetido; recuperação resolve sinal sem aviso de restabelecimento.
- [ ] Falha global não dispara tempestade por repo.
- [ ] Concentração e prazo próximo não geram notificação nesta versão.

**Indicador de utilidade:** Menos ruído e diagnóstico oportuno. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-16 — Convite de vínculo

**User story:** Como aluno ativo sem vínculo, quero receber orientação para conectar GitHub, para entender benefícios e limitações.

**Local:** Notificações e Meu Perfil.

**Requisitos:** Reutilizar fluxo existente; evitar duplicação com diálogo; intervalo de repetição a definir; não acusar falta de contribuição.

**Dependências:** F18; GH-02; D08.

### Critérios de aceite
- [ ] Aluno vinculado não recebe novo convite.
- [ ] Aluno sem vínculo recebe orientação com link ao perfil segundo política aprovada.
- [ ] Desvinculação não apaga githubName; sem disparo em cada login.

**Indicador de utilidade:** Melhor cobertura sem incômodo. Validar qualitativamente em piloto, sem monitoramento individual adicional.
