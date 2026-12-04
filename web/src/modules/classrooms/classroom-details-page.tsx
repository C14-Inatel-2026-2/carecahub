import { Archive, ArrowLeft } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useGet } from '@/api'
import { writer } from '@/api/writer'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { appRoutes } from '@/router/routes'

export function ClassroomDetailsPage() {
  const { classroomId } = useParams()
  const navigate = useNavigate()
  const { data: classroom, mutate } = useGet('/classrooms/:id', classroomId)
  if (!classroom)
    return <main className='p-6 text-sm text-muted-foreground'>Carregando turma…</main>
  const currentClassroom = classroom
  async function archive() {
    if (!window.confirm('Arquivar esta turma? Os alunos e o histórico serão preservados.')) return
    const result = await writer('PATCH /classrooms/:id/archive', {
      params: { id: currentClassroom.id },
      body: undefined,
      silent: true,
    })
    if (result.ok) {
      await mutate()
      navigate(appRoutes.classrooms)
    }
  }
  const metrics = [
    ['Alunos', currentClassroom.studentsCount],
    ['Grupos', currentClassroom.groupsCount],
    ['Projetos', currentClassroom.projectsCount],
    ['Entregas', `${currentClassroom.deliveryRate}%`],
    ['Commits', currentClassroom.commitsCount],
  ]
  return (
    <section className='w-full px-4 py-5 md:px-6 lg:px-8'>
      <Link
        to={appRoutes.classrooms}
        className='inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground'
      >
        <ArrowLeft className='size-4' />
        Turmas
      </Link>
      <header className='mt-5 flex items-start justify-between gap-4'>
        <div>
          <h1 className='text-xl font-semibold'>{currentClassroom.name}</h1>
          <p className='text-sm text-muted-foreground'>Semestre {currentClassroom.semester}</p>
        </div>
        {!currentClassroom.archivedAt && (
          <Button variant='outline' onClick={archive}>
            <Archive />
            Arquivar turma
          </Button>
        )}
      </header>
      <div className='mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5'>
        {metrics.map(([label, value]) => (
          <Card key={String(label)}>
            <CardHeader>
              <CardTitle className='text-sm text-muted-foreground'>{label}</CardTitle>
            </CardHeader>
            <CardContent className='text-2xl font-semibold'>{value}</CardContent>
          </Card>
        ))}
      </div>
    </section>
  )
}
