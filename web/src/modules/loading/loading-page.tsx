import { LoaderCircle } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useVisualEffectsEnabled } from '@/lib/visual-effects'

const HolographicCard = lazy(() =>
  import('@/components/holographic-card').then(({ HolographicCard }) => ({
    default: HolographicCard,
  }))
)

export function LoadingPage() {
  const visualEffectsEnabled = useVisualEffectsEnabled()

  return (
    <main className='relative grid min-h-svh place-items-center overflow-hidden bg-card px-4 py-8'>
      <div
        aria-hidden='true'
        className='absolute inset-0'
        style={{
          backgroundImage:
            'radial-gradient(circle at bottom, color-mix(in srgb, var(--highlight) 25%, transparent), transparent 70%)',
        }}
      />
      <section className='relative z-10 flex w-full max-w-sm flex-col items-center gap-6 text-center'>
        {visualEffectsEnabled && (
          <Suspense fallback={null}>
            <HolographicCard />
          </Suspense>
        )}
        <LoaderCircle
          aria-label='Carregando dados'
          className='size-6 animate-spin text-highlight'
          role='status'
        />
        <p className='text-sm text-muted-foreground'>
          Aguarde um momento, estamos carregando seus dados...
        </p>
      </section>
    </main>
  )
}
