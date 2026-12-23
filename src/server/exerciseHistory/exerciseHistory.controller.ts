import { Controller, Get, Param } from '@nestjs/common';

import type { ExerciseHistoryResponse } from '../../services/exerciseHistory/exerciseHistory.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { CurrentTrainer } from '../auth/currentTrainer.decorator.ts';
import { ExerciseHistoryService } from './exerciseHistory.service.ts';

@Controller('clients/:clientId/exercise-history')
export class ExerciseHistoryController {
  constructor(private readonly exerciseHistoryService: ExerciseHistoryService) {}

  @Get(':exerciseId')
  findOne(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Param('exerciseId') exerciseId: string
  ): Promise<ExerciseHistoryResponse> {
    return this.exerciseHistoryService.findOne(trainer, clientId, exerciseId);
  }
}
