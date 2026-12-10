# E02 — Evolução técnica

[Especificação geral](github-00-especificacao.md) · Estado: proposta para implementação.

## GH-07 — Evolução coletiva

**User story:** Como aluno ou equipe institucional, quero ver atividade por período, para compreender evolução sem ranking.

**Local:** Home aluno e detalhes; tendência nos cards institucionais.

**Requisitos:** Substituir gráfico individual da home; agregar commits únicos por repo/SHA e PRs integradas; informar escopo temporal e cobertura; permitir filtros de período e repo nos detalhes.

**Dependências:** F02/F08; GH-09.

### Critérios de aceite
- [ ] Mesmo SHA em duas branches do mesmo repo conta uma vez.
- [ ] Zero só aparece quando período tem cobertura suficiente.
- [ ] Aluno não recebe série quantitativa por colega, inclusive na API antiga.

**Indicador de utilidade:** Entendimento da evolução recente. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-08 — Linha do tempo contextual

**User story:** Como usuário autorizado, quero consultar acontecimentos técnicos e marcos acadêmicos, para preparar orientação e entender mudanças.

**Local:** Detalhes do projeto.

**Requisitos:** Mostrar pushes, PRs abertas/integradas/fechadas e entregas; autoria contextual; filtros e links; não inferir associação causal com entregas.

**Dependências:** F06; GH-09.

### Critérios de aceite
- [ ] Eventos de repos autorizados e marcos acadêmicos aparecem ordenados por tempo.
- [ ] Push distingue ator de autor do commit; autoria desconhecida permanece explícita.
- [ ] Não há exposição de nota ou entrega fora da autorização existente.

**Indicador de utilidade:** Menor necessidade de abrir todos os repos. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-09 — Processamento de eventos

**User story:** Como operador da integração, quero obter histórico confiável, para alimentar indicadores e notificações.

**Local:** Backend e diagnóstico operacional.

**Requisitos:** Normalizar push, pull_request, instalação e mudanças de seleção; deduplicar; reconciliar lacunas; manter estados monotônicos onde aplicável.

**Dependências:** F17; plano 02.

### Critérios de aceite
- [ ] Entrega duplicada não cria evento ou notificação adicional.
- [ ] Assinatura inválida é rejeitada; evento de repo fora do escopo não cria dados pedagógicos.
- [ ] Falha transitória é recuperável e não fica marcada como processada com sucesso.

**Indicador de utilidade:** Eventos consistentes e recuperáveis. Validar qualitativamente em piloto, sem monitoramento individual adicional.
