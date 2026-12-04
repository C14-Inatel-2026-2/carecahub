import assert from "node:assert/strict";
import { JwtService } from "@nestjs/jwt";
import { Response } from "express";
import { beforeEach, describe, it, vi } from "vitest";
import { CacheService } from "@/providers/cache/cache.service";
import { DrizzleService } from "@/providers/database/drizzle.service";
import { LoggerFactory } from "@/providers/logger/logger-factory.service";
import { MailService } from "@/providers/mail/mail.service";
import { UserMetadata } from "@/types";
import { AuthService } from "./auth.service";

describe("AuthService", () => {
  let service: AuthService;
  let sign: ReturnType<typeof vi.fn>;
  let verifyAsync: ReturnType<typeof vi.fn>;
  let queryResults: unknown[];
  let cacheGet: ReturnType<typeof vi.fn>;
  let cacheSet: ReturnType<typeof vi.fn>;
  let cacheDelete: ReturnType<typeof vi.fn>;
  let sendRegistrationVerificationCode: ReturnType<typeof vi.fn>;

  class QueryResult<T> implements PromiseLike<T> {
    constructor(private readonly result: T) {}
    from() {
      return this;
    }
    where() {
      return this;
    }
    set() {
      return this;
    }
    values() {
      return this;
    }
    returning() {
      return this;
    }

    // biome-ignore lint/suspicious/noThenProperty: Drizzle query builders are awaitable
    then<TResult1 = T, TResult2 = never>(
      onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?:
        | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
        | null,
    ): PromiseLike<TResult1 | TResult2> {
      return Promise.resolve(this.result).then(onfulfilled, onrejected);
    }
  }

  const makePayload = (
    overrides: Partial<UserMetadata> = {},
  ): UserMetadata => ({
    userId: "user-1",
    role: "student",
    name: "Test User",
    ...overrides,
  });

  beforeEach(() => {
    queryResults = [];
    const nextQuery = () => new QueryResult(queryResults.shift());
    let calls = 0;
    sign = vi.fn(() => {
      calls += 1;
      return calls === 1 ? "access-token" : "refresh-token";
    });
    verifyAsync = vi.fn(async () => makePayload());
    cacheGet = vi.fn();
    cacheSet = vi.fn();
    cacheDelete = vi.fn();
    sendRegistrationVerificationCode = vi.fn();
    service = new AuthService(
      {
        db: { select: nextQuery, insert: nextQuery, update: nextQuery },
      } as unknown as DrizzleService,
      {
        get: cacheGet,
        set: cacheSet,
        delete: cacheDelete,
      } as unknown as CacheService,
      { sign, verifyAsync } as unknown as JwtService,
      { sendRegistrationVerificationCode } as unknown as MailService,
      {
        create: vi.fn(() => ({
          log: vi.fn(),
          warn: vi.fn(),
          error: vi.fn(),
        })),
      } as unknown as LoggerFactory,
    );
  });

  it("generates access and refresh tokens", async () => {
    const result = await service.prepareNewTokens("user-1", makePayload());

    assert.deepStrictEqual(result, {
      accessToken: "access-token",
      refreshToken: "refresh-token",
    });
    assert.strictEqual(sign.mock.calls.length, 2);
  });

  it("sends a code and keeps a registration pending until the email is confirmed", async () => {
    queryResults.push([{ id: "classroom-1" }], []);

    const result = await service.register({
      name: "Ana Silva",
      email: "ana@example.com",
      registration: 12345,
      classroomId: "7f1a7a62-b0d8-4b97-a1d5-7922fc16d755",
      password: "SenhaSegura1",
    });

    assert.equal(result.ok, true);
    assert.equal(cacheSet.mock.calls.length, 1);
    assert.equal(sendRegistrationVerificationCode.mock.calls.length, 1);
    assert.match(
      sendRegistrationVerificationCode.mock.calls[0][0].code,
      /^\d{6}$/,
    );
    assert.equal(cacheSet.mock.calls[0][0].value.code, undefined);
    assert.equal(queryResults.length, 0);
  });

  it("creates and authenticates the student only after a valid registration code", async () => {
    const createdAt = new Date("2026-01-01T00:00:00Z");
    const updatedAt = new Date("2026-01-01T00:00:00Z");
    let pendingRegistration: unknown;
    cacheSet.mockImplementation(async ({ value }) => {
      pendingRegistration = value;
    });
    cacheGet.mockImplementation(async () => pendingRegistration);
    queryResults.push(
      [{ id: "classroom-1" }],
      [],
      [],
      [
        {
          id: "student-1",
          groupId: null,
          name: "Ana Silva",
          email: "ana@example.com",
          role: "student",
          status: "active",
          two_factor: false,
          createdAt,
          updatedAt,
          deletedAt: null,
        },
      ],
    );

    const startResult = await service.register({
      name: "Ana Silva",
      email: "ana@example.com",
      registration: 12345,
      classroomId: "7f1a7a62-b0d8-4b97-a1d5-7922fc16d755",
      password: "SenhaSegura1",
    });

    assert.equal(startResult.ok, true);
    const code = sendRegistrationVerificationCode.mock.calls[0][0].code;
    const verificationId = cacheSet.mock.calls[0][0].scope;
    const result = await service.confirmRegistration({ verificationId, code });

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.user?.id, "student-1");
      assert.equal(result.user?.role, "student");
      assert.equal(result.twoFactorAuth, false);
    }
    assert.equal(cacheDelete.mock.calls.length, 1);
  });

  it("refreshes tokens with authentication claims instead of profile data", async () => {
    const createdAt = new Date("2026-01-01T00:00:00Z");
    const updatedAt = new Date("2026-01-02T00:00:00Z");
    queryResults.push([
      {
        id: "user-1",
        groupId: "group-1",
        name: "Test User",
        email: "test@example.com",
        githubName: "test-user",
        role: "student",
        status: "active",
        two_factor: false,
        createdAt,
        updatedAt,
        deletedAt: null,
      },
    ]);

    await service.refresh({ oldRefreshToken: "old-refresh-token" });

    assert.deepEqual(sign.mock.calls[0][0], {
      userId: "user-1",
      name: "Test User",
      role: "student",
    });
  });

  it("sets both authentication cookies", () => {
    const cookie = vi.fn();
    service.setResponseWithTokens({ cookie } as unknown as Response, {
      accessToken: "access-token",
      refreshToken: "refresh-token",
    });

    assert.strictEqual(cookie.mock.calls.length, 2);
    assert.strictEqual(cookie.mock.calls[0][2].domain, undefined);
  });

  it("clears both authentication cookies", () => {
    const clearCookie = vi.fn();
    service.clearTokenCookies({ clearCookie } as unknown as Response);

    assert.strictEqual(clearCookie.mock.calls.length, 2);
  });

  it("returns the authenticated user from the database", async () => {
    const createdAt = new Date("2026-01-01T00:00:00Z");
    const updatedAt = new Date("2026-01-02T00:00:00Z");
    queryResults.push([
      {
        id: "user-1",
        groupId: "group-1",
        name: "Test User",
        email: "test@example.com",
        role: "student",
        status: "active",
        two_factor: false,
        createdAt: createdAt,
        updatedAt: updatedAt,
        deletedAt: null,
      },
    ]);

    const result = await service.me("user-1");

    assert.deepEqual(result, {
      ok: true,
      id: "user-1",
      groupId: "group-1",
      name: "Test User",
      email: "test@example.com",
      role: "student",
      status: "active",
      twoFactor: false,
      createdAt,
      updatedAt,
      deletedAt: undefined,
    });
  });

  it("rejects login for an inactive user", async () => {
    queryResults.push([
      {
        id: "user-1",
        name: "Test User",
        email: "test@example.com",
        password: "hashed-password",
        role: "student",
        status: "inactive",
        two_factor: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      },
    ]);

    const result = await service.login({
      username: "test@example.com",
      password: "secret",
    });

    assert.deepEqual(result, { ok: false, errKey: "invalidCredentialsErrKey" });
  });

  it("rejects login with a wrong password using the same error as an unknown email", async () => {
    queryResults.push([
      {
        id: "user-1",
        name: "Test User",
        email: "test@example.com",
        password: "hashed-password",
        role: "student",
        status: "active",
        two_factor: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      },
    ]);

    const result = await service.login({
      username: "test@example.com",
      password: "wrong-password",
    });

    assert.deepEqual(result, { ok: false, errKey: "invalidCredentialsErrKey" });
  });

  it("rejects login for an unknown email", async () => {
    queryResults.push([]);

    const result = await service.login({
      username: "nobody@example.com",
      password: "secret",
    });

    assert.deepEqual(result, { ok: false, errKey: "invalidCredentialsErrKey" });
  });
});
