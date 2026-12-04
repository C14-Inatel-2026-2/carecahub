import { LoaderCircle } from 'lucide-react'
import { useEffect } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { HolographicCard } from '@/components/holographic-card'
import { appRoutes } from '@/router/routes'
import { useUser } from '@/stores/use-user'

const loadingDelay = 800

function safeDestination(destination: string | null) {
  return destination?.startsWith('/') &&
    !destination.startsWith('//') &&
    destination !== appRoutes.authLoading
    ? destination
    : appRoutes.home
}

export function authLoadingRoute(destination: string | null) {
  return `${appRoutes.authLoading}?next=${encodeURIComponent(safeDestination(destination))}`
}

export function AuthLoadingPage() {
  const user = useUser((state) => state.user)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const destination = safeDestination(searchParams.get('next'))

  useEffect(() => {
    if (!user) return

    const timeout = window.setTimeout(() => {
      navigate(destination, { replace: true })
    }, loadingDelay)

    return () => window.clearTimeout(timeout)
  }, [destination, navigate, user])

  if (!user) return <Navigate to={appRoutes.login} replace />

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
        <HolographicCard />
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
