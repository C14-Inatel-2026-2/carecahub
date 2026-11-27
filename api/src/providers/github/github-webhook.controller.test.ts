import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { type RawBodyRequest, RequestMethod } from '@nestjs/common'
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants'
import type { Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { IS_PUBLIC_KEY } from '@/infra/public.decorator'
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
