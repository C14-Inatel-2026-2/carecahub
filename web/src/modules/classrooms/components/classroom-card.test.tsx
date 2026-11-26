import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { Classroom } from '@/types/classroom'
import { ClassroomCard } from './classroom-card'

const classroom: Classroom = {
  id: 'classroom-1',
  name: 'Turma A',
  semester: '2026.2',
  archivedAt: null,
  studentsCount: 24,
  groupsCount: 6,
  projectsCount: 4,
  deliveryRate: 75,
  commitsCount: 120,
}

describe('ClassroomCard', () => {
  it('renders the classroom metrics and links to its details', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ClassroomCard classroom={classroom} />
      </MemoryRouter>,
    )

    expect(html).toContain('Turma A · 2026.2')
    expect(html).toContain('24 alunos')
    expect(html).toContain('75% entregas')
    expect(html).toContain('href="/classrooms/classroom-1"')
  })
})
