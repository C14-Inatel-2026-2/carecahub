import assert from 'node:assert/strict'
import { projects, repositories } from '@db'
import { describe, expect, it, vi } from 'vitest'
import { ErrKeys, type UserMetadata } from '@/types'
import { QueryResult } from '@/utils/mocks/query-result.mock'
import { ProjectService } from './project.service'

function createService(
  results: unknown[],
  githubResults: unknown[] = [],
  contributorResults: unknown[][] = [],
) {
  const next = () => new QueryResult(results.shift())
  const db = { select: next, insert: next, update: vi.fn(next), transaction: vi.fn() }
  db.transaction.mockImplementation(async (operation) => operation(db))
  const database = { db }
  const gitHubService = {
    getRepositoryFromUrl: async () => githubResults.shift(),
    getRepositoryContributors: async () => contributorResults.shift() ?? [],
    getUserDetails: async () => ({
      login: 'member',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1',
      profileUrl: 'https://github.com/member',
      bio: null,
      createdAt: '2020-01-01T00:00:00.000Z',
      publicRepos: 1,
    }),
  }
  const loggerFactory = { create: () => ({ log() {}, info() {}, error() {} }) }
  const service = new ProjectService(
    database as never,
    gitHubService as never,
    loggerFactory as never,
  )
  return Object.assign(service, { db })
}

const projectId = '48d513dc-5a9e-4f13-9c13-ee27589bb7eb'
const groupId = 'a761f798-c361-4a22-ab01-244dd3b4124a'
const student = (userId = 'member-id') =>
  ({ userId, name: 'Member', role: 'student' }) as UserMetadata
const admin = { userId: 'admin-id', name: 'Admin', role: 'admin' } as UserMetadata

const input = {
  name: 'CarecaHub',
  description: 'Plataforma de projetos',
  technologies: ['typescript'],
  usesOtherTechnology: false,
  otherTechnology: '',
  dependencyManager: 'pnpm',
  otherDependencyManager: '',
  versionControl: 'git',
  otherVersionControl: '',
  repositoryType: 'multirepo' as const,
}

const projectRecord = {
  id: projectId,
  groupId,
  projectName: input.name,
  description: input.description,
  technologies: input.technologies,
  usesOtherTechnology: input.usesOtherTechnology,
  otherTechnology: null,
  dependencyManager: input.dependencyManager,
  otherDependencyManager: null,
  versionControl: input.versionControl,
  otherVersionControl: null,
  repositoryType: input.repositoryType,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
  deletedAt: null,
}

describe('ProjectService.upsert', () => {
  it('allows a group member to create the group project', async () => {
    const service = createService([
      [{ groupId, status: 'active' }],
      [{ id: groupId }],
      [],
      [],
      [{ id: projectId }],
      [projectRecord],
      [],
    ])

    const result = await service.upsert(input, student())

    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.groupId, groupId)
      assert.equal(result.projectName, input.name)
      assert.equal(result.description, input.description)
    }
  })

  it('forbids a teacher from creating a project', async () => {
    const service = createService([])

    const result = await service.upsert(input, {
      userId: 'teacher-id',
      name: 'Teacher',
      role: 'teacher',
    })

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.forbidden })
  })

  it('forbids a student from editing another group project', async () => {
    const service = createService([[projectRecord], []])

    const result = await service.upsert({ ...input, id: projectId }, student('outsider-id'))

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.forbidden })
  })
})

describe('ProjectService.findOne', () => {
  it('returns active group members with their GitHub details', async () => {
    const repositories = [
      {
        id: 'repo-1',
        url: 'https://github.com/acme/web',
        ownerId: 'member-id',
        projectId,
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
      },
      {
        id: 'repo-2',
        url: 'https://github.com/acme/api',
        ownerId: 'member-id',
        projectId,
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
      },
    ]
    const service = createService(
      [
        [projectRecord],
        repositories,
        [
          {
            id: 'member-id',
            groupId,
            name: 'Group Member',
            registration: 1234,
            githubName: 'member',
            classroomId: 'classroom-a1',
            email: 'member@example.com',
            role: 'student',
            status: 'active',
            two_factor: false,
            createdAt: new Date('2026-01-01'),
            updatedAt: new Date('2026-01-01'),
            deletedAt: null,
          },
        ],
      ],
      [
        { success: true, commitCount: 12, branches: [{ name: 'main' }, { name: 'dev' }] },
        { success: true, commitCount: 8, branches: [{ name: 'main' }] },
      ],
    )

    const result = await service.findOne(projectId, admin)

    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.commitCount, 20)
      assert.equal(result.branchCount, 3)
      assert.deepEqual(result.tags, ['multirepo'])
      assert.deepEqual(result.members, [
        {
          id: 'member-id',
          groupId,
          name: 'Group Member',
          registration: 1234,
          githubName: 'member',
          classroomId: 'classroom-a1',
          email: 'member@example.com',
          role: 'student',
          status: 'active',
          twoFactor: false,
          createdAt: new Date('2026-01-01'),
          updatedAt: new Date('2026-01-01'),
          deletedAt: undefined,
          gitHubDetails: {
            login: 'member',
            avatarUrl: 'https://avatars.githubusercontent.com/u/1',
            profileUrl: 'https://github.com/member',
            bio: null,
            createdAt: '2020-01-01T00:00:00.000Z',
            publicRepos: 1,
          },
        },
      ])
    }
  })

  it('forbids a student from another group from reading a project', async () => {
    const service = createService([
      [projectRecord],
      [{ groupId: 'another-group-id', status: 'active' }],
    ])

    const result = await service.findOne(projectId, student('outsider-id'))

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.forbidden })
  })
})

describe('ProjectService.findOneByName', () => {
  it('returns an authorized project by its unique name', async () => {
    const service = createService([[projectRecord], [], []])

    const result = await service.findOneByName('CarecaHub', admin)

    assert.equal(result.ok, true)
    if (result.ok) assert.equal(result.id, projectId)
  })

  it('does not expose a project by name to a student from another group', async () => {
    const service = createService([
      [projectRecord],
      [{ groupId: 'another-group-id', status: 'active' }],
    ])

    const result = await service.findOneByName('CarecaHub', student('outsider-id'))

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.forbidden })
  })
})

describe('ProjectService.getContributionSummary', () => {
  it('sums repository commits for each active group member', async () => {
    const service = createService(
      [
        [projectRecord],
        [{ url: 'https://github.com/acme/web' }, { url: 'https://github.com/acme/api' }],
        [
          { id: 'member-id', name: 'Member', githubName: 'member' },
          { id: 'second-member-id', name: 'Second member', githubName: 'second-member' },
          { id: 'third-member-id', name: 'Third member', githubName: null },
        ],
      ],
      [],
      [
        [
          { login: 'member', commits: 4 },
          { login: 'external', commits: 10 },
        ],
        [{ login: 'MEMBER', commits: 7 }],
      ],
    )

    const result = await service.getContributionSummary(projectId, admin)

    assert.deepEqual(result, {
      ok: true,
      data: [
        { userId: 'member-id', name: 'Member', githubName: 'member', commits: 11 },
        {
          userId: 'second-member-id',
          name: 'Second member',
          githubName: 'second-member',
          commits: 0,
        },
        { userId: 'third-member-id', name: 'Third member', githubName: null, commits: 0 },
      ],
    })
  })
})

describe('ProjectService.updateAppearance', () => {
  it('allows an active group member to save visual settings', async () => {
    const service = createService([
      [projectRecord],
      [{ groupId, status: 'active' }],
      [],
      [projectRecord],
      [],
      [],
    ])

    const result = await service.updateAppearance(
      projectId,
      {
        iconUrl: 'https://example.com/icon.png',
        thumbnailUrl: 'https://example.com/thumbnail.png',
        mainColor: '#12AB34',
      },
      student(),
    )

    assert.equal(result.ok, true)
    if (result.ok) assert.deepEqual(result.members, [])
  })

  it('forbids a user outside the project group', async () => {
    const service = createService([
      [projectRecord],
      [{ groupId: 'another-group', status: 'active' }],
    ])
    const result = await service.updateAppearance(
      projectId,
      { mainColor: '#12AB34' },
      student('outsider'),
    )
    assert.deepEqual(result, { ok: false, errKey: ErrKeys.forbidden })
  })
})

describe('ProjectService.remove', () => {
  it('forbids a regular member from deleting the project', async () => {
    const service = createService([[{ id: projectId, groupId }], [{ leaderId: 'leader-id' }]])

    const result = await service.remove(projectId, student('member-id'))

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.forbidden })
  })

  it('soft deletes the project and releases its repository GitHub IDs in the same transaction', async () => {
    const service = createService([
      [{ id: projectId, groupId }],
      [{ leaderId: 'leader-id' }],
      [],
      [],
    ])
    const set = vi.spyOn(QueryResult.prototype, 'set')

    try {
      const result = await service.remove(projectId, student('leader-id'))

      assert.deepEqual(result, { ok: true })
      expect(service.db.transaction).toHaveBeenCalledOnce()
      expect(service.db.update.mock.calls).toEqual([[projects], [repositories]])
      expect(set).toHaveBeenLastCalledWith({
        githubRepositoryId: null,
        updatedAt: expect.any(Date),
      })
    } finally {
      set.mockRestore()
    }
  })
})

describe('ProjectService.findAll', () => {
  it('returns an empty list for a student without a group', async () => {
    const service = createService([[{ groupId: null, status: 'active' }]])

    const result = await service.findAll({ skip: 0, take: 10 } as never, student())

    assert.deepEqual(result, { ok: true, totalCount: 0, data: [] })
  })
})
