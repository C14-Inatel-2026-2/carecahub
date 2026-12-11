import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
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
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'

describe('AuthController GitHub linking', () => {
  const state = 'a'.repeat(43)
  const stateDigest = createHash('sha256').update(state).digest('hex')
  const cookieName = `__Host-carecahub-github-link-intent-${stateDigest}`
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

  it('sets the host-only intent during top-level bootstrap and redirects with GET to GitHub', async () => {
    const authorizationUrl = 'https://github.com/login/oauth/authorize'
    const bootstrapGithubLink = vi.fn().mockResolvedValue({
      ok: true,
      authorizationUrl,
      linkIntent: 'binding',
      stateDigest,
    })
    const controller = new AuthController({ bootstrapGithubLink } as unknown as AuthService)
    const cookie = vi.fn()
    const response = { cookie } as unknown as Response
    const headers = {
      origin: new URL(env.WEB_URL).origin,
      'sec-fetch-mode': 'navigate',
      'sec-fetch-dest': 'document',
    }
    const ticket = 't'.repeat(43)
    for (const invalidHeaders of [
      { ...headers, origin: 'https://other.onrender.com' },
      { ...headers, 'sec-fetch-dest': 'iframe' },
      { ...headers, 'sec-fetch-mode': 'cors' },
      { ...headers, origin: undefined },
    ]) {
      const result = await controller.bootstrapGithubLink(
        ticket,
        { headers: invalidHeaders } as unknown as Request,
        response,
      )
      assert.equal(new URL(result.url).searchParams.get('github'), 'failed')
    }
    assert.equal(bootstrapGithubLink.mock.calls.length, 0)
    assert.equal(cookie.mock.calls.length, 0)
    const result = await controller.bootstrapGithubLink(
      ticket,
      { headers } as unknown as Request,
      response,
    )
    assert.deepEqual(
      Reflect.getMetadata(REDIRECT_METADATA, controller.bootstrapGithubLink).statusCode,
      303,
    )
    assert.deepEqual(result, { url: authorizationUrl })
    assert.deepEqual(cookie.mock.calls, [
      [
        cookieName,
        'binding',
        { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600_000 },
      ],
    ])
  })

  it('allows the dedicated link cookie without a CarecaHub session and clears only consumed intents', async () => {
    const completeGithubLink = vi
      .fn()
      .mockResolvedValueOnce({ status: 'connected', intentConsumed: true })
      .mockResolvedValueOnce({ status: 'failed', intentConsumed: false })
      .mockResolvedValueOnce({ status: 'failed', intentConsumed: true })
    const authService = { completeGithubLink } as unknown as AuthService
    const controller = new AuthController(authService)
    const guard = new AuthGuard({} as JwtService, authService, new Reflector())
    const request = {
      cookies: { [cookieName]: 'binding' },
    } as unknown as Request
    const clearCookie = vi.fn()
    const response = { clearCookie } as unknown as Response

    assert.equal(Reflect.getMetadata(PATH_METADATA, controller.githubCallback), 'github/callback')
    assert.equal(Reflect.getMetadata(METHOD_METADATA, controller.githubCallback), RequestMethod.GET)
    assert.ok(Reflect.getMetadata(REDIRECT_METADATA, controller.githubCallback))
    assert.equal(await guard.canActivate(context(controller.githubCallback, request)), true)
    const query = {
      code: 'github-code',
      state,
      returnTo: 'https://elsewhere.invalid/',
    }
    const connected = await controller.githubCallback(query, request, response)
    const newerState = 'b'.repeat(43)
    const newerDigest = createHash('sha256').update(newerState).digest('hex')
    const newerCookie = `__Host-carecahub-github-link-intent-${newerDigest}`
    const newerRequest = { cookies: { [newerCookie]: 'newer-binding' } } as unknown as Request
    const older = await controller.githubCallback(query, newerRequest, response)
    assert.deepEqual(clearCookie.mock.calls, [
      [cookieName, { httpOnly: true, secure: true, sameSite: 'lax', path: '/' }],
    ])
    const newerQuery = { ...query, state: newerState }
    const failedAfterConsumption = await controller.githubCallback(
      newerQuery,
      newerRequest,
      response,
    )

    assert.deepEqual(completeGithubLink.mock.calls, [
      [query, 'binding'],
      [query, undefined],
      [newerQuery, 'newer-binding'],
    ])
    const profile = `${env.WEB_URL.replace(/\/$/, '')}/profile`
    assert.deepEqual(connected, { url: `${profile}?github=connected` })
    assert.deepEqual(older, { url: `${profile}?github=failed` })
    assert.deepEqual(failedAfterConsumption, { url: `${profile}?github=failed` })
    assert.deepEqual(
      clearCookie.mock.calls,
      [cookieName, newerCookie].map((name) => [
        name,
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
      originalUrl: `https://api.example.test${routePath}?state=private-state&code=private-code`,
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

  it.each([
    {
      requestFields: { route: { path: '/auth/github/callback' }, path: '/auth/github/callback' },
      origin: '',
    },
    { requestFields: {}, origin: '' },
    { requestFields: {}, origin: 'https://api.example.test' },
  ])(
    'omits OAuth callback URL and exception details from logs and the error body (%j)',
    ({ requestFields, origin }) => {
      const error = vi.fn()
      const json = vi.fn()
      const filter = new AllExceptionsFilter(
        { create: () => ({ error }) } as unknown as LoggerFactory,
        { getCorrelationId: () => 'correlation-id' } as CorrelationIdService,
      )
      const path = '/auth/github/callback'
      const originalUrl = `${origin}/AUTH/GITHUB/CALLBACK/?state=private-state&code=private-code`
      const request = { ...requestFields, originalUrl, url: originalUrl }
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
        assert.ok(!serialized.includes('https://api.example.test'))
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
