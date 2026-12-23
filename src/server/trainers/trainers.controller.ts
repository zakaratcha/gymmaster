import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';

import type { AdminTrainerResponse, AdminTrainersResponse } from '../../services/trainers/trainers.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { CurrentTrainer } from '../auth/currentTrainer.decorator.ts';
import { validatorSchema } from '../common/validatorSchema.ts';
import { AdminActionLimitGuard } from './adminActionLimit.guard.ts';
import { PlatformAdminGuard } from './platformAdmin.guard.ts';
import {
  validateCreateTrainerInput,
  type ValidatedCreateTrainerInput,
  type ValidatedResetTrainerPasswordInput,
  type ValidatedUpdateTrainerStatusInput,
  validateResetTrainerPasswordInput,
  validateUpdateTrainerStatusInput
} from './trainers.mapper.ts';
import { TrainersService } from './trainers.service.ts';

@Controller('admin/trainers')
@UseGuards(PlatformAdminGuard)
export class TrainersController {
  constructor(private readonly trainersService: TrainersService) {}

  @Get()
  findAll(@CurrentTrainer() trainer: AuthContext): Promise<AdminTrainersResponse> {
    return this.trainersService.findAll(trainer);
  }

  @Post()
  @UseGuards(AdminActionLimitGuard)
  create(
    @Body({ schema: validatorSchema(validateCreateTrainerInput) }) input: ValidatedCreateTrainerInput
  ): Promise<AdminTrainerResponse> {
    return this.trainersService.create(input, { platformAdmin: false });
  }

  @Patch(':id/status')
  @UseGuards(AdminActionLimitGuard)
  updateStatus(
    @CurrentTrainer() trainer: AuthContext,
    @Param('id') id: string,
    @Body({ schema: validatorSchema(validateUpdateTrainerStatusInput) }) input: ValidatedUpdateTrainerStatusInput
  ): Promise<AdminTrainerResponse> {
    return this.trainersService.updateStatus(trainer, id, input);
  }

  @Put(':id/password')
  @UseGuards(AdminActionLimitGuard)
  @HttpCode(204)
  resetPassword(
    @CurrentTrainer() trainer: AuthContext,
    @Param('id') id: string,
    @Body({ schema: validatorSchema(validateResetTrainerPasswordInput) }) input: ValidatedResetTrainerPasswordInput
  ): Promise<void> {
    return this.trainersService.resetPassword(trainer, id, input);
  }
}
