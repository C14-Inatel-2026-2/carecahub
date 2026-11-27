import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { type ExecutionContext, type RawBodyRequest, RequestMethod } from '@nestjs/common'
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants'
import { Reflector } from '@nestjs/core'
import type { JwtService } from '@nestjs/jwt'
import type { Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { AuthGuard } from '@/infra/auth.guard'
import { IS_PUBLIC_KEY } from '@/infra/public.decorator'
import type { AuthService } from '@/resources/auth/auth.service'
import { headersDictionary } from '@/types'
import {
  GitHubWebhookController,
  githubWebhookRawBody,
  isGitHubWebhookRequest,
} from './github-webhook.controller'
import type { GitHubWebhookService } from './github-webhook.service'

describe('GitHubWebhookController', () => {
  it('registers the webhook POST without API-secret or session guards', () => {
    const handler = GitHubWebhookController.prototype.receive

    expect(Reflect.getMetadata(PATH_METADATA, GitHubWebhookController)).toBe('/github/webhooks')
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(RequestMethod.POST)
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true)
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toBeUndefined()
    expect(Reflect.getMetadata(GUARDS_METADATA, GitHubWebhookController)).toBeUndefined()
  })

  it('skips session handling in the global guard before webhook signature validation', async () => {
    const readCookies = vi.fn(() => ({
      [headersDictionary.accessToken]: 'expired-access',
      [headersDictionary.refreshToken]: 'valid-refresh',
    }))
    const request: Partial<Request> = {
      get cookies() {
        return readCookies()
      },
    }
    const response = new ServerResponse(new IncomingMessage(new Socket()))
    const verifyAsync = vi.fn(async (token: string) => {
      if (token === 'expired-access') throw new Error('Expired JWT')
      return { userId: 'test-user' }
    })
    const refresh = vi.fn().mockResolvedValue({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    })
    const setResponseWithTokens = vi.fn(() => response.setHeader('Set-Cookie', 'rotated=1'))
    const clearTokenCookies = vi.fn(() => response.setHeader('Set-Cookie', 'session=; Max-Age=0'))
    const guard = new AuthGuard(
      { verifyAsync } as unknown as JwtService,
      { refresh, setResponseWithTokens, clearTokenCookies } as unknown as AuthService,
      new Reflector(),
    )
    const context = {
      getClass: () => GitHubWebhookController,
      getHandler: () => GitHubWebhookController.prototype.receive,
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as unknown as ExecutionContext

    await expect(guard.canActivate(context)).resolves.toBe(true)

    expect(verifyAsync).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
    expect(readCookies).not.toHaveBeenCalled()
    expect(setResponseWithTokens).not.toHaveBeenCalled()
    expect(clearTokenCookies).not.toHaveBeenCalled()
    expect(response.hasHeader('Set-Cookie')).toBe(false)
    expect(request.user).toBeUndefined()
  })

  it('captures the unparsed bytes and forwards them with unmodified headers', async () => {
    const payload = Buffer.from('{ invalid JSON with Unicode é')
    const message = new IncomingMessage(new Socket())
    const request = message as unknown as RawBodyRequest<Request>
    request.headers = {
      'content-type': 'application/json',
      'content-length': String(payload.length),
      'x-hub-signature-256': 'original signature',
      'x-github-event': 'push',
      'x-github-delivery': 'original delivery',
    }
    const response = new ServerResponse(message) as unknown as Response
    message.push(payload)
    message.push(null)
    await new Promise<void>((resolve, reject) => {
      githubWebhookRawBody(request, response, (error?: unknown) => {
        if (error) reject(error)
        else resolve()
      })
    })
    const receive = vi.fn().mockResolvedValue({ duplicate: true, outcome: 'ignored' })
    const controller = new GitHubWebhookController({ receive } as unknown as GitHubWebhookService)

    await expect(controller.receive(request)).resolves.toEqual({
      duplicate: true,
      outcome: 'ignored',
    })
    expect(receive).toHaveBeenCalledWith({
      rawBody: payload,
      signature: 'original signature',
      eventName: 'push',
      deliveryId: 'original delivery',
    })
  })

  it('exempts only the webhook POST from the browser origin policy', () => {
    expect(isGitHubWebhookRequest({ method: 'POST', path: '/github/webhooks' })).toBe(true)
    expect(isGitHubWebhookRequest({ method: 'POST', path: '/Github/Webhooks/' })).toBe(true)
    expect(isGitHubWebhookRequest({ method: 'GET', path: '/github/webhooks' })).toBe(false)
    expect(isGitHubWebhookRequest({ method: 'POST', path: '/github/webhooks/other' })).toBe(false)
  })
})
