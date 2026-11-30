import {
  Body,
  Delete,
  Get,
  Header,
  Patch,
  Post,
  Query,
  Redirect,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common'
import { ApiResponse } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { CookieOptions, Request, Response } from 'express'
import { ApiController } from '@/infra/controller.decorator'
import { Public } from '@/infra/public.decorator'
import { User } from '@/infra/user.decorator'
import { env } from '@/providers/config/env'
import { ErrKeys, headersDictionary, UserMetadata } from '@/types'
import { AuthGuard } from '../../infra/auth.guard'
import { AuthService, GITHUB_LINK_TTL } from './auth.service'
import { type GitHubCallbackQueryDto, GitHubLinkResponseDto } from './dtos/github-link.dto'
import { LoginDto, LoginResponseDto, TwoFactorAuthDto } from './dtos/login.dto'
import { GetMeDto, UpdateMeDto } from './dtos/me.dto'
import { ChangePasswordDto, RecoverPasswordDto, ResetPasswordDto } from './dtos/password.dto'
import { ConfirmRegistrationDto, RegisterDto, ResendRegistrationCodeDto } from './dtos/register.dto'
import { digestGithubLinkNonce, isGithubLinkNonce } from './github-link-nonce'

const GITHUB_LINK_COOKIE_PREFIX = '__Host-carecahub-github-link-intent-'
const githubLinkCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
}

@ApiController('auth', 'Auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  @Public()
  @ApiResponse({ type: LoginResponseDto })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(@Res({ passthrough: true }) response: Response, @Body() body: LoginDto) {
    const serviceResponse = await this.authService.login(body)

    if (!serviceResponse.ok) {
      return serviceResponse
    }

    const { accessToken, refreshToken, ...responseWithoutTokens } = serviceResponse

    if (responseWithoutTokens.twoFactorAuth) {
      return responseWithoutTokens
    }

    if (accessToken && refreshToken) {
      this.authService.setResponseWithTokens(response, {
        accessToken,
        refreshToken,
      })
    }

    return responseWithoutTokens
  }

  @Post('register')
  @Public()
  @ApiResponse({ type: Object })
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async register(@Body() body: RegisterDto) {
    return this.authService.register(body)
  }

  @Post('register/confirm')
  @Public()
  @ApiResponse({ type: LoginResponseDto })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async confirmRegistration(
    @Res({ passthrough: true }) response: Response,
    @Body() body: ConfirmRegistrationDto,
  ) {
    const serviceResponse = await this.authService.confirmRegistration(body)

    if (!serviceResponse.ok) {
      return serviceResponse
    }

    const { accessToken, refreshToken, ...responseWithoutTokens } = serviceResponse
    if (accessToken && refreshToken) {
      this.authService.setResponseWithTokens(response, { accessToken, refreshToken })
    }

    return responseWithoutTokens
  }

  @Post('register/resend')
  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  async resendRegistrationCode(@Body() body: ResendRegistrationCodeDto) {
    return this.authService.resendRegistrationCode(body)
  }

  @Post('two-factor-auth')
  @Public()
  async twoFactorAuth(@Body() body: TwoFactorAuthDto) {
    const serviceResponse = await this.authService.twoFactorAuth(body)
    if (!serviceResponse.ok) {
      return { ok: false, errKey: ErrKeys.invalidCredentials }
    }
    return serviceResponse
  }

  @Post('refresh-token')
  @Public()
  @ApiResponse({ type: GetMeDto })
  async refreshToken(@Res({ passthrough: true }) response: Response, @Req() request: Request) {
    const oldRefreshToken = request.cookies?.[headersDictionary.refreshToken]
    if (!oldRefreshToken) {
      return { ok: false, errKey: ErrKeys.invalidCredentials }
    }

    const { accessToken, refreshToken, user } = await this.authService.refresh({
      oldRefreshToken,
    })
    this.authService.setResponseWithTokens(response, {
      accessToken,
      refreshToken,
    })

    return user
  }

  @UseGuards(AuthGuard)
  @Post('logout')
  async logout(
    @User() user: UserMetadata,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const accessToken = request.cookies?.[headersDictionary.accessToken]
    if (accessToken) {
      await this.authService.logout({ userId: user.userId, accessToken })
    }

    this.authService.clearTokenCookies(response, request)

    return { ok: true }
  }

  @UseGuards(AuthGuard)
  @Get('me')
  @ApiResponse({ type: GetMeDto })
  async me(@User() user: UserMetadata) {
    return this.authService.me(user.userId)
  }

  @UseGuards(AuthGuard)
  @Patch('me')
  async updateMe(@User() user: UserMetadata, @Body() body: UpdateMeDto) {
    return this.authService.updateMe(user.userId, body)
  }

  @Post('github/link')
  @ApiResponse({ type: GitHubLinkResponseDto })
  @Header('Cache-Control', 'no-store')
  startGithubLink(@User() user: UserMetadata) {
    return this.authService.startGithubLink(user)
  }

  @Post('github/link/bootstrap')
  @Public()
  @Redirect(undefined, 303)
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  async bootstrapGithubLink(
    @Body('ticket') ticket: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const failed = { url: `${env.WEB_URL.replace(/\/+$/, '')}/profile?github=failed` }
    const { origin, 'sec-fetch-mode': mode, 'sec-fetch-dest': destination } = request.headers
    if (
      origin !== new URL(env.WEB_URL).origin ||
      (mode && mode !== 'navigate') ||
      (destination && destination !== 'document')
    )
      return failed

    const result = await this.authService.bootstrapGithubLink(ticket)
    if (!result.ok) return failed

    const { authorizationUrl, linkIntent, stateDigest } = result
    response.cookie(`${GITHUB_LINK_COOKIE_PREFIX}${stateDigest}`, linkIntent, {
      ...githubLinkCookieOptions,
      maxAge: GITHUB_LINK_TTL,
    })
    return { url: authorizationUrl }
  }

  @Get('github/callback')
  @Public()
  @Redirect()
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  async githubCallback(
    @Query() query: GitHubCallbackQueryDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const cookieName = isGithubLinkNonce(query.state)
      ? `${GITHUB_LINK_COOKIE_PREFIX}${digestGithubLinkNonce(query.state)}`
      : undefined
    const { status, intentConsumed } = await this.authService.completeGithubLink(
      query,
      cookieName ? request.cookies?.[cookieName] : undefined,
    )
    if (intentConsumed && cookieName) {
      response.clearCookie(cookieName, githubLinkCookieOptions)
    }
    const url = new URL(`${env.WEB_URL.replace(/\/+$/, '')}/profile`)
    url.search = new URLSearchParams({ github: status }).toString()
    return { url: url.toString() }
  }

  @Delete('github/link')
  unlinkGithub(@User() user: UserMetadata) {
    return this.authService.unlinkGithub(user)
  }

  @Post('recover-password')
  @Public()
  async recoverPassword(@Body() body: RecoverPasswordDto) {
    await this.authService.recoverPassword(body)
    return { ok: true }
  }

  @Post('reset-password')
  @Public()
  async resetPassword(@Body() body: ResetPasswordDto) {
    await this.authService.resetPassword(body)
    return { ok: true }
  }

  @Post('change-password')
  async changePassword(@User() user: UserMetadata, @Body() body: ChangePasswordDto) {
    await this.authService.changePassword(user.userId, body)
    return { ok: true }
  }
}
