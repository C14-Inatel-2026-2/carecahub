import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { classrooms, users } from '@db'
import { Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { and, DrizzleQueryError, eq, isNull } from 'drizzle-orm'
import { CookieOptions, Request as ExpressRequest, Response } from 'express'
import { CacheService } from '@/providers/cache/cache.service'
import { CacheKey } from '@/providers/cache/cache.types'
import { env } from '@/providers/config/env'
import { DrizzleService } from '@/providers/database/drizzle.service'
import { GitHubAppService } from '@/providers/github/github-app.service'
import { CustomLogger } from '@/providers/logger/custom-logger.service'
import { LoggerFactory } from '@/providers/logger/logger-factory.service'
import { MailService } from '@/providers/mail/mail.service'
import {
  ErrKeys,
  headersDictionary,
  ONE_DAY_IN_MS,
  ONE_DAY_IN_SECONDS,
  ONE_HOUR_IN_MS,
  ONE_MINUTE_IN_MS,
  ONE_MINUTE_IN_SECONDS,
  ServiceOutput,
  UserMetadata,
} from '@/types'
import { comparePassword, hashPassword } from '@/utils/password'
import { isUniqueViolation } from '@/utils/query-violations'
import {
  type GitHubLinkBootstrapOutput,
  type GitHubLinkCallbackResult,
  type GitHubLinkStartOutput,
  IAuthService,
} from './auth.interface'
import type { GitHubCallbackQueryDto } from './dtos/github-link.dto'
import { LoginDto, LoginResponseDto, LogoutDto, TwoFactorAuthDto } from './dtos/login.dto'
import { GetMeDto, UpdateMeDto } from './dtos/me.dto'
import { ChangePasswordDto, RecoverPasswordDto, ResetPasswordDto } from './dtos/password.dto'
import {
  ConfirmRegistrationDto,
  RegisterDto,
  RegistrationStartResponse,
  ResendRegistrationCodeDto,
} from './dtos/register.dto'
import { AuthTokens, RefreshTokenDto } from './dtos/tokens.dto'
import { digestGithubLinkNonce, isGithubLinkNonce } from './github-link-nonce'

const sameSiteDict: Record<typeof env.ENV_SCOPE, CookieOptions['sameSite']> = {
  local: 'lax',
  test: 'lax',
  development: 'none',
  production: 'strict',
}

const publicColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
  groupId: users.groupId,
  githubName: users.githubName,
  githubUserId: users.githubUserId,
  status: users.status,
  two_factor: users.two_factor,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
  deletedAt: users.deletedAt,
}

const authColumns = {
  ...publicColumns,
  password: users.password,
}

const passwordColumns = {
  id: users.id,
  password: users.password,
}

const REGISTRATION_CODE_TTL = 10 * ONE_MINUTE_IN_MS
const MAX_REGISTRATION_CODE_ATTEMPTS = 5
export const GITHUB_LINK_TTL = 10 * ONE_MINUTE_IN_MS

type LoggedUserRecord = Pick<
  typeof users.$inferSelect,
  | 'id'
  | 'groupId'
  | 'name'
  | 'email'
  | 'role'
  | 'status'
  | 'githubName'
  | 'githubUserId'
  | 'two_factor'
  | 'createdAt'
  | 'updatedAt'
  | 'deletedAt'
>

@Injectable()
export class AuthService implements IAuthService {
  private readonly logger: CustomLogger
  readonly jwtTTL = ONE_MINUTE_IN_SECONDS
  readonly refreshTokenTTL = ONE_DAY_IN_SECONDS
  readonly cacheTTL = ONE_DAY_IN_MS
  constructor(
    private database: DrizzleService,
    private cache: CacheService,
    private jwtService: JwtService,
    private mailService: MailService,
    loggerFactory: LoggerFactory,
    private readonly githubAppService: GitHubAppService,
  ) {
    this.logger = loggerFactory.create(AuthService.name)
  }

  private toLoggedUser(user: LoggedUserRecord): GetMeDto {
    return {
      id: user.id,
      groupId: user.groupId,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      twoFactor: user.two_factor,
      githubName: user.githubName,
      githubConnected: user.githubUserId !== null,
      githubAppEnabled: env.GITHUB_APP_ENABLED,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      deletedAt: user.deletedAt ?? undefined,
    }
  }

  async prepareNewTokens(_userId: string, payload: UserMetadata): Promise<AuthTokens> {
    const accessToken = this.jwtService.sign(payload, {
      secret: env.JWT_SECRET,
      expiresIn: this.jwtTTL,
    })
    const refreshToken = this.jwtService.sign(payload, {
      secret: env.JWT_SECRET,
      expiresIn: this.refreshTokenTTL,
    })

    return { accessToken, refreshToken }
  }

  setResponseWithTokens(res: Response, { accessToken, refreshToken }: AuthTokens) {
    const isProduction = env.ENV_SCOPE === 'production'
    const domain = isProduction ? new URL(env.DOMAIN_URL ?? env.API_URL).hostname : undefined

    const cookieConfig: CookieOptions = {
      domain,
      sameSite: sameSiteDict[env.ENV_SCOPE],
      secure: isProduction || env.ENV_SCOPE === 'development',
      httpOnly: true,
    }

    res.cookie(headersDictionary.accessToken, accessToken, {
      ...cookieConfig,
      maxAge: this.jwtTTL * 1000,
    })
    res.cookie(headersDictionary.refreshToken, refreshToken, {
      ...cookieConfig,
      maxAge: this.refreshTokenTTL * 1000,
    })
  }

  clearTokenCookies(res: Response, _req?: ExpressRequest) {
    const isProduction = env.ENV_SCOPE === 'production'
    const domain = isProduction ? new URL(env.DOMAIN_URL ?? env.API_URL).hostname : undefined

    const cookieConfig = {
      domain,
      sameSite: sameSiteDict[env.ENV_SCOPE],
      secure: isProduction || env.ENV_SCOPE === 'development',
      httpOnly: true,
    } as CookieOptions

    res.clearCookie(headersDictionary.accessToken, cookieConfig)
    res.clearCookie(headersDictionary.refreshToken, cookieConfig)
  }

  async login(input: LoginDto): ServiceOutput<LoginResponseDto> {
    const [user] = await this.database.db
      .select(authColumns)
      .from(users)
      .where(eq(users.email, input.username))

    if (!user?.password || user.status !== 'active') {
      return { ok: false, errKey: ErrKeys.invalidCredentials }
    }

    const isPasswordValid = await comparePassword(input.password, user.password)

    if (!isPasswordValid) {
      return { ok: false, errKey: ErrKeys.invalidCredentials }
    }

    const jwtPayload: UserMetadata = {
      userId: user.id,
      name: user.name,
      role: user.role,
    }

    const { accessToken, refreshToken } = await this.prepareNewTokens(user.id, jwtPayload)

    if (user.two_factor && user.email) {
      const code = String(Math.floor(Math.random() * 1000000)).padStart(6, '0')
      await this.cache.set({
        key: CacheKey.twoFactorAuth,
        scope: code,
        value: { code, accessToken, refreshToken, email: user.email },
        ttl: ONE_HOUR_IN_MS,
      })

      this.mailService.sendTwoFactorAuthCode({
        code,
        email: user.email,
        username: user.name,
      })

      return {
        ok: true,
        twoFactorAuth: true,
        friendlyMessage: 'Email enviado.',
      }
    }

    return {
      ok: true,
      accessToken,
      refreshToken,
      user: this.toLoggedUser(user),
      twoFactorAuth: false,
      friendlyMessage: 'Login efetuado.',
    }
  }

  private createVerificationCode() {
    return String(Math.floor(Math.random() * 1000000)).padStart(6, '0')
  }

  private hashVerificationCode(code: string) {
    return createHmac('sha256', env.JWT_SECRET).update(code).digest('hex')
  }

  private isVerificationCodeValid(code: string, codeHash: string) {
    const receivedHash = Buffer.from(this.hashVerificationCode(code))
    const expectedHash = Buffer.from(codeHash)
    return (
      receivedHash.length === expectedHash.length && timingSafeEqual(receivedHash, expectedHash)
    )
  }

  async register(input: RegisterDto): ServiceOutput<RegistrationStartResponse> {
    const [classroom] = await this.database.db
      .select({ id: classrooms.id })
      .from(classrooms)
      .where(and(eq(classrooms.id, input.classroomId), isNull(classrooms.archivedAt)))
    if (!classroom) return { ok: false, errKey: ErrKeys.invalidPayload }

    const [existingUser] = await this.database.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.email))

    if (existingUser) {
      return { ok: false, errKey: ErrKeys.alreadyExists }
    }

    const verificationId = randomBytes(32).toString('hex')
    const code = this.createVerificationCode()
    await this.cache.set({
      key: CacheKey.registrationVerification,
      scope: verificationId,
      value: {
        name: input.name,
        email: input.email,
        registration: input.registration,
        classroomId: input.classroomId,
        passwordHash: await hashPassword(input.password),
        codeHash: this.hashVerificationCode(code),
        attempts: 0,
      },
      ttl: REGISTRATION_CODE_TTL,
    })
    await this.mailService.sendRegistrationVerificationCode({
      email: input.email,
      username: input.name,
      code,
    })

    return { ok: true, verificationId }
  }

  async confirmRegistration(input: ConfirmRegistrationDto): ServiceOutput<LoginResponseDto> {
    const pendingRegistration = await this.cache.get({
      key: CacheKey.registrationVerification,
      scope: input.verificationId,
    })

    if (!pendingRegistration || pendingRegistration.attempts >= MAX_REGISTRATION_CODE_ATTEMPTS) {
      return { ok: false, errKey: ErrKeys.invalidCredentials }
    }

    if (!this.isVerificationCodeValid(input.code, pendingRegistration.codeHash)) {
      await this.cache.set({
        key: CacheKey.registrationVerification,
        scope: input.verificationId,
        value: {
          ...pendingRegistration,
          attempts: pendingRegistration.attempts + 1,
        },
        ttl: REGISTRATION_CODE_TTL,
      })
      return { ok: false, errKey: ErrKeys.invalidCredentials }
    }

    const [existingUser] = await this.database.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, pendingRegistration.email))

    if (existingUser) {
      await this.cache.delete({
        key: CacheKey.registrationVerification,
        scope: input.verificationId,
      })
      return { ok: false, errKey: ErrKeys.alreadyExists }
    }

    const [user] = await this.database.db
      .insert(users)
      .values({
        name: pendingRegistration.name,
        email: pendingRegistration.email,
        registration: pendingRegistration.registration,
        classroomId: pendingRegistration.classroomId,
        password: pendingRegistration.passwordHash,
        role: 'student',
      })
      .returning(publicColumns)

    await this.cache.delete({
      key: CacheKey.registrationVerification,
      scope: input.verificationId,
    })

    const { accessToken, refreshToken } = await this.prepareNewTokens(user.id, {
      userId: user.id,
      name: user.name,
      role: user.role,
    })

    return {
      ok: true,
      accessToken,
      refreshToken,
      user: this.toLoggedUser(user),
      twoFactorAuth: false,
      friendlyMessage: 'Cadastro efetuado.',
    }
  }

  async resendRegistrationCode(
    input: ResendRegistrationCodeDto,
  ): ServiceOutput<RegistrationStartResponse> {
    const pendingRegistration = await this.cache.get({
      key: CacheKey.registrationVerification,
      scope: input.verificationId,
    })

    if (!pendingRegistration) {
      return { ok: false, errKey: ErrKeys.invalidCredentials }
    }

    const code = this.createVerificationCode()
    await this.cache.set({
      key: CacheKey.registrationVerification,
      scope: input.verificationId,
      value: {
        ...pendingRegistration,
        codeHash: this.hashVerificationCode(code),
        attempts: 0,
      },
      ttl: REGISTRATION_CODE_TTL,
    })
    await this.mailService.sendRegistrationVerificationCode({
      email: pendingRegistration.email,
      username: pendingRegistration.name,
      code,
    })

    return { ok: true, verificationId: input.verificationId }
  }

  async refresh({ oldRefreshToken }: RefreshTokenDto) {
    const payload = await this.jwtService.verifyAsync<UserMetadata>(oldRefreshToken, {
      secret: env.JWT_SECRET,
    })

    delete payload.iat
    delete payload.exp

    const user = await this.me(payload.userId)
    if (!user.ok) {
      throw new UnauthorizedException()
    }

    const jwtPayload: UserMetadata = {
      userId: user.id,
      name: user.name,
      role: user.role,
    }

    const tokens = await this.prepareNewTokens(payload.userId, jwtPayload)

    if (!tokens) {
      throw new UnauthorizedException()
    }

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      payload,
      user,
    }
  }

  async logout({ userId }: LogoutDto) {
    this.logger.log(`User ${userId} logged out`)
  }

  async me(userId: string): ServiceOutput<GetMeDto> {
    const [user] = await this.database.db
      .select(publicColumns)
      .from(users)
      .where(eq(users.id, userId))

    if (!user) {
      throw new UnauthorizedException()
    }

    return { ok: true, ...this.toLoggedUser(user) }
  }

  async startGithubLink(user: UserMetadata): GitHubLinkStartOutput {
    if (!env.GITHUB_APP_ENABLED || user.role !== 'student')
      return { ok: false, errKey: ErrKeys.forbidden }

    const [student] = await this.database.db
      .select({ id: users.id })
      .from(users)
      .where(this.activeStudent(user.userId))
    if (!student) return { ok: false, errKey: ErrKeys.forbidden }

    try {
      const ticket = randomBytes(32).toString('base64url')
      await this.cache.setGithubLinkTicket(digestGithubLinkNonce(ticket), student.id, 60_000)
      const bootstrapUrl = `${env.API_URL.replace(/\/+$/, '')}/auth/github/link/bootstrap`
      return { ok: true, ticket, bootstrapUrl }
    } catch {
      return { ok: false, errKey: ErrKeys.internalServerError }
    }
  }

  async bootstrapGithubLink(ticket: unknown): GitHubLinkBootstrapOutput {
    if (!env.GITHUB_APP_ENABLED || !isGithubLinkNonce(ticket)) {
      return { ok: false, errKey: ErrKeys.forbidden }
    }
    try {
      const userId = await this.cache.consumeGithubLinkTicket(digestGithubLinkNonce(ticket))
      if (!userId) return { ok: false, errKey: ErrKeys.forbidden }
      const state = randomBytes(32).toString('base64url')
      const linkIntent = randomBytes(32).toString('base64url')
      const codeVerifier = randomBytes(32).toString('base64url')
      const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
      const authorizationUrl = this.githubAppService.createUserAuthorizationUrl({
        state,
        codeChallenge,
      })
      const stateDigest = digestGithubLinkNonce(state)
      const intentDigest = digestGithubLinkNonce(linkIntent)
      const stored = await this.cache.setGithubLink(
        `${stateDigest}:${intentDigest}`,
        { userId, codeVerifier },
        GITHUB_LINK_TTL,
      )
      if (stored) return { ok: true, authorizationUrl, linkIntent, stateDigest }
    } catch {
      this.logger.warn('Could not start GitHub authorization')
    }
    return { ok: false, errKey: ErrKeys.internalServerError }
  }

  async completeGithubLink(
    { state, code, error }: GitHubCallbackQueryDto,
    linkIntent: unknown,
  ): Promise<GitHubLinkCallbackResult> {
    if (!isGithubLinkNonce(state) || !isGithubLinkNonce(linkIntent)) {
      return { status: 'failed', intentConsumed: false }
    }

    let intentConsumed = false
    try {
      const stateDigest = digestGithubLinkNonce(state)
      const intentDigest = digestGithubLinkNonce(linkIntent)
      const pending = await this.cache.consumeGithubLink(`${stateDigest}:${intentDigest}`)
      if (!pending) return { status: 'failed', intentConsumed }
      intentConsumed = true

      if (error === 'access_denied') return { status: 'cancelled', intentConsumed }
      if (error !== undefined || typeof code !== 'string' || !code) {
        return { status: 'failed', intentConsumed }
      }

      const identity = await this.githubAppService.exchangeUserAuthorization({
        code,
        codeVerifier: pending.codeVerifier,
      })
      const [student] = await this.database.db
        .update(users)
        .set({
          githubUserId: BigInt(identity.id),
          githubName: identity.login,
          githubLinkedAt: new Date(),
        })
        .where(this.activeStudent(pending.userId))
        .returning({ id: users.id })
      return { status: student ? 'connected' : 'failed', intentConsumed }
    } catch (error) {
      const cause = error instanceof DrizzleQueryError ? error.cause : error
      if (intentConsumed && isUniqueViolation(cause)) return { status: 'conflict', intentConsumed }
      this.logger.warn('Could not complete GitHub authorization')
      return { status: 'failed', intentConsumed }
    }
  }

  async unlinkGithub(user: UserMetadata): ServiceOutput<unknown> {
    if (user.role !== 'student') return { ok: false, errKey: ErrKeys.forbidden }

    const [student] = await this.database.db
      .update(users)
      .set({ githubUserId: null, githubLinkedAt: null })
      .where(this.activeStudent(user.userId))
      .returning({ id: users.id })

    return student ? { ok: true } : { ok: false, errKey: ErrKeys.forbidden }
  }

  private activeStudent(userId: string) {
    return and(
      eq(users.id, userId),
      eq(users.role, 'student'),
      eq(users.status, 'active'),
      isNull(users.deletedAt),
    )
  }

  async updateMe(userId: string, input: UpdateMeDto): ServiceOutput<GetMeDto> {
    const { ...userData } = input

    const [user] = await this.database.db
      .select(publicColumns)
      .from(users)
      .where(eq(users.id, userId))

    if (!user) {
      return { ok: false, errKey: ErrKeys.unauthorized }
    }

    const [updatedUser] = await this.database.db
      .update(users)
      .set({
        ...userData,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning(publicColumns)

    if (!updatedUser) {
      return { ok: false, errKey: ErrKeys.notFound }
    }

    return { ok: true, ...this.toLoggedUser(updatedUser) }
  }

  async twoFactorAuth(input: TwoFactorAuthDto): ServiceOutput<AuthTokens> {
    const cachedData = await this.cache.get({
      key: CacheKey.twoFactorAuth,
      scope: input.code,
    })

    if (!cachedData || cachedData.code !== input.code || cachedData.email !== input.email) {
      return { ok: false, errKey: ErrKeys.invalidCredentials }
    }

    const { accessToken, refreshToken } = cachedData

    this.cache.delete({ key: CacheKey.twoFactorAuth, scope: input.code })

    if (!accessToken) {
      return { ok: false, errKey: ErrKeys.invalidCredentials }
    }

    return { ok: true, accessToken, refreshToken }
  }

  async recoverPassword(input: RecoverPasswordDto): Promise<void> {
    const [user] = await this.database.db
      .select(publicColumns)
      .from(users)
      .where(eq(users.email, input.email))

    if (!user) {
      this.logger.warn(`Password recovery attempt for non-existing email: ${input.email}`)
      return
    }

    const token = randomBytes(32).toString('hex')

    await this.cache.set({
      key: CacheKey.recoverPasswordToken,
      scope: token,
      value: input.email,
      ttl: ONE_HOUR_IN_MS,
    })

    this.logger.log(`Password recovery token generated for user ${user.id}`)

    if (!user.email) {
      this.logger.error(`User ${user.id} does not have an email address`)
      throw new UnauthorizedException('User does not have an email address')
    }

    await this.mailService.sendRecoverPasswordMail({
      email: user.email,
      username: user.name,
      token,
    })

    this.logger.log(`Password recovery email sent to ${user.email}`)
  }

  async resetPassword(input: ResetPasswordDto): Promise<void> {
    try {
      const cachedEmail = await this.cache.get({
        key: CacheKey.recoverPasswordToken,
        scope: input.token,
      })

      if (!input.token || !cachedEmail) {
        throw new UnauthorizedException('Invalid or expired token')
      }

      const [user] = await this.database.db
        .select(passwordColumns)
        .from(users)
        .where(eq(users.email, cachedEmail))

      if (!user) {
        throw new UnauthorizedException('User not found')
      }

      const hashedPassword = await hashPassword(input.password)

      await this.database.db
        .update(users)
        .set({
          password: hashedPassword,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id))

      await this.cache.delete({
        key: CacheKey.recoverPasswordToken,
        scope: input.token,
      })

      this.logger.log(`Password reset successful for user ${user.id}`)
    } catch (error) {
      this.logger.error(
        `Password reset failed: ${input.token} - ${error instanceof Error ? error.message : String(error)}`,
      )
      throw new UnauthorizedException('Invalid or expired token')
    }
  }

  async changePassword(userId: string, input: ChangePasswordDto) {
    const [user] = await this.database.db
      .select(passwordColumns)
      .from(users)
      .where(eq(users.id, userId))
    if (!user?.password) {
      throw new UnauthorizedException()
    }

    const isPasswordValid = await comparePassword(input.oldPassword, user.password)
    if (!isPasswordValid) {
      throw new UnauthorizedException()
    }

    const hashedPassword = await hashPassword(input.newPassword)

    await this.database.db
      .update(users)
      .set({
        password: hashedPassword,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))

    this.logger.log(`Password changed successfully for user ${userId}`)
  }
}
