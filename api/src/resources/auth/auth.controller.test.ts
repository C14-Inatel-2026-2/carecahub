import assert from 'node:assert/strict'
import { ArgumentsHost, BadRequestException, ExecutionContext } from '@nestjs/common'
import { METHOD_METADATA, PATH_METADATA, REDIRECT_METADATA } from '@nestjs/common/constants'
import { RequestMethod } from '@nestjs/common/enums'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { of } from 'rxjs'
import { describe, it, vi } from 'vitest'
import { AuthGuard } from '@/infra/auth.guard'
import { AllExceptionsFilter } from '@/infra/exceptions.filter'
import { LoggingInterceptor } from '@/infra/logging.interceptor'
import { env } from '@/providers/config/env'
import { CorrelationIdService } from '@/providers/correlation-id'
import { LoggerFactory } from '@/providers/logger/logger-factory.service'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'

describe('AuthController GitHub linking', () => {
  it('requires authentication for start and unlink routes', async () => {
    const authService = {} as AuthService
    const controller = new AuthController(authService)
    const guard = new AuthGuard({} as JwtService, authService, new Reflector())

    for (const [handler, method] of [
      [controller.startGithubLink, RequestMethod.POST],
      [controller.unlinkGithub, RequestMethod.DELETE],
    ] as const) {
      assert.equal(Reflect.getMetadata(PATH_METADATA, handler), 'github/link')
      assert.equal(Reflect.getMetadata(METHOD_METADATA, handler), method)
      assert.equal(await guard.canActivate(context(handler)), false)
    }
  })

  it('allows a cookie-free callback and redirects only to the configured profile', async () => {
    const completeGithubLink = vi.fn().mockResolvedValue('connected')
    const authService = { completeGithubLink } as unknown as AuthService
    const controller = new AuthController(authService)
    const guard = new AuthGuard({} as JwtService, authService, new Reflector())

    assert.equal(Reflect.getMetadata(PATH_METADATA, controller.githubCallback), 'github/callback')
    assert.equal(Reflect.getMetadata(METHOD_METADATA, controller.githubCallback), RequestMethod.GET)
    assert.ok(Reflect.getMetadata(REDIRECT_METADATA, controller.githubCallback))
    assert.equal(await guard.canActivate(context(controller.githubCallback)), true)
    const query = {
      code: 'github-code',
      state: 'callback-state',
      returnTo: 'https://elsewhere.invalid/',
    }
    const result = await controller.githubCallback(query)

    assert.deepEqual(result, { url: `${env.WEB_URL.replace(/\/$/, '')}/profile?github=connected` })
  })

  it('omits OAuth callback parameters from the request logs', () => {
    const log = vi.fn()
    const interceptor = new LoggingInterceptor({
      create: () => ({ log }),
    } as unknown as LoggerFactory)
    const routePath = '/auth/github/callback'
    const request = {
      method: 'GET',
      url: `${routePath}?state=private-state&code=private-code`,
      route: { path: routePath },
      path: routePath,
      headers: {},
    }

    interceptor
      .intercept(context(AuthController.prototype.githubCallback, request), {
        handle: () => of({}),
      })
      .subscribe()

    const logs = JSON.stringify(log.mock.calls)
    assert.ok(logs.includes(routePath))
    assert.ok(!logs.includes('private-state'))
    assert.ok(!logs.includes('private-code'))
  })

  it('omits OAuth callback parameters from exception logs and the error body', () => {
    const error = vi.fn()
    const json = vi.fn()
    const filter = new AllExceptionsFilter(
      { create: () => ({ error }) } as unknown as LoggerFactory,
      { getCorrelationId: () => 'correlation-id' } as CorrelationIdService,
    )
    const path = '/auth/github/callback'
    const request = { path, route: { path }, url: `${path}?state=private-state&code=private-code` }
    const host = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({ status: () => ({ json }) }),
      }),
    } as unknown as ArgumentsHost

    filter.catch(new BadRequestException(), host)

    assert.equal(json.mock.calls[0][0].path, path)
    assert.ok(!JSON.stringify(error.mock.calls).includes('private-state'))
    assert.ok(!JSON.stringify(error.mock.calls).includes('private-code'))
  })
})

function context(handler: (...args: never[]) => unknown, request: object = {}): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => AuthController,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
  } as unknown as ExecutionContext
}
