import { type DynamicModule, Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';

import { AuthModule } from './auth/auth.module.ts';
import type { AuthSettings } from './auth/authSettings.models.ts';
import { AuthSettingsModule } from './auth/authSettings.module.ts';
import { ClientsModule } from './clients/clients.module.ts';
import { ApiExceptionFilter } from './common/apiException.filter.ts';
import { ValidationError } from './common/domainErrors.ts';
import { DatabaseModule } from './db/database.module.ts';
import type { DatabaseService } from './db/database.service.ts';
import { ExerciseHistoryModule } from './exerciseHistory/exerciseHistory.module.ts';
import { ExercisesModule } from './exercises/exercises.module.ts';
import { MeasuresModule } from './measures/measures.module.ts';
import { PlansModule } from './plans/plans.module.ts';
import { SetValuesModule } from './setValues/setValues.module.ts';
import { SplitTagsModule } from './splitTags/splitTags.module.ts';
import { TrainersModule } from './trainers/trainers.module.ts';
import { WorkoutSessionsModule } from './workoutSessions/workoutSessions.module.ts';

type AppModuleOptions = {
  readonly database: DatabaseService;
  readonly authSettings: AuthSettings;
};

@Module({
  imports: [
    AuthModule,
    ClientsModule,
    SplitTagsModule,
    MeasuresModule,
    SetValuesModule,
    ExercisesModule,
    ExerciseHistoryModule,
    PlansModule,
    WorkoutSessionsModule,
    TrainersModule
  ],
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
export class AppModule {
  /** Корень приложения с соединением и настройками входа от точки входа. */
  static forRoot(options: AppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [DatabaseModule.forRoot(options.database), AuthSettingsModule.forRoot(options.authSettings)]
    };
  }
}
