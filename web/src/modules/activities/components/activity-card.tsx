import { ClipboardCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { activityDetailsRoute } from '@/router/routes'
import type { Activity } from '@/types/activity'

export function ActivityCard({ activity }: { activity: Activity }) {
  return (
    <Button
      className='flex h-fit flex-col gap-2 rounded-sm border border-border/70 bg-card p-5 shadow-lg/40 shadow-muted-foreground/10 hover:shadow-lg/60 hover:shadow-muted-foreground/30 text-foreground items-start justify-start'
      render={<Link to={activityDetailsRoute(activity.id)} />}
      variant='card'
      nativeButton={false}
    >
      <div className='flex w-full items-start justify-between gap-3'>
        <div className='flex min-w-0 items-center gap-3'>
          <div className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-highlight-soft text-highlight-soft-foreground'>
            <ClipboardCheck className='size-5' />
          </div>
          <h2 className='truncate font-medium'>{activity.title}</h2>
        </div>
      </div>
      <p className='line-clamp-2 text-left text-sm text-muted-foreground'>{activity.description}</p>
      <div className='flex flex-wrap gap-2 text-xs text-muted-foreground'>
        <span>
          {activity.submissionType === 'both'
            ? 'Links e arquivos'
            : activity.submissionType === 'links'
              ? 'Links'
              : 'Arquivos PDF'}
        </span>
        <span>
          {activity.allowLateSubmissions
            ? 'Entrega em atraso permitida'
            : 'Entrega em atraso bloqueada'}
        </span>
        <span>
          {activity.attachments.length ? `${activity.attachments.length} anexo(s)` : 'Sem anexos'}
        </span>
        <span>
          Prazo:{' '}
          {new Date(activity.dueAt).toLocaleDateString('pt-BR', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </span>
      </div>
      <span className='sr-only'>Ver detalhes</span>
    </Button>
  )
}
