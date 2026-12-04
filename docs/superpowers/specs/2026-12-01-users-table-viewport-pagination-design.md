# Paginação Adaptativa da Tabela de Usuários

## Intenção

A lista de usuários deve caber integralmente na área restante do painel de conteúdo, sem criar rolagem vertical na tabela. A paginação deve permanecer no rodapé visível e exibir somente a quantidade de linhas que cabe naquele espaço.

## Decisões

- A página mede a altura da área reservada à tabela com `ResizeObserver`.
- O tamanho da página é `max(1, floor((altura disponível - cabeçalho - rodapé) / altura da linha))`.
- A consulta a `/users` recebe `skip`, `take`, `search`, papéis e turma; não haverá mais o limite fixo de 100 registros nem filtro local da página atual.
- A tabela é um contêiner flexível sem overflow vertical: a área das linhas ocupa o espaço restante e o rodapé fica ao final do componente.
- A seleção manual de itens por página será removida nessa tela, pois o tamanho é determinado pela área disponível.

## Fora de escopo

- Alterar a paginação de outras listas, como monitores.
- Alterar o contrato ou a autorização de `GET /users`.
