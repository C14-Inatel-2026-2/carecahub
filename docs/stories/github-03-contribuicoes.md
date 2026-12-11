# Plano 03 — Aprofundamento de contribuições

**Stories:** [GH-17–18](../../stories/github-05-epico.md) e GH-13 em [E03](../../stories/github-03-epico.md). Dependências: planos 01/02, D01/D02/D05. Não ampliar permissões do GitHub.

## Tarefas
- [ ] Definir janela de concentração (14 dias sugeridos), cobertura mínima, elegibilidade de grupos pequenos e denominador. Proposta: commits atribuídos a membros verificados / commits observados elegíveis para cobertura; percentual individual = commits do membro / total de commits identificados de membros. Não misturar reviews com commits no denominador. Confirmar política antes de ativar.
- [ ] Implementar atribuição por ID verificado; preservar categorias desconhecido/não membro; validar comportamento em desvinculação e mudanças de grupo conforme retenção. Não reatribuir histórico por login isolado.
- [ ] Consultar reviews REST paginadas; se necessário adicionar inscrição pull_request_review e persistência mínima, verificar permissões antes. Contar reviews submetidas por ID único, não comentários individuais; separar estados e excluir drafts pendentes da métrica de reviews realizadas.
- [ ] Implementar endpoints pessoais e restritos institucionais; filtros de período e escopo; impedir payload comparativo em qualquer rota de aluno.
- [ ] Criar seção Meu Perfil com contribuições pessoais e histórico; seção institucional com distribuição contextualizada sem ranking. Informar pair programming, squash, autoria desconhecida e trabalho externo ao código.
- [ ] Implementar sinal concentração >=60%, amostra >=10 commits identificados e cobertura suficiente. Mostrar período, denominador, tamanho do grupo e cobertura. Não notificar. Resolver/suprimir ao deixar de cumprir critérios.
- [ ] Testar 12/20 = 60%, 11/20 = 55%, amostra 9, cobertura insuficiente, grupo pequeno segundo política, SHA duplicado, autor desconhecido, usuário externo e revogação.
- [ ] Validar utilidade com professores/monitores e alunos; revisar linguagem e falso positivo antes de expandir piloto.

## Aceite e rollback
Todos critérios GH-13/17/18. Nenhuma nota, punição, score ou ranking; nenhuma nova permissão. Desativar sinal e endpoints individuais se houver falha de privacidade; conservar apenas dados permitidos pela política de retenção. Não habilitar concentração sem as decisões pendentes.
