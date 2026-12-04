# Tela transitória de carregamento após autenticação

## Intenção

Criar uma transição visual breve entre o login ou a confirmação de cadastro e
a área autenticada, comunicando que os dados da pessoa usuária estão sendo
preparados.

## Objetivos

- Exibir uma tela responsiva com fundo `bg-card` e gradiente radial azul,
  centralizado na parte inferior, como o gradiente da tela de login.
- Centralizar o `HolographicCard`, um indicador de carregamento e a mensagem
  “Aguarde um momento, estamos carregando seus dados...”, em
  `muted-foreground`.
- Manter a tela visível por pelo menos 800 ms e então encaminhar à rota
  originalmente solicitada, ou à página inicial.
- Usar a transição tanto depois do login quanto depois da confirmação de
  cadastro.

## Fora de escopo

- Não aguardar artificialmente as requisições independentes da home.
- Não mudar o carregamento de sessão existente do `AuthLayout`.
- Não criar animações decorativas além do indicador de carregamento padrão.

## Abordagens consideradas

1. Reutilizar o estado de carregamento do `AuthLayout`: descartada porque não
   aparece de forma confiável depois de um login bem-sucedido.
2. Criar uma rota transitória dedicada: escolhida; centraliza a interface e
   preserva o destino da pessoa usuária para login e cadastro.
3. Renderizar a tela dentro do login: descartada por duplicar lógica e não
   cobrir a confirmação de cadastro.

## Implementação proposta

- Adicionar `appRoutes.authLoading` e uma rota pública correspondente.
- Criar `AuthLoadingPage` em `web/src/modules/auth/`, que usa um temporizador
  de 800 ms e redireciona com `replace` para um destino seguro informado por
  query string, com fallback para a home.
- Após autenticar, login e cadastro passam `next` (quando houver) para essa
  rota em vez de navegar diretamente para a aplicação.
- Caso a rota seja acessada sem pessoa usuária autenticada, ela redireciona ao
  login para não se tornar uma porta de entrada para a área privada.

## Validação

- Testar o redirecionamento para o destino seguro e o fallback para a home.
- Verificar typecheck, testes focados e formatação dos arquivos alterados.
