import { ArrowLeft, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import useSWR from 'swr'
import { fetcher } from '@/api'
import { writer } from '@/api/writer'
import { ProfileDetails } from '@/components/profile-details'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { isMockAPIEnabled } from '@/mocks/config'
import { GitHubLinkDialog } from '@/modules/auth/dialogs/github-link-dialog'
import { useUser } from '@/stores/use-user'
import type { User } from '@/types/user'

const githubCallbackMessages = new Map([
  ['connected', 'Conta do GitHub conectada.'],
  ['cancelled', 'Conexão com o GitHub cancelada.'],
  ['conflict', 'Esta conta do GitHub já está vinculada a outro usuário.'],
  ['failed', 'Não foi possível conectar sua conta do GitHub. Tente novamente.'],
])

export function MyProfilePage() {
  const loggedUser = useUser((state) => state.user)
  const loadUser = useUser((state) => state.loadUser)
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const handledCallback = useRef<URLSearchParams>(null)
  const [githubFeedback, setGithubFeedback] = useState<{
    message: string
    isError: boolean
  }>()
  const [isDisconnectDialogOpen, setIsDisconnectDialogOpen] = useState(false)
  const [isDisconnecting, setIsDisconnecting] = useState(false)
  const {
    data: user,
    isLoading,
    error,
    mutate: refreshProfile,
  } = useSWR<User>(loggedUser?.id ? { url: `/users/${loggedUser.id}` } : null, fetcher<User>)
  const canManageGitHub =
    loggedUser?.role === 'student' &&
    (loggedUser.githubAppEnabled || loggedUser.githubConnected) &&
    !isMockAPIEnabled

  useEffect(() => {
    if (!canManageGitHub || handledCallback.current === searchParams) return

    const result = searchParams.get('github')
    const message = result && githubCallbackMessages.get(result)
    if (!message) return

    handledCallback.current = searchParams
    setGithubFeedback({
      message,
      isError: result === 'conflict' || result === 'failed',
    })
    const nextSearchParams = new URLSearchParams(searchParams)
    nextSearchParams.delete('github')
    setSearchParams(nextSearchParams, { replace: true })
    void loadUser()
    void refreshProfile().catch(() => undefined)
  }, [canManageGitHub, loadUser, refreshProfile, searchParams, setSearchParams])

  async function disconnectGitHub() {
    setIsDisconnecting(true)
    const result = await writer('DELETE /auth/github/link', {
      onErrorMessage: 'Não foi possível desconectar sua conta do GitHub. Tente novamente.',
    })

    if (result.ok) {
      setIsDisconnectDialogOpen(false)
      setGithubFeedback(undefined)
      await loadUser()
      void refreshProfile().catch(() => undefined)
      toast.success('Conta do GitHub desconectada.')
    }
    setIsDisconnecting(false)
  }

  return (
    <section className='w-full px-4 py-5 md:px-6 lg:px-8'>
      <Button type='button' variant='ghost' onClick={() => navigate(-1)}>
        <ArrowLeft />
        Voltar
      </Button>

      {githubFeedback && (
        <p
          role={githubFeedback.isError ? 'alert' : 'status'}
          className={`mx-auto mt-4 max-w-4xl text-sm ${githubFeedback.isError ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {githubFeedback.message}
        </p>
      )}

      {isLoading ? (
        <p className='mt-8 text-sm text-muted-foreground'>Carregando perfil…</p>
      ) : error ? (
        <p role='alert' className='mt-8 text-sm text-destructive'>
          Não foi possível carregar seu perfil. Tente novamente mais tarde.
        </p>
      ) : user ? (
        <ProfileDetails
          user={{ ...user, githubName: loggedUser?.githubName ?? user.githubName }}
          githubConnection={
            canManageGitHub && (
              <div className='flex flex-wrap items-center justify-between gap-3 border-b pb-4'>
                {loggedUser.githubConnected ? (
                  <>
                    <Badge variant='secondary'>Conexão verificada</Badge>
                    <Dialog
                      open={isDisconnectDialogOpen}
                      onOpenChange={(open, eventDetails) => {
                        if (isDisconnecting) {
                          eventDetails.cancel()
                          return
                        }

                        setIsDisconnectDialogOpen(open)
                      }}
                    >
                      <DialogTrigger render={<Button variant='outline' />}>
                        Desconectar GitHub
                      </DialogTrigger>
                      <DialogContent showCloseButton={false}>
                        <DialogHeader>
                          <DialogTitle>Desconectar GitHub</DialogTitle>
                          <DialogDescription>
                            O login público continuará visível no perfil. Você poderá verificar a
                            conta novamente quando quiser.
                          </DialogDescription>
                        </DialogHeader>
                        <DialogFooter>
                          <DialogClose
                            render={<Button variant='outline' />}
                            disabled={isDisconnecting}
                          >
                            Cancelar
                          </DialogClose>
                          <Button
                            type='button'
                            variant='destructive'
                            disabled={isDisconnecting}
                            onClick={() => void disconnectGitHub()}
                          >
                            {isDisconnecting ? 'Desconectando…' : 'Desconectar GitHub'}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </>
                ) : (
                  <>
                    <Badge variant='outline'>GitHub não conectado</Badge>
                    <GitHubLinkDialog />
                  </>
                )}
              </div>
            )
          }
        />
      ) : (
        <div className='mt-8 rounded-lg border bg-card p-8 text-center'>
          <UserRound className='mx-auto size-10 text-muted-foreground' />
          <h1 className='mt-4 text-lg font-medium'>Usuário não encontrado</h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            Não foi possível encontrar seu perfil.
          </p>
        </div>
      )}
    </section>
  )
}
