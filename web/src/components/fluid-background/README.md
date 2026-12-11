# CarecaHub — FluidBackground

Componente React + TypeScript para Vite, inspirado no exemplo [Interactive Fluid](https://vgpu.sh/examples/fluid), da Vercel Labs. Implementação independente, sem `vgpu`, WebGPU, dependências npm ou alterações no `vite.config.ts`. Usa Canvas 2D e uma simulação de fluido em CPU (advecção semi-Lagrangiana, confinamento de vorticidade e projeção de pressão aproximada por Jacobi). Não é uma cópia do shader original e a resolução e aparência não são idênticas.

## Integração

Copie somente a pasta `FluidBackground/` para `src/components/` do seu frontend. Todos os cinco arquivos dessa pasta são necessários. A importação de CSS já está no componente.

```tsx
import { FluidBackground } from '@/components/FluidBackground';

export default function LoginPage() {
  return (
    <FluidBackground mode="viewport">
      <main className="flex min-h-dvh items-center justify-center">
        {/* Seu formulário de login */}
      </main>
    </FluidBackground>
  );
}
```

Para uma seção, use `mode="section"` (padrão). A altura é determinada pelo conteúdo; se não houver conteúdo, defina uma altura ou `minHeight`.

```tsx
<FluidBackground mode="section" style={{ minHeight: 420, borderRadius: 16 }}>
  <div>Conteúdo da seção</div>
</FluidBackground>
```

O modo `viewport` fixa o fundo ao viewport, mantendo o conteúdo rolável. Evite um ancestral com `transform`, `filter` ou `contain: paint`, pois isso pode alterar o comportamento de `position: fixed`. Use um wrapper que englobe a página inteira e deixe o fundo dos elementos internos transparente ou semitransparente. O componente não altera margens, tipografia ou estilos globais.

## Configuração

Edite `FLUID_CONFIG`, em `fluid.config.ts`. `colors` deve conter ao menos duas cores hexadecimais de seis dígitos; `background` também deve ser hexadecimal de seis dígitos. `opacity` controla a intensidade do canvas; `overlayOpacity` escurece o fundo para preservar a legibilidade. `ambient: false` desativa emissão automática (o efeito aparece ao movimentar o ponteiro); `interactive={false}` desativa entrada de mouse/toque. Reduza `resolution` e `maxFps` para diminuir o uso da CPU, especialmente em celulares. O padrão é 144 células no maior eixo e limite de 40 FPS, não uma garantia de taxa real.

| Prop | Padrão | Função |
|---|---|---|
| children | — | Conteúdo sobre o fundo |
| mode | section | section ou viewport |
| interactive | true | Interação com mouse/toque |
| className | — | Classes CSS do wrapper |
| style | — | Estilo do wrapper |

O canvas não captura cliques e o toque não bloqueia a rolagem. O loop é pausado quando invisível ou quando a aba está oculta; respeita `prefers-reduced-motion` por padrão. O resize recria a malha e reinicia o fluido; desmontar remove observadores, listeners e animação. Evite muitas instâncias simultâneas em dispositivos lentos.

## Teste

Motor TypeScript compilado em modo strict. Testes em Chromium com markup equivalente ao JSX, incluindo interação, alterações de pixels, preenchimento do input, clique e cancelamento do loop. Não foi executado o build React/Vite completo neste ambiente, que não tem acesso ao registro npm.

`preview.html` é uma demonstração HTML independente gerada com o motor compilado; abra diretamente em um navegador. Não é necessário copiá-la para seu frontend.

## Referência original

Se quiser comparar com o código WebGPU oficial, a documentação disponibiliza `npx vgpu examples pull fluid --out ./fluid`. A página pública descreve a simulação original, mas não foi possível acessar o código-fonte completo nesta sessão.
