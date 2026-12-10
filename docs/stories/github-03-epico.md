# E03 — Acompanhamento pedagógico

[Especificação geral](github-00-especificacao.md) · Estado: proposta para implementação.

## GH-10 — Configuração global

**User story:** Como administrador autorizado, quero ajustar critérios institucionais, para adaptar acompanhamento sem deployment.

**Local:** Configurações institucionais; local a confirmar.

**Requisitos:** Persistir defaults 5 dias, 60%, 10 commits, 8 dias; validar limites; auditar mudança; janela de concentração depende de D01.

**Dependências:** F13; D01/D10.

### Critérios de aceite
- [ ] Valores inválidos não persistem; acesso sem autorização é negado.
- [ ] Alteração válida afeta avaliações futuras com versão registrada.
- [ ] Configuração não dispara tempestade de notificações retroativas.

**Indicador de utilidade:** Ajustes sem alteração de código. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-11 — Sinal de ausência de movimentação

**User story:** Como professor ou monitor, quero ver projetos com 5 dias sem movimentação observada, para iniciar conversa de orientação.

**Local:** Central, cards e detalhes.

**Requisitos:** Usar limite global e cobertura confiável; suspender em indisponibilidade, carência ou recesso definido; resolver ao observar movimentação.

**Dependências:** F10; GH-09/10; D06/D07/D11.

### Critérios de aceite
- [ ] Dado limite atingido e cobertura completa/fresca, abrir um sinal.
- [ ] Dada falha, repositório ausente ou histórico insuficiente, não afirmar inatividade.
- [ ] Nova movimentação resolve sinal sem alterar nota ou entrega.

**Indicador de utilidade:** Sinais considerados pertinentes na orientação. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-12 — Central pedagógica e prazos

**User story:** Como papel institucional autorizado, quero consultar sinais e próximos marcos, para priorizar conversas.

**Local:** Central pedagógica; localização pendente.

**Requisitos:** Exibir sinais de ausência, concentração quando habilitada, cobertura e indisponibilidade; destacar atividades dentro de 8 dias ainda não entregues pelo grupo; links aos detalhes.

**Dependências:** F12/F19; GH-10/11/13.

### Critérios de aceite
- [ ] Prazo dentro da janela e grupo sem entrega ativa aparece; arquivado/encerrado ou entregue não aparece neste recorte.
- [ ] Não atribuir score ou ranking; estados insuficientes ficam explícitos.
- [ ] A central respeita escopo e não substitui área operacional.

**Indicador de utilidade:** Preparação de orientação mais rápida. Validar qualitativamente em piloto, sem monitoramento individual adicional.

## GH-13 — Sinal de concentração

**User story:** Como professor ou monitor autorizado, quero contextualizar distribuição observada, para orientar divisão de responsabilidades.

**Local:** Central e detalhes restritos.

**Requisitos:** Usar percentual >=60% e >=10 commits identificados; período e cobertura mínima pendentes; exibir denominador, número de membros e limites; sem notificação.

**Dependências:** F11; GH-10/18; D01/D02.

### Critérios de aceite
- [ ] Abaixo da amostra ou cobertura mínima, não abrir sinal.
- [ ] Com critérios válidos e 12 de 20 commits de um membro, apresentar 60% e contexto.
- [ ] Não habilitar antes de D01/D02; aluno não recebe sinal nem comparativo.

**Indicador de utilidade:** Sinais validados como úteis em conversa. Validar qualitativamente em piloto, sem monitoramento individual adicional.
