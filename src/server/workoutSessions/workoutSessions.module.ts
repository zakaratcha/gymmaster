import { Module } from '@nestjs/common';

import { MeasuresModule } from '../measures/measures.module.ts';
import { PlansModule } from '../plans/plans.module.ts';
import { SetValuesModule } from '../setValues/setValues.module.ts';
import { SplitTagsModule } from '../splitTags/splitTags.module.ts';
import { ActiveWorkoutSessionsController } from './activeWorkoutSessions.controller.ts';
import { WorkoutSessionsController } from './workoutSessions.controller.ts';
import { WorkoutSessionsService } from './workoutSessions.service.ts';

@Module({
  imports: [SplitTagsModule, MeasuresModule, SetValuesModule, PlansModule],
  controllers: [WorkoutSessionsController, ActiveWorkoutSessionsController],
  providers: [WorkoutSessionsService]
})
export class WorkoutSessionsModule {}
