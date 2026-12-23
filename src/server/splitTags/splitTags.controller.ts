import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';

import type { SplitTagsResponse, SplitTagUsageResponse } from '../../services/splitTags/splitTags.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { CurrentTrainer } from '../auth/currentTrainer.decorator.ts';
import { validatorSchema } from '../common/validatorSchema.ts';
import {
  validateAddSplitTagInput,
  type ValidatedAddSplitTagInput,
  type ValidatedRenameSplitTagInput,
  validateSplitTagQuery
} from './splitTags.mapper.ts';
import { SplitTagsService } from './splitTags.service.ts';

const tagQuery = { schema: validatorSchema(validateSplitTagQuery) };

@Controller('clients/:clientId/split-tags')
export class SplitTagsController {
  constructor(private readonly splitTagsService: SplitTagsService) {}

  @Get()
  findAll(@CurrentTrainer() trainer: AuthContext, @Param('clientId') clientId: string): Promise<SplitTagsResponse> {
    return this.splitTagsService.findAll(trainer, clientId);
  }

  @Post()
  @HttpCode(200)
  add(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Body({ schema: validatorSchema(validateAddSplitTagInput) }) input: ValidatedAddSplitTagInput
  ): Promise<SplitTagsResponse> {
    return this.splitTagsService.add(trainer, clientId, input);
  }

  @Patch()
  rename(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Query('tag', tagQuery) tag: string,
    @Body({ schema: validatorSchema(validateAddSplitTagInput) }) input: ValidatedRenameSplitTagInput
  ): Promise<SplitTagsResponse> {
    return this.splitTagsService.rename(trainer, clientId, tag, input);
  }

  @Delete()
  remove(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Query('tag', tagQuery) tag: string
  ): Promise<SplitTagsResponse> {
    return this.splitTagsService.remove(trainer, clientId, tag);
  }

  @Get('usage')
  findUsage(
    @CurrentTrainer() trainer: AuthContext,
    @Param('clientId') clientId: string,
    @Query('tag', tagQuery) tag: string
  ): Promise<SplitTagUsageResponse> {
    return this.splitTagsService.findUsage(trainer, clientId, tag);
  }
}
