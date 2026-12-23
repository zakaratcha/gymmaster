import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';

import type { PlanResponse, PlansListPeriod, PlansListResponse } from '../../services/plans/plans.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { CurrentTrainer } from '../auth/currentTrainer.decorator.ts';
import { validatorSchema } from '../common/validatorSchema.ts';
import {
  validateCreatePlanInput,
  type ValidatedCreatePlanInput,
  type ValidatedUpdatePlanInput,
  validatePeriodQuery,
  validateUpdatePlanInput
} from './plans.mapper.ts';
import { PlansService } from './plans.service.ts';

const periodQuery = { schema: validatorSchema(validatePeriodQuery) };

@Controller('clients/:clientId/plans')
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @Get()
  findAll(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Query('period', periodQuery) period: PlansListPeriod
  ): Promise<PlansListResponse> {
    return this.plansService.findAll(trainer, clientId, period);
  }

  @Post()
  create(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Body({ schema: validatorSchema(validateCreatePlanInput) }) input: ValidatedCreatePlanInput
  ): Promise<PlanResponse> {
    return this.plansService.create(trainer, clientId, input);
  }

  @Get(':planId')
  findOne(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Param('planId') planId: string
  ): PlanResponse {
    return this.plansService.findOne(trainer, clientId, planId);
  }

  @Patch(':planId')
  update(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Param('planId') planId: string,
    @Body({ schema: validatorSchema(validateUpdatePlanInput) }) input: ValidatedUpdatePlanInput
  ): Promise<PlanResponse> {
    return this.plansService.update(trainer, clientId, planId, input);
  }

  @Delete(':planId')
  @HttpCode(204)
  remove(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Param('planId') planId: string
  ): void {
    this.plansService.remove(trainer, clientId, planId);
  }
}
