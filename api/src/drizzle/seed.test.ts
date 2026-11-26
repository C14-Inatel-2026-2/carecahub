import { describe, expect, it } from 'vitest'
import { groupsSeed, seedClassrooms, studentsSeed } from './seed'

describe('seed classrooms', () => {
  it('assigns every seeded student and group to a seeded classroom', () => {
    const classroomIds = new Set(seedClassrooms.map((classroom) => classroom.id))
    const studentsById = new Map(studentsSeed.map((student) => [student.id, student]))

    expect(seedClassrooms).toEqual([
      expect.objectContaining({ name: 'A', semester: '2026.2' }),
      expect.objectContaining({ name: 'B', semester: '2026.2' }),
    ])
    expect(studentsSeed.every((student) => classroomIds.has(student.classroomId))).toBe(true)
    expect(
      groupsSeed.every(
        (group) => studentsById.get(group.leaderId)?.classroomId === group.classroomId,
      ),
    ).toBe(true)
  })
})
