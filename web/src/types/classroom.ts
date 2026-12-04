import { z } from 'zod'

export const semesterSchema = z
  .string()
  .regex(/^\d{4}\.[12]$/, 'Informe o semestre no formato 2026.2.')
export const classroomSchema = z.object({
  name: z.string().trim().min(1).max(50),
  semester: semesterSchema,
})

export type ClassroomOption = { id: string; name: string; semester: string }
export type Classroom = ClassroomOption & {
  archivedAt: string | null
  studentsCount: number
  groupsCount: number
  projectsCount: number
  deliveryRate: number
  commitsCount: number
}
