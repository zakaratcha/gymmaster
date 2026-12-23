import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';

import { AuthModule } from './auth/auth.module.ts';
import { ClientsModule } from './clients/clients.module.ts';
import { ApiExceptionFilter } from './common/apiException.filter.ts';
import { ValidationError } from './common/domainErrors.ts';
import { DatabaseModule } from './db/database.module.ts';

@Module({
  imports: [DatabaseModule, AuthModule, ClientsModule],
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    {
      provide: APP_PIPE,
      useValue: new StandardSchemaValidationPipe({
        exceptionFactory: issues => new ValidationError(issues.map(issue => issue.message).join('; '))
      })
    }
  ]
})
export class AppModule {}
