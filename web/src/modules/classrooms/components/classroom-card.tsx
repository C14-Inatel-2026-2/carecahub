import { Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { classroomDetailsRoute } from '@/router/routes'
import type { Classroom } from '@/types/classroom'

export function ClassroomCard({ classroom }: { classroom: Classroom }) {
  return (
    <Link to={classroomDetailsRoute(classroom.id)}>
      <Card className='h-full transition-colors hover:bg-muted/40'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2 text-base'>
            <Users className='size-4' />
            {classroom.name} · {classroom.semester}
          </CardTitle>
        </CardHeader>
        <CardContent className='grid grid-cols-2 gap-3 text-sm'>
          <span>{classroom.studentsCount} alunos</span>
          <span>{classroom.groupsCount} grupos</span>
          <span>{classroom.projectsCount} projetos</span>
          <span>{classroom.deliveryRate}% entregas</span>
          <span>{classroom.commitsCount} commits</span>
        </CardContent>
      </Card>
    </Link>
  )
}
