import { type ExecutionContext, RequestMethod } from '@nestjs/common'
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants'
import { Reflector } from '@nestjs/core'
import { describe, expect, it } from 'vitest'
import { RolesGuard } from '@/infra/roles.guard'
import { GitHubIntegrationController } from './github-integration.controller'

describe('GitHubIntegrationController', () => {
  it.each(['getStatus', 'syncRepositories'] as const)('limits %s to staff roles', (method) => {
    const handler = GitHubIntegrationController.prototype[method]
    const guard = new RolesGuard(new Reflector())
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(RolesGuard)

    for (const role of ['admin', 'teacher', 'mentor', 'student']) {
      const context = {
        getHandler: () => handler,
        switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
      } as unknown as ExecutionContext
      expect(guard.canActivate(context)).toBe(role !== 'student')
    }
  })

  it('registers GET status and a static POST synchronization route', () => {
    const { getStatus, syncRepositories } = GitHubIntegrationController.prototype
    expect(Reflect.getMetadata(PATH_METADATA, GitHubIntegrationController)).toBe(
      'github/integration',
    )
    expect(Reflect.getMetadata(PATH_METADATA, getStatus)).toBe('/')
    expect(Reflect.getMetadata(METHOD_METADATA, getStatus)).toBe(RequestMethod.GET)
    expect(Reflect.getMetadata(PATH_METADATA, syncRepositories)).toBe('repositories/sync')
    expect(Reflect.getMetadata(METHOD_METADATA, syncRepositories)).toBe(RequestMethod.POST)
  })
})
