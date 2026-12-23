import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';

import type {
  CustomMeasuresResponse,
  CustomTagsResponse,
  DeleteExerciseResponse,
  ExerciseResponse,
  ExercisesListResponse
} from '../../services/exercises/exercises.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { CurrentTrainer } from '../auth/currentTrainer.decorator.ts';
import { validatorSchema } from '../common/validatorSchema.ts';
import {
  validateCreateExerciseInput,
  type ValidatedCreateExerciseInput,
  type ValidatedUpdateExerciseInput,
  validateIncludeArchivedQuery,
  validateUpdateExerciseInput
} from './exercises.mapper.ts';
import { ExercisesService } from './exercises.service.ts';

const includeArchivedQuery = { schema: validatorSchema(validateIncludeArchivedQuery) };

@Controller('exercises')
export class ExercisesController {
  constructor(private readonly exercisesService: ExercisesService) {}

  @Get()
  findAll(
    @CurrentTrainer() trainer: AuthContext,
    @Query('includeArchived', includeArchivedQuery) includeArchived: boolean
  ): Promise<ExercisesListResponse> {
    return this.exercisesService.findAll(trainer, includeArchived);
  }

  @Post()
  create(
    @CurrentTrainer() trainer: AuthContext,
    @Body({ schema: validatorSchema(validateCreateExerciseInput) }) input: ValidatedCreateExerciseInput
  ): ExerciseResponse {
    return this.exercisesService.create(trainer, input);
  }

  // До `:id`: обработчики регистрируются в порядке объявления, иначе `custom-tags` и `custom-measures` считались бы
  // id упражнения.
  @Get('custom-tags')
  findCustomTags(@CurrentTrainer() trainer: AuthContext): CustomTagsResponse {
    return this.exercisesService.findCustomTags(trainer);
  }

  @Get('custom-measures')
  findCustomMeasures(@CurrentTrainer() trainer: AuthContext): CustomMeasuresResponse {
    return this.exercisesService.findCustomMeasures(trainer);
  }

  @Delete('custom-measures/:id')
  @HttpCode(204)
  removeCustomMeasure(@CurrentTrainer() trainer: AuthContext, @Param('id') id: string): void {
    this.exercisesService.removeCustomMeasure(trainer, id);
  }

  @Get(':id')
  findOne(@CurrentTrainer() trainer: AuthContext, @Param('id') id: string): ExerciseResponse {
    return this.exercisesService.findOne(trainer, id);
  }

  @Patch(':id')
  update(
    @CurrentTrainer() trainer: AuthContext,
    @Param('id') id: string,
    @Body({ schema: validatorSchema(validateUpdateExerciseInput) }) input: ValidatedUpdateExerciseInput
  ): ExerciseResponse {
    return this.exercisesService.update(trainer, id, input);
  }

  @Delete(':id')
  remove(@CurrentTrainer() trainer: AuthContext, @Param('id') id: string): DeleteExerciseResponse {
    return this.exercisesService.remove(trainer, id);
  }
}
