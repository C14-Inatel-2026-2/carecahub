import { describe, expect, it } from 'vitest'
import { createUserSchema, manageableRolesByRole } from './user'

const student = {
  name: 'Aluno de Teste',
  registration: 123456,
  githubName: 'aluno-teste',
  email: 'aluno@example.com',
  password: 'SenhaForte123!',
  role: 'student' as const,
}

describe('student creation', () => {
  it('requires a classroom and only exposes students to teachers and mentors', () => {
    expect(createUserSchema.safeParse(student).success).toBe(false)
    expect(
      createUserSchema.safeParse({
        ...student,
        classroomId: '48d513dc-5a9e-4f13-9c13-ee27589bb7eb',
      }).success,
    ).toBe(true)
    expect(manageableRolesByRole.teacher).toEqual(['student'])
    expect(manageableRolesByRole.mentor).toEqual(['student'])
  })
})
