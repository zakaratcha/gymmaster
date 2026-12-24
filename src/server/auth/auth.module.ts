import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { AuthController } from './auth.controller.ts';
import { AuthGuard } from './auth.guard.ts';
import { AuthService } from './auth.service.ts';
import { AuthJournalService } from './authJournal.service.ts';
import { RateLimitsService } from './rateLimits.service.ts';
import { SessionsService } from './sessions.service.ts';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionsService,
    RateLimitsService,
    AuthJournalService,
    { provide: APP_GUARD, useClass: AuthGuard }
  ],
  exports: [RateLimitsService, AuthJournalService]
})
export class AuthModule {}
