import { Module } from '@nestjs/common';

import { SetValuesModule } from '../setValues/setValues.module.ts';
import { ExerciseHistoryController } from './exerciseHistory.controller.ts';
import { ExerciseHistoryService } from './exerciseHistory.service.ts';

@Module({
  imports: [SetValuesModule],
  controllers: [ExerciseHistoryController],
  providers: [ExerciseHistoryService]
})
export class ExerciseHistoryModule {}
