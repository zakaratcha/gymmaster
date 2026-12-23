import { Controller, Get } from '@nestjs/common';

import type { ActiveWorkoutSessionsResponse } from '../../services/workoutSessions/workoutSessions.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { CurrentTrainer } from '../auth/currentTrainer.decorator.ts';
import { WorkoutSessionsService } from './workoutSessions.service.ts';

@Controller('workout-sessions')
export class ActiveWorkoutSessionsController {
  constructor(private readonly workoutSessionsService: WorkoutSessionsService) {}

  @Get('active')
  findAllActive(@CurrentTrainer() trainer: AuthContext): Promise<ActiveWorkoutSessionsResponse> {
    return this.workoutSessionsService.findAllActive(trainer);
  }
}
