import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ScheduleModule } from '@nestjs/schedule'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { AppController } from './app.controller'
import { ApiSecretGuard } from './infra/api-key.guard'
import { AllExceptionsFilter } from './infra/exceptions.filter'
import { LoggingInterceptor } from './infra/logging.interceptor'
import { ResponseValidatorInterceptor } from './infra/response-validator.interceptor'
import { BucketModule } from './providers/bucket/bucket.module'
import { CacheModule } from './providers/cache/cache.module'
import { CorrelationIdInterceptor, CorrelationIdModule } from './providers/correlation-id'
import { DatabaseModule } from './providers/database/database.module'
import { LoggerModule } from './providers/logger/logger.module'
import { MailModule } from './providers/mail/mail.module'
import { ActivityModule } from './resources/activities/activity.module'
import { AuthModule } from './resources/auth/auth.module'
import { ClassroomModule } from './resources/classrooms/classroom.module'
import { GitHubIntegrationModule } from './resources/github-integration/github-integration.module'
import { GroupModule } from './resources/groups/group.module'
import { NotificationModule } from './resources/notification/notification.module'
import { ProjectModule } from './resources/projects/project.module'
import { RepositoryModule } from './resources/repositories/repository.module'
import { UsersModule } from './resources/users/user.module'

@Module({
  imports: [
    DatabaseModule,
    CacheModule,
    BucketModule,
    CorrelationIdModule,
    LoggerModule,
    MailModule,
    AuthModule,
    ClassroomModule,
    UsersModule,
    RepositoryModule,
    GitHubIntegrationModule,
    ProjectModule,
    GroupModule,
    NotificationModule,
    ActivityModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        name: 'short',
        ttl: 1000,
        limit: 30,
      },
      {
        name: 'default',
        ttl: 60000, // 1 minute
        limit: 300,
      },
      {
        name: 'long',
        ttl: 3600000, // 1 hour
        limit: 10000,
      },
    ]),
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    AllExceptionsFilter,
    CorrelationIdInterceptor,
    LoggingInterceptor,
    ResponseValidatorInterceptor,
    ApiSecretGuard,
  ],
})
export class AppModule {}
