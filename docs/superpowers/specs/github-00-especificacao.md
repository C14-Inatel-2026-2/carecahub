# Integração GitHub — especificação funcional

**Estado:** proposta derivada do discovery, não implementada.  
**Escopo:** projetos acadêmicos ativos, repositórios autorizados pela instalação institucional.

## Objetivo
Reduzir a lacuna de visibilidade entre entregas, apoiar orientação semanal e dar utilidade direta ao aluno, sem substituir avaliação humana nem impor metodologia de desenvolvimento.

## Requisitos transversais
- RF-01: aluno consulta somente seu contexto autorizado; monitor, professor e administrador consultam somente contextos institucionais autorizados. Administrador não ganha permissão de avaliar entregas.
- RF-02: disponibilizar visão coletiva (A), individual restrita (B) e autoria contextual (D); aluno consulta seus indicadores pessoais, nunca um comparativo quantitativo de colegas.
- RF-03: preservar atividades, entregas, notas e fluxo acadêmico atuais; nenhuma associação obrigatória entre PR/commit e atividade. Não criar evidências diretamente no detalhe da entrega nesta versão.
- RF-04: oferecer consulta, notificações e atualização interna de fatos técnicos; nenhuma escrita externa.
- RNF-01: manter Metadata, Contents e Pull requests em leitura; token de instalação somente no servidor, cookie HttpOnly para sessão CarecaHub; nenhum PAT ou token OAuth do aluno persistido.
- RNF-02: autorização no backend em toda leitura e mutação; não aceitar ID de projeto/repositório como prova de acesso; restringir a interseção entre autorização acadêmica, projeto ativo e instalação.
- RNF-03: distinguir dados disponíveis, parciais, desatualizados, indisponíveis e zero observado; informar cobertura, período e instante de atualização.
- RNF-04: minimizar armazenamento; não persistir diffs, conteúdo de arquivos, emails de autores ou payloads integrais por padrão; não registrar segredos nos logs. Definir retenção e expurgo antes de habilitar histórico persistido.
- RNF-05: paginação, limites de concorrência, tratamento de rate limit, falhas parciais e reconciliação; nenhuma chamada GitHub por card sem controle de fan-out.
- RNF-06: métricas não representam qualidade, esforço, horas trabalhadas ou nota; nenhuma classificação automática, ranking, streak ou punição.

## Inventário e rastreabilidade
| Épico | Stories | Funcionalidades |
|---|---|---|
| E01 — Visibilidade imediata | GH-01 a GH-06 | F01, F03, F05, F07, F08, F14–F16 |
| E02 — Evolução técnica | GH-07 a GH-09 | F02, F06, F17 |
| E03 — Acompanhamento pedagógico | GH-10 a GH-13 | F10, F11, F12, F13, F19 |
| E04 — Notificações | GH-14 a GH-16 | F18 |
| E05 — Contribuições pessoais e pedagógicas | GH-17 a GH-18 | F04, F09 |

## Decisões confirmadas
- Home aluno: revisões solicitadas e evolução coletiva (substitui gráfico por integrante).
- Meu Projeto: vínculo verificado nos membros e cards de repositório enriquecidos.
- Meu Perfil: contribuições pessoais. Detalhes do projeto: seção técnica compartilhada com autorização diferenciada.
- Projetos institucional: cards enriquecidos; central pedagógica aprovada, posição exata pendente.
- Configuração global: 5 dias sem movimentação, 60% de concentração, mínimo 10 commits, antecedência de entrega 8 dias.
- Notificações habilitadas: revisão solicitada, merge, ausência de movimentação, repositório indisponível, instalação problemática, aluno sem vínculo.

## Decisões ainda abertas
| ID | Questão | Proposta não aprovada / efeito |
|---|---|---|
| D01 | Janela de concentração | 14 dias configuráveis; bloquear ativação do sinal até definição |
| D02 | Cobertura mínima de autoria e grupos pequenos | definir limiar e população elegível; não ativar sinal sem validação |
| D03 | Localização central | home institucional sugerida |
| D04 | Períodos dos gráficos | 7/14/30 dias sugeridos |
| D05 | Retenção e desvinculação | política de expurgo, acesso histórico e reatribuição antes da persistência |
| D06 | Reconciliação e frescor | definir frequência, orçamento API, TTL e janela de tolerância |
| D07 | Recesso e início de observação | definir calendário e carência antes de alertas de inatividade |
| D08 | Convites e merges | intervalo de repetição e agrupamento; evitar duplicidade |
| D09 | Visibilidade de sinais ao aluno | não expor sinais pedagógicos até aprovação |
| D10 | Configuração global | administrador como editor sugerido, confirmar autorização |
| D11 | Semântica de commits e movimentação | propostas técnicas no plano 00; validar cobertura antes de exibir histórico |

## Fora do escopo
Issues, Actions, equipes como reviewers, IA sobre código, snapshots de entregas, associações automáticas PR–atividade, critérios adaptativos, escrita no GitHub. Não adicionar permissões para estes itens sem novo discovery.

## Planos
Consultar `../superpowers/plans/github-00-arquitetura.md` e planos numerados 01–03. Os nomes de entidades e rotas são propostas, não descrições do código atual.
