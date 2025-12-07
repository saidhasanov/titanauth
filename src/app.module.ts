import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { ConfigModule } from './config';
import { PrismaModule } from './prisma';
import { AuthModule } from './modules/auth';
import { MfaModule } from './modules/mfa';
import { OrganizationsModule } from './modules/organizations';
import { ProjectsModule } from './modules/projects';
import { ApiKeysModule } from './modules/api-keys';
import { AuditLogsModule } from './modules/audit-logs';
import { EmailModule } from './modules/email';
import { RedisModule } from './modules/redis';
import { WebhooksModule } from './modules/webhooks';
import { PaymentModule } from './modules/payment/payment.module';
import { AllExceptionsFilter } from './common/filters';
import { JwtAuthGuard } from './common/guards';
import { EncryptionService } from './common/services';

@Module({
  imports: [
    // Configuration
    ConfigModule,

    // Static Files (Landing Page)
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'public'), // Serve files from /public
      exclude: ['/api/{*path}'], // Don't interfere with API routes
    }),

    // Rate Limiting
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),

    // Infrastructure
    PrismaModule,
    RedisModule,
    EmailModule,

    // Feature Modules
    AuthModule,
    MfaModule,
    OrganizationsModule,
    ProjectsModule,
    ApiKeysModule,
    AuditLogsModule,
    WebhooksModule,
    PaymentModule,
  ],
  providers: [
    // Global Services
    EncryptionService,

    // Global Exception Filter
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    // Global Rate Limiting Guard
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    // Global JWT Auth Guard
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
  exports: [EncryptionService],
})
export class AppModule { }
