import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';

import type {
  CompletedWorkoutSessionsResponse,
  UnmarkedSetsChoice,
  WorkoutSessionActiveResponse,
  WorkoutSessionLatestCompletedResponse,
  WorkoutSessionPreviousResponse,
  WorkoutSessionResponse
} from '../../services/workoutSessions/workoutSessions.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { CurrentTrainer } from '../auth/currentTrainer.decorator.ts';
import { validatorSchema } from '../common/validatorSchema.ts';
import {
  validateCompleteWorkoutSessionInput,
  validateCreateWorkoutSessionInput,
  type ValidatedCreateWorkoutSessionInput,
  type ValidatedUpdateWorkoutSessionInput,
  validateSplitTagFilterQuery,
  validateUpdateWorkoutSessionInput
} from './workoutSessions.mapper.ts';
import { WorkoutSessionsService } from './workoutSessions.service.ts';

const splitTagQuery = { schema: validatorSchema(validateSplitTagFilterQuery) };

@Controller('clients/:clientId/workout-sessions')
export class WorkoutSessionsController {
  constructor(private readonly workoutSessionsService: WorkoutSessionsService) {}

  @Post()
  create(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Body({ schema: validatorSchema(validateCreateWorkoutSessionInput) }) input: ValidatedCreateWorkoutSessionInput
  ): Promise<WorkoutSessionResponse> {
    return this.workoutSessionsService.create(trainer, clientId, input);
  }

  @Get()
  findCompleted(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Query('splitTag', splitTagQuery) splitTag: string | undefined
  ): Promise<CompletedWorkoutSessionsResponse> {
    return this.workoutSessionsService.findCompleted(trainer, clientId, splitTag);
  }

  // До `:sessionId`: обработчики регистрируются в порядке объявления, иначе `active` и `latest-completed` считались бы
  // id тренировки.
  @Get('active')
  findActive(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string
  ): Promise<WorkoutSessionActiveResponse> {
    return this.workoutSessionsService.findActive(trainer, clientId);
  }

  @Get('latest-completed')
  findLatestCompleted(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string
  ): Promise<WorkoutSessionLatestCompletedResponse> {
    return this.workoutSessionsService.findLatestCompleted(trainer, clientId);
  }

  @Get(':sessionId')
  findOne(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Param('sessionId') sessionId: string
  ): Promise<WorkoutSessionResponse> {
    return this.workoutSessionsService.findOne(trainer, clientId, sessionId);
  }

  @Get(':sessionId/previous')
  findPrevious(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Param('sessionId') sessionId: string
  ): Promise<WorkoutSessionPreviousResponse> {
    return this.workoutSessionsService.findPrevious(trainer, clientId, sessionId);
  }

  @Patch(':sessionId')
  update(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Param('sessionId') sessionId: string,
    @Body({ schema: validatorSchema(validateUpdateWorkoutSessionInput) }) input: ValidatedUpdateWorkoutSessionInput
  ): Promise<WorkoutSessionResponse> {
    return this.workoutSessionsService.update(trainer, clientId, sessionId, input);
  }

  @Post(':sessionId/complete')
  @HttpCode(200)
  complete(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Param('sessionId') sessionId: string,
    @Body({ schema: validatorSchema(validateCompleteWorkoutSessionInput) }) unmarkedSets: UnmarkedSetsChoice
  ): Promise<WorkoutSessionResponse> {
    return this.workoutSessionsService.complete(trainer, clientId, sessionId, unmarkedSets);
  }

  @Delete(':sessionId')
  @HttpCode(204)
  cancel(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Param('sessionId') sessionId: string
  ): Promise<void> {
    return this.workoutSessionsService.cancel(trainer, clientId, sessionId);
  }
}
