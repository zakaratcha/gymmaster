import { Module } from '@nestjs/common';

import { MeasuresModule } from '../measures/measures.module.ts';
import { SetValuesModule } from '../setValues/setValues.module.ts';
import { ExercisesController } from './exercises.controller.ts';
import { ExercisesService } from './exercises.service.ts';
import { ExerciseSeedService } from './exerciseSeed.service.ts';
import { ExerciseTagsService } from './exerciseTags.service.ts';
import { ExerciseUsageService } from './exerciseUsage.service.ts';

@Module({
  imports: [MeasuresModule, SetValuesModule],
  controllers: [ExercisesController],
  providers: [ExercisesService, ExerciseTagsService, ExerciseUsageService, ExerciseSeedService],
  exports: [ExerciseSeedService]
})
export class ExercisesModule {}
