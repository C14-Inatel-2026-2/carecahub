import assert from 'node:assert/strict'
import { JwtService } from '@nestjs/jwt'
import axios from 'axios'
import { DrizzleQueryError } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GitHubService } from '@/providers/github/github.service'
import { GitHubAppService } from '@/providers/github/github-app.service'
import { ErrKeys, type UserMetadata } from '@/types'
import { QueryResult } from '@/utils/mocks/query-result.mock'
import { RepositoryService } from './repository.service'

const githubDefaults: Pick<GitHubService, 'getRepositoryFromUrl' | 'getInstalledRepository'> = {
  getRepositoryFromUrl: async () => ({ success: false, errKey: 'error', message: 'error' }),
  getInstalledRepository: async () => null,
}

afterEach(() => vi.restoreAllMocks())

function createService(results: unknown[], githubService = githubDefaults) {
  const next = () => new QueryResult(results.shift())
  const db = {
    select: next,
    insert: next,
    update: next,
    transaction: async (operation: (tx: unknown) => unknown) => operation(db),
  }
  const database = { db }
  const loggerFactory = { create: () => ({ log() {}, info() {}, error() {} }) }
  return new RepositoryService(database as never, githubService as never, loggerFactory as never)
}

const repositoryId = '48d513dc-5a9e-4f13-9c13-ee27589bb7eb'
const projectId = 'a761f798-c361-4a22-ab01-244dd3b4124a'
const groupId = 'bf81f281-b616-48a7-8391-2f31624b01a0'
const ownerId = '2ed79018-20fe-4fc2-982c-aecb12d32fb0'
const student = (userId = 'member-id') =>
  ({ userId, name: 'Member', role: 'student' }) as UserMetadata

const input = { url: 'https://github.com/acme/api', ownerId, projectId }
const repositoryRecord = {
  id: repositoryId,
  url: input.url,
  githubRepositoryId: null,
  ownerId,
  projectId,
  owner: {
    id: ownerId,
    groupId,
    name: 'Owner',
    registration: 123,
    githubName: 'owner',
    classroom: 'A1',
    email: 'owner@example.com',
    role: 'student' as const,
    status: 'active' as const,
    two_factor: false,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    deletedAt: null,
  },
  project: {
    id: projectId,
    groupId,
    projectName: 'CarecaHub',
    repositoryType: 'multirepo' as const,
  },
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  deletedAt: null,
}

describe('RepositoryService.upsert', () => {
  it('registers a group repository outside the installation without a GitHub ID', async () => {
    const values = vi.spyOn(QueryResult.prototype, 'values')
    const service = createService([
      [{ id: projectId, groupId }],
      [{ groupId }],
      [{ id: ownerId, groupId, status: 'active' }],
      [],
      [{ id: projectId }],
      [{ id: repositoryId }],
      [repositoryRecord],
    ])

    const result = await service.upsert(input, student())

    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.ownerId, ownerId)
      assert.equal(result.projectId, projectId)
      assert.equal(result.owner.name, 'Owner')
      assert.equal(result.githubIntegrated, false)
    }
    expect(values).toHaveBeenCalledWith({ ...input, githubRepositoryId: null })
  })

  it('persists the exact installed GitHub ID and exposes only its integration status', async () => {
    const values = vi.spyOn(QueryResult.prototype, 'values')
    const getInstalledRepository = vi.fn().mockResolvedValue({ id: '9007199254740999' })
    const service = createService(
      [
        [{ id: projectId, groupId }],
        [{ groupId }],
        [{ id: ownerId, groupId, status: 'active' }],
        [],
        [{ id: projectId }],
        [{ id: repositoryId }],
        [{ ...repositoryRecord, githubRepositoryId: 9007199254740999n }],
      ],
      { ...githubDefaults, getInstalledRepository },
    )

    const result = await service.upsert(input, student())

    expect(getInstalledRepository).toHaveBeenCalledWith(input.url)
    expect(values).toHaveBeenCalledWith({ ...input, githubRepositoryId: 9007199254740999n })
    expect(result).toMatchObject({ ok: true, githubIntegrated: true })
    expect(result).not.toHaveProperty('githubRepositoryId')
  })

  it('clears the previous GitHub ID when the submitted URL is outside the installation', async () => {
    const set = vi.spyOn(QueryResult.prototype, 'set')
    const getInstalledRepository = vi.fn().mockResolvedValue(null)
    const url = 'https://github.com/other/api'
    const service = createService(
      [
        [{ ...repositoryRecord, githubRepositoryId: 123n }],
        [{ groupId }],
        [{ id: projectId, groupId }],
        [{ groupId }],
        [{ id: ownerId, groupId, status: 'active' }],
        [],
        [{ id: projectId }],
        [{ id: repositoryId }],
        [{ ...repositoryRecord, url }],
      ],
      { ...githubDefaults, getInstalledRepository },
    )

    const result = await service.upsert({ ...input, id: repositoryId, url }, student())

    expect(getInstalledRepository).toHaveBeenCalledWith(url)
    expect(set).toHaveBeenCalledWith({
      ...input,
      url,
      githubRepositoryId: null,
      updatedAt: expect.any(Date),
    })
    expect(result).toMatchObject({ ok: true, url, githubIntegrated: false })
  })

  it('updates the owner without overwriting a concurrently changed repository URL or GitHub ID', async () => {
    const set = vi.spyOn(QueryResult.prototype, 'set')
    const getInstalledRepository = vi.fn()
    const service = createService(
      [
        [{ ...repositoryRecord, githubRepositoryId: 123n }],
        [{ groupId }],
        [{ id: projectId, groupId }],
        [{ groupId }],
        [{ id: ownerId, groupId, status: 'active' }],
        [],
        [{ id: projectId }],
        [{ id: repositoryId }],
        [{ ...repositoryRecord, url: 'https://github.com/acme/renamed', githubRepositoryId: 456n }],
      ],
      { ...githubDefaults, getInstalledRepository },
    )

    const result = await service.upsert({ ...input, id: repositoryId }, student())

    expect(getInstalledRepository).not.toHaveBeenCalled()
    expect(set).toHaveBeenCalledWith({
      ownerId,
      projectId,
      updatedAt: expect.any(Date),
    })
    expect(result).toMatchObject({
      ok: true,
      url: 'https://github.com/acme/renamed',
      githubIntegrated: true,
    })
  })

  it('returns a generic save error when a database error contains the bound GitHub ID', async () => {
    const getInstalledRepository = vi.fn().mockResolvedValue({ id: '9007199254740999' })
    const service = createService(
      [
        [{ id: projectId, groupId }],
        [{ groupId }],
        [{ id: ownerId, groupId, status: 'active' }],
        [],
        [{ id: projectId }],
        new DrizzleQueryError('insert into Repository', [9007199254740999n]),
      ],
      { ...githubDefaults, getInstalledRepository },
    )

    await expect(service.upsert(input, student())).resolves.toEqual({
      ok: false,
      errKey: ErrKeys.internalServerError,
    })
  })

  it('returns a conflict when the GitHub ID already belongs to a different URL', async () => {
    const getInstalledRepository = vi.fn().mockResolvedValue({ id: '123' })
    const duplicateIdError = Object.assign(new Error('duplicate GitHub ID'), { code: '23505' })
    const service = createService(
      [
        [{ id: projectId, groupId }],
        [{ groupId }],
        [{ id: ownerId, groupId, status: 'active' }],
        [],
        [{ id: projectId }],
        new DrizzleQueryError('insert into Repository', [123n], duplicateIdError),
      ],
      { ...githubDefaults, getInstalledRepository },
    )

    await expect(service.upsert(input, student())).resolves.toEqual({
      ok: false,
      errKey: ErrKeys.alreadyExists,
    })
  })

  it('does not restore a GitHub mapping when the project is removed during the lookup', async () => {
    const insert = vi.spyOn(QueryResult.prototype, 'values')
    const getInstalledRepository = vi.fn().mockResolvedValue({ id: '123' })
    const service = createService(
      [
        [{ id: projectId, groupId }],
        [{ groupId }],
        [{ id: ownerId, groupId, status: 'active' }],
        [],
        [],
      ],
      { ...githubDefaults, getInstalledRepository },
    )

    await expect(service.upsert(input, student())).resolves.toEqual({
      ok: false,
      errKey: ErrKeys.notFound,
    })
    expect(getInstalledRepository).toHaveBeenCalledWith(input.url)
    expect(insert).not.toHaveBeenCalled()
  })

  it('does not move a repository after its source project is removed during the lookup', async () => {
    const set = vi.spyOn(QueryResult.prototype, 'set')
    const destinationId = '845ba72f-d62d-4d01-944a-abd6e042bd1c'
    const destinationGroupId = '2a6808e3-ee22-478c-a704-3ba1c1a6cd03'
    const admin: UserMetadata = { userId: 'admin-id', name: 'Admin', role: 'admin' }
    const url = 'https://github.com/acme/moved'
    const results: unknown[] = [
      [{ ...repositoryRecord, githubRepositoryId: 123n }],
      [{ id: destinationId, groupId: destinationGroupId }],
      [{ id: ownerId, groupId: destinationGroupId, status: 'active' }],
      [],
    ]
    const getInstalledRepository = vi.fn(async () => {
      // The source project was soft-deleted during the lookup. Only the destination can be locked.
      results.push(
        [{ id: destinationId }],
        [{ id: repositoryId }],
        [
          {
            ...repositoryRecord,
            projectId: destinationId,
            project: {
              ...repositoryRecord.project,
              id: destinationId,
              groupId: destinationGroupId,
            },
            url,
            githubRepositoryId: 456n,
          },
        ],
      )
      return { id: '456' }
    })
    const service = createService(results, { ...githubDefaults, getInstalledRepository })

    await expect(
      service.upsert({ ...input, id: repositoryId, projectId: destinationId, url }, admin),
    ).resolves.toEqual({
      ok: false,
      errKey: ErrKeys.notFound,
    })
    expect(getInstalledRepository).toHaveBeenCalledWith(url)
    expect(set).not.toHaveBeenCalled()
  })

  it('rejects an owner that is not an active member of the project group', async () => {
    const service = createService([
      [{ id: projectId, groupId }],
      [{ groupId }],
      [{ id: ownerId, groupId: 'other-group', status: 'active' }],
    ])

    const result = await service.upsert(input, student())

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.invalidPayload })
  })

  it('forbids a student outside the project group', async () => {
    const service = createService([[{ id: projectId, groupId }], []])

    const result = await service.upsert(input, student('outsider-id'))

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.forbidden })
  })

  it('rejects a second active repository for a monorepo project', async () => {
    const service = createService([
      [{ id: projectId, groupId, repositoryType: 'monorepo' }],
      [{ groupId }],
      [{ id: ownerId, groupId, status: 'active' }],
      [{ id: 'existing-repository' }],
    ])

    const result = await service.upsert(input, student())

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.resourceInUse })
  })

  it('rejects moving a repository to a monorepo project that already has one', async () => {
    const service = createService([
      [repositoryRecord],
      [{ groupId }],
      [{ id: 'target-project', groupId, repositoryType: 'monorepo' }],
      [{ groupId }],
      [{ id: ownerId, groupId, status: 'active' }],
      [{ id: 'existing-repository' }],
    ])

    const result = await service.upsert(
      { ...input, id: repositoryId, projectId: 'target-project' },
      student(),
    )

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.resourceInUse })
  })
})

describe('RepositoryService.findOne', () => {
  it('excludes clone credentials and nested GitHub repositories from the endpoint DTO', async () => {
    const originalAdapter = axios.defaults.adapter
    const appService = new GitHubAppService(new JwtService())
    vi.spyOn(appService, 'getInstallationToken').mockResolvedValue('test-installation-token')
    const githubService = new GitHubService({ info() {}, error() {} } as never, appService)
    axios.defaults.adapter = async (config) => ({
      data:
        config.url === '/repos/acme/api'
          ? {
              id: 123,
              name: 'api',
              fork: true,
              default_branch: 'main',
              temp_clone_token: 'test-clone-credential',
              parent: { id: 2, temp_clone_token: 'test-parent-credential' },
              source: { id: 3, temp_clone_token: 'test-source-credential' },
            }
          : [],
      headers: {},
      status: 200,
      statusText: 'OK',
      config,
    })

    try {
      const service = createService([[repositoryRecord], [{ groupId }]], githubService)
      const result = await service.findOne(repositoryId, student())

      expect(result).toMatchObject({ ok: true, details: { id: 123, name: 'api', fork: true } })
      if (!result.ok) throw new Error('Repository request failed')
      expect(result.details).not.toHaveProperty('temp_clone_token')
      expect(result.details).not.toHaveProperty('parent')
      expect(result.details).not.toHaveProperty('source')
      expect(JSON.stringify(result.details)).not.toContain('-credential')
    } finally {
      axios.defaults.adapter = originalAdapter
    }
  })
})

describe('RepositoryService.remove', () => {
  it('forbids a regular member from deleting a repository', async () => {
    const service = createService([[{ id: repositoryId, groupId }], [{ leaderId: 'leader-id' }]])

    const result = await service.remove(repositoryId, student())

    assert.deepEqual(result, { ok: false, errKey: ErrKeys.forbidden })
  })

  it('releases the GitHub ID when the leader soft deletes a repository', async () => {
    const set = vi.spyOn(QueryResult.prototype, 'set')
    const service = createService([
      [{ id: repositoryId, groupId }],
      [{ leaderId: 'leader-id' }],
      [],
    ])

    const result = await service.remove(repositoryId, student('leader-id'))

    assert.deepEqual(result, { ok: true })
    expect(set).toHaveBeenCalledWith({
      githubRepositoryId: null,
      deletedAt: expect.any(Date),
      updatedAt: expect.any(Date),
    })
  })
})
