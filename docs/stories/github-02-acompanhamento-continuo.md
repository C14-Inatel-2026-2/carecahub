# Plano 02 — Acompanhamento contínuo e notificações

**Stories:** [GH-07–09](../../stories/github-02-epico.md), [GH-10–12](../../stories/github-03-epico.md), [GH-14–16](../../stories/github-04-epico.md). GH-13 fica na fase 3. Depende do plano 01 e decisões D05–D08/D10/D11 conforme funcionalidade.

## Incremento 2A — processamento e reconciliação
- [ ] Definir retenção e política de revogação; validar semântica de movimentação e início da cobertura.
- [ ] Criar migrações aditivas para estado, eventos, commits e PRs estritamente necessários; índices e unicidade conforme plano 00.
- [ ] Estender registro de entregas com estado pending/processing/processed/ignored/failed conforme compatibilidade com schema atual; preservar campos operacionais.
- [ ] Validar HMAC/raw body e escopo; persistir envelope normalizado mínimo em transação com dedupe antes de confirmar recebimento. Se não for possível persistir, devolver falha sem declarar sucesso. Implementar recuperação de pendências com claim atômico/lease no PostgreSQL, retry com backoff e limite, sem broker.
- [ ] Processar push e ações PR em transações; atualizar estado idempotentemente, registrar eventos relevantes, diferenciar autoria. Registrar sucesso apenas após commit; em falha manter recuperabilidade. Evitar I/O GitHub demorado dentro da transação.
- [ ] Implementar backfill limitado e reconciliação REST periódica; paginar branches/commits/PRs, tratar payload truncado e eventos perdidos. Não gerar notificações de eventos históricos recuperados sem política explícita.
- [ ] Criar testes de duplicidade, corrida entre workers/instâncias, falha entre gravações, lease expirado, eventos fora de ordem, rate limit e reinício. Monitorar lag e falhas.

## Incremento 2B — evolução técnica
- [ ] Implementar agregação por período e repo/SHA, PRs integradas e cobertura; distinguir data do commit e observação do push.
- [ ] Implementar feed paginado com eventos e marcos do banco acadêmico, preservando permissões de entregas; não associar causalmente eventos a atividades.
- [ ] Substituir placeholder/gráfico antigo pela evolução coletiva na Home; adicionar seção técnica reutilizável nos detalhes e tendência nos cards institucionais.
- [ ] Testar filtros, timezones, limite de período, projeto multirepo, cobertura parcial, repos removidos e autoria desconhecida.

## Incremento 2C — critérios e central
- [ ] Implementar configurações globais persistidas e auditáveis: 5 dias, 60%, 10 commits, 8 dias; janela de concentração pendente. Validar editor autorizado.
- [ ] Implementar avaliador periódico interno (scheduler já existente se houver, caso contrário adicionar solução NestJS mínima), com lock/claim para múltiplas instâncias. Não depender de acesso do usuário para detectar inatividade.
- [ ] Criar máquina de estados de sinais: abrir uma vez por episódio, resolver quando condição deixa de existir, suprimir quando cobertura insuficiente/recesso. Definir carência e frescor antes de ativar.
- [ ] Implementar contexto de prazo com consulta às atividades e situação da entrega do grupo, sem alterar avaliação. Central proposta na home institucional, confirmar D03.
- [ ] Exibir sinais e links no contexto institucional, sem score e sem enviar sinais individuais ao aluno. Não habilitar concentração até plano 03.

## Incremento 2D — notificações
| Gatilho | Destinatários | Chave lógica |
|---|---|---|
| review_requested direto | aluno verificado solicitado e autorizado | evento + PR + reviewer |
| closed merged=true | integrantes autorizados do grupo | repo + PR + merge + destinatário |
| sinal inatividade aberto | professor e monitor autorizados | episódio + destinatário |
| repo previamente acessível fica indisponível (confirmado) | líder, professor, monitor | episódio repo + destinatário |
| instalação suspensa/removida | administrador autorizado | episódio instalação + destinatário |
| aluno ativo sem vínculo | próprio aluno | política de convite + destinatário |
- [ ] Reutilizar serviço de notificações; gravar fato e notificação na mesma transação quando possível; se serviço não suporta, usar registro de intenção durável com chave única e retry idempotente. Não assumir outbox existente.
- [ ] Resolver destinatários no contexto autorizado no processamento; revalidar autorização na leitura; deduplicar papéis sobrepostos. Não enviar avisos de fechamento sem merge, concentração, recuperação ou prazo.
- [ ] Implementar intervalo de convite e agrupamento de merges após D08; não duplicar diálogo existente; evitar avisos em massa por falha global. Sem avisos por push/commit.
- [ ] Testar transição, repetição, recuperação silenciosa, revogação e mudança de parâmetros; verificar ausência de notificações em backfill.

## Aceite e rollout
Passar critérios das stories citadas e testes do plano 00. Primeiro habilitar processamento/reconciliação em piloto; conferir cobertura e discrepâncias; depois gráficos e sinais; por último notificações. Definir periodicidade e limites com dados reais. Rollback desativa emissão, avaliador e consumidor conforme necessidade, preservando registros e impedindo disparo duplicado ao reativar.
