import { Controller, HttpCode, HttpStatus, Post, type RawBodyRequest, Req } from '@nestjs/common'
import { type Request, raw } from 'express'
import { PublicGitHubWebhook } from '@/infra/public.decorator'
import { GitHubWebhookService } from './github-webhook.service'

const GITHUB_WEBHOOK_PATH = '/github/webhooks'

export function isGitHubWebhookRequest({
  method,
  path,
}: Pick<Request, 'method' | 'path'>): boolean {
  return method === 'POST' && path.toLowerCase().replace(/\/$/, '') === GITHUB_WEBHOOK_PATH
}

// Nest's JSON parser normally parses before dispatching the controller.
export const githubWebhookRawBody = raw({
  type: () => true,
  limit: '25mb',
  inflate: false,
  verify(request, _response, buffer) {
    const rawRequest = request as RawBodyRequest<Request>
    rawRequest.rawBody = buffer
  },
})

@Controller(GITHUB_WEBHOOK_PATH)
export class GitHubWebhookController {
  constructor(private readonly service: GitHubWebhookService) {}

  @Post()
  @PublicGitHubWebhook()
  @HttpCode(HttpStatus.OK)
  receive(@Req() request: RawBodyRequest<Request>) {
    return this.service.receive({
      rawBody: request.rawBody,
      signature: request.headers['x-hub-signature-256'],
      eventName: request.headers['x-github-event'],
      deliveryId: request.headers['x-github-delivery'],
    })
  }
}
