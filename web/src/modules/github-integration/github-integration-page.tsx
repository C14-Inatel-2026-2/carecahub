import { useState } from 'react'
import { fetcher, useGet } from '@/api'
import { writer } from '@/api/writer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type {
  GitHubIntegrationStatus,
  GitHubRepositorySyncResult,
} from '@/types/github-integration'

const installationStateLabels = {
  unknown: 'Aguardando confirmação',
  active: 'Ativa',
  suspended: 'Suspensa',
  removed: 'Removida',
  restored: 'Restabelecida',
} satisfies Record<GitHubIntegrationStatus['installationState'], string>

const syncStatusLabels = {
  integrated: 'Integrado',
  outsideInstallation: 'Fora da instalação',
  error: 'Erro na sincronização',
} satisfies Record<GitHubRepositorySyncResult['status'], string>

export function GitHubIntegrationPage() {
  const { data: status, error, isLoading, mutate } = useGet('/github/integration')
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncBlocked, setSyncBlocked] = useState(false)
  const [syncFailed, setSyncFailed] = useState(false)
  const [syncResults, setSyncResults] = useState<GitHubRepositorySyncResult[]>()

  async function syncRepositories() {
    if (!status?.installationOperational || syncBlocked || isSyncing) return

    setIsSyncing(true)
    setSyncFailed(false)
    setSyncResults(undefined)

    try {
      const result = await writer('POST /github/integration/repositories/sync', { silent: true })
      if (!result.ok) {
        setSyncFailed(true)
        setSyncBlocked(true)
        const refreshed = await fetcher<GitHubIntegrationStatus>({
          url: '/github/integration',
        }).catch(() => undefined)
        if (refreshed) {
          await mutate(refreshed, false)
          if (refreshed.installationOperational) setSyncBlocked(false)
        }
        return
      }

      setSyncResults(result.data.data)
      await mutate()
    } finally {
      setIsSyncing(false)
    }
  }

  return (
    <section className='w-full space-y-5 px-4 py-5 md:px-6 lg:px-8'>
      <header className='flex flex-wrap items-center justify-between gap-3'>
        <h1 className='text-2xl font-semibold'>Integração GitHub</h1>
        <Button
          type='button'
          disabled={isSyncing || syncBlocked || !status?.installationOperational}
          onClick={syncRepositories}
        >
          {isSyncing ? 'Sincronizando…' : 'Sincronizar repositórios'}
        </Button>
      </header>

      {isLoading && <p role='status'>Carregando integração…</p>}
      {error && <p role='alert'>Não foi possível carregar o estado da integração.</p>}
      {syncFailed && <p role='alert'>Não foi possível sincronizar os repositórios.</p>}

      {status && (
        <>
          <Card>
            <CardContent>
              <dl className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
                <div>
                  <dt className='text-muted-foreground'>Instalação</dt>
                  <dd className='mt-1'>
                    <Badge variant={status.installationOperational ? 'default' : 'secondary'}>
                      {status.installationConfigured
                        ? installationStateLabels[status.installationState]
                        : 'Não configurada'}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className='text-muted-foreground'>Última entrega</dt>
                  <dd className='mt-1'>
                    {status.lastWebhookAt ? (
                      <time dateTime={status.lastWebhookAt}>
                        {new Date(status.lastWebhookAt).toLocaleString('pt-BR')}
                      </time>
                    ) : (
                      'Nenhuma entrega recebida'
                    )}
                  </dd>
                </div>
                <div>
                  <dt className='text-muted-foreground'>Integrados</dt>
                  <dd className='mt-1 font-semibold tabular-nums'>{status.integratedCount}</dd>
                </div>
                <div>
                  <dt className='text-muted-foreground'>Pendentes</dt>
                  <dd className='mt-1 font-semibold tabular-nums'>
                    {status.pendingRepositories.length}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2 id='github-pending-repositories'>Repositórios pendentes</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {status.pendingRepositories.length > 0 ? (
                <ul
                  aria-labelledby='github-pending-repositories'
                  className='divide-y divide-border'
                >
                  {status.pendingRepositories.map(({ id, url }) => (
                    <li key={id} className='py-2 wrap-anywhere'>
                      {url ? (
                        <a
                          className='underline underline-offset-4'
                          href={url}
                          target='_blank'
                          rel='noreferrer'
                        >
                          {url}
                        </a>
                      ) : (
                        <>
                          <span>{id}</span>
                          <span className='ml-2 text-muted-foreground'>URL indisponível</span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className='text-muted-foreground'>Nenhum repositório pendente</p>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {syncResults && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 id='github-sync-results'>Resultado da sincronização</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {syncResults.length > 0 ? (
              <ul aria-labelledby='github-sync-results' className='divide-y divide-border'>
                {syncResults.map(({ repositoryId, url, status }) => (
                  <li
                    key={repositoryId}
                    className='flex flex-wrap items-center justify-between gap-2 py-2'
                  >
                    <span className='wrap-anywhere'>{url ?? 'URL indisponível'}</span>
                    <Badge variant={status === 'error' ? 'destructive' : 'secondary'}>
                      {syncStatusLabels[status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className='text-muted-foreground'>Nenhum repositório para sincronizar</p>
            )}
          </CardContent>
        </Card>
      )}
    </section>
  )
}
