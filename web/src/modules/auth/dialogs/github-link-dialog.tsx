import { useState } from 'react'
import { writer } from '@/api/writer'
import { GitHubIcon } from '@/components/icons'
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

type GitHubLinkDialogProps =
  | { open: boolean; onOpenChange: (open: boolean) => void }
  | { open?: undefined; onOpenChange?: undefined }

export function GitHubLinkDialog({ open, onOpenChange }: GitHubLinkDialogProps) {
  const [isConnecting, setIsConnecting] = useState(false)

  async function connect() {
    setIsConnecting(true)
    const result = await writer('POST /auth/github/link')

    if (result.ok) {
      // Establish the callback cookie during a top-level visit to the API.
      const form = document.createElement('form')
      form.method = 'post'
      form.action = result.data.bootstrapUrl
      form.target = '_top'
      const ticket = document.createElement('input')
      ticket.type = 'hidden'
      ticket.name = 'ticket'
      ticket.value = result.data.ticket
      form.append(ticket)
      document.body.append(form)
      form.submit()
      form.remove()
    } else {
      setIsConnecting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen, eventDetails) => {
        if (isConnecting) {
          eventDetails.cancel()
          return
        }

        onOpenChange?.(nextOpen)
      }}
    >
      {open === undefined && (
        <DialogTrigger render={<Button variant='outline' />}>Conectar GitHub</DialogTrigger>
      )}
      <DialogContent showCloseButton={false} className='md:max-w-2xl!'>
        <DialogHeader className='flex flex-col items-center justify-center gap-4'>
          <div className='flex flex-row gap-3 items-center justify-center'>
            <img src='/carecahub.png' alt='' className='size-11 object-contain' />
            ...
            <GitHubIcon className='size-10' />
          </div>
          <DialogTitle>Vincular conta do GitHub</DialogTitle>
          <DialogDescription className='w-full! max-w-full!'>
            Vincule sua conta para confirmar a autoria das suas contribuições e habilitar futuras
            integrações com o GitHub no CarecaHub.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant='outline' />} disabled={isConnecting}>
            Agora não
          </DialogClose>
          <Button type='button' disabled={isConnecting} onClick={() => void connect()}>
            {isConnecting ? 'Vinculando…' : 'Vincular GitHub'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
