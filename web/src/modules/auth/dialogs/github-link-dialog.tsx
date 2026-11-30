import { useState } from 'react'
import { writer } from '@/api/writer'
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
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Conectar GitHub</DialogTitle>
          <DialogDescription>
            Conecte sua conta para confirmar a autoria das suas contribuições e habilitar futuras
            integrações com o GitHub no CarecaHub.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant='outline' />} disabled={isConnecting}>
            Agora não
          </DialogClose>
          <Button type='button' disabled={isConnecting} onClick={() => void connect()}>
            {isConnecting ? 'Conectando…' : 'Conectar GitHub'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
