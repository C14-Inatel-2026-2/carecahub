import assert from 'node:assert/strict'
import { ArgumentsHost, BadRequestException, ExecutionContext } from '@nestjs/common'
import { METHOD_METADATA, PATH_METADATA, REDIRECT_METADATA } from '@nestjs/common/constants'
import { RequestMethod } from '@nestjs/common/enums'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { Request, Response } from 'express'
import { of } from 'rxjs'
import { describe, it, vi } from 'vitest'
import { AuthGuard } from '@/infra/auth.guard'
import { AllExceptionsFilter } from '@/infra/exceptions.filter'
import { LoggingInterceptor } from '@/infra/logging.interceptor'
import { env } from '@/providers/config/env'
import { CorrelationIdService } from '@/providers/correlation-id'
import { LoggerFactory } from '@/providers/logger/logger-factory.service'
import { UserMetadata } from '@/types'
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

  it('sets a short-lived secure link-intent cookie while keeping the binding out of the JSON response', async () => {
    const authorizationUrl = 'https://github.com/login/oauth/authorize'
    const startGithubLink = vi
      .fn()
      .mockResolvedValue({ ok: true, authorizationUrl, linkIntent: 'binding' })
    const controller = new AuthController({ startGithubLink } as unknown as AuthService)
    const cookie = vi.fn()
    const user: UserMetadata = { userId: 'student-1', role: 'student', name: 'Student' }

    const result = await controller.startGithubLink(user, { cookie } as unknown as Response)

    assert.deepEqual(result, { ok: true, authorizationUrl })
    assert.deepEqual(cookie.mock.calls, [
      [
        '__Host-carecahub-github-link-intent',
        'binding',
        { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600_000 },
      ],
    ])
  })

  it('allows the dedicated link cookie without a CarecaHub session and always clears it on redirect', async () => {
    const completeGithubLink = vi
      .fn()
      .mockResolvedValueOnce('connected')
      .mockResolvedValueOnce('failed')
    const authService = { completeGithubLink } as unknown as AuthService
    const controller = new AuthController(authService)
    const guard = new AuthGuard({} as JwtService, authService, new Reflector())
    const request = {
      cookies: { '__Host-carecahub-github-link-intent': 'binding' },
    } as unknown as Request
    const clearCookie = vi.fn()
    const response = { clearCookie } as unknown as Response

    assert.equal(Reflect.getMetadata(PATH_METADATA, controller.githubCallback), 'github/callback')
    assert.equal(Reflect.getMetadata(METHOD_METADATA, controller.githubCallback), RequestMethod.GET)
    assert.ok(Reflect.getMetadata(REDIRECT_METADATA, controller.githubCallback))
    assert.equal(await guard.canActivate(context(controller.githubCallback, request)), true)
    const query = {
      code: 'github-code',
      state: 'callback-state',
      returnTo: 'https://elsewhere.invalid/',
    }
    const connected = await controller.githubCallback(query, request, response)
    const failed = await controller.githubCallback(query, {} as Request, response)

    assert.deepEqual(completeGithubLink.mock.calls, [
      [query, 'binding'],
      [query, undefined],
    ])
    const profile = `${env.WEB_URL.replace(/\/$/, '')}/profile`
    assert.deepEqual(connected, { url: `${profile}?github=connected` })
    assert.deepEqual(failed, { url: `${profile}?github=failed` })
    assert.deepEqual(
      clearCookie.mock.calls,
      Array.from({ length: 2 }, () => [
        '__Host-carecahub-github-link-intent',
        { httpOnly: true, secure: true, sameSite: 'lax', path: '/' },
      ]),
    )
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

  it.each([{ route: { path: '/auth/github/callback' }, path: '/auth/github/callback' }, {}])(
    'omits OAuth callback URL and exception details from logs and the error body (%j)',
    (route) => {
      const error = vi.fn()
      const json = vi.fn()
      const filter = new AllExceptionsFilter(
        { create: () => ({ error }) } as unknown as LoggerFactory,
        { getCorrelationId: () => 'correlation-id' } as CorrelationIdService,
      )
      const path = '/auth/github/callback'
      const originalUrl = '/AUTH/GITHUB/CALLBACK/?state=private-state&code=private-code'
      const request = { ...route, originalUrl, url: originalUrl }
      const host = {
        switchToHttp: () => ({
          getRequest: () => request,
          getResponse: () => ({ status: () => ({ json }) }),
        }),
      } as unknown as ArgumentsHost

      filter.catch(new BadRequestException(`Invalid OAuth callback: ${originalUrl}`), host)

      assert.equal(json.mock.calls[0][0].path, path)
      assert.ok(!JSON.stringify(error.mock.calls).includes('private-state'))
      for (const output of [error.mock.calls, json.mock.calls]) {
        const serialized = JSON.stringify(output)
        assert.ok(!serialized.includes('private-state'))
        assert.ok(!serialized.includes('private-code'))
        assert.ok(!serialized.includes('Invalid OAuth callback'))
      }
    },
  )
})

function context(handler: (...args: never[]) => unknown, request: object = {}): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => AuthController,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
  } as unknown as ExecutionContext
}
