import { Request as ExpressRequest, Response } from 'express'
import { ServiceOutput, UserMetadata } from '@/types'
import type {
  GitHubCallbackQueryDto,
  GitHubLinkResponseDto,
  GitHubLinkResult,
} from './dtos/github-link.dto'
import { LoginDto, LoginResponseDto, LogoutDto, TwoFactorAuthDto } from './dtos/login.dto'
import { GetMeDto, UpdateMeDto } from './dtos/me.dto'
import { RecoverPasswordDto, ResetPasswordDto } from './dtos/password.dto'
import {
  ConfirmRegistrationDto,
  RegisterDto,
  RegistrationStartResponse,
  ResendRegistrationCodeDto,
} from './dtos/register.dto'
import { AuthTokens, RefreshTokenDto } from './dtos/tokens.dto'

export type GitHubLinkStartOutput = ServiceOutput<GitHubLinkResponseDto>
export type GitHubLinkBootstrapOutput = ServiceOutput<{
  authorizationUrl: string
  linkIntent: string
  stateDigest: string
}>

export type GitHubLinkCallbackResult = { status: GitHubLinkResult; intentConsumed: boolean }

export abstract class IAuthService {
  abstract login(input: LoginDto): ServiceOutput<LoginResponseDto>
  abstract register(input: RegisterDto): ServiceOutput<RegistrationStartResponse>
  abstract confirmRegistration(input: ConfirmRegistrationDto): ServiceOutput<LoginResponseDto>
  abstract resendRegistrationCode(
    input: ResendRegistrationCodeDto,
  ): ServiceOutput<RegistrationStartResponse>
  abstract me(userId: string): ServiceOutput<GetMeDto>
  abstract startGithubLink(user: UserMetadata): GitHubLinkStartOutput
  abstract bootstrapGithubLink(ticket: unknown): GitHubLinkBootstrapOutput
  abstract completeGithubLink(
    input: GitHubCallbackQueryDto,
    linkIntent: unknown,
  ): Promise<GitHubLinkCallbackResult>
  abstract unlinkGithub(user: UserMetadata): ServiceOutput<unknown>
  abstract updateMe(userId: string, input: UpdateMeDto): ServiceOutput<GetMeDto>
  abstract twoFactorAuth(input: TwoFactorAuthDto): ServiceOutput<AuthTokens>
  abstract refresh(
    input: RefreshTokenDto,
  ): Promise<AuthTokens & { payload: UserMetadata; user: GetMeDto }>
  abstract logout(input: LogoutDto): Promise<void>
  abstract recoverPassword(input: RecoverPasswordDto): Promise<void>
  abstract resetPassword(input: ResetPasswordDto): Promise<void>
  abstract setResponseWithTokens(response: Response, tokens: AuthTokens): void
  abstract clearTokenCookies(response: Response, req?: ExpressRequest): void
  abstract prepareNewTokens(userId: string, payload: UserMetadata): Promise<AuthTokens>
}
