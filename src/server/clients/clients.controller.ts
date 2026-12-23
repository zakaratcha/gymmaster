import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';

import type { ClientResponse, ClientsListResponse } from '../../services/clients/clients.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { CurrentTrainer } from '../auth/currentTrainer.decorator.ts';
import { validatorSchema } from '../common/validatorSchema.ts';
import {
  validateCreateClientInput,
  type ValidatedCreateClientInput,
  type ValidatedUpdateClientInput,
  validateUpdateClientInput
} from './clients.mapper.ts';
import { ClientsService } from './clients.service.ts';

@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Get()
  findAll(@CurrentTrainer() trainer: AuthContext): Promise<ClientsListResponse> {
    return this.clientsService.findAll(trainer);
  }

  @Post()
  create(
    @CurrentTrainer() trainer: AuthContext,
    @Body({ schema: validatorSchema(validateCreateClientInput) }) input: ValidatedCreateClientInput
  ): Promise<ClientResponse> {
    return this.clientsService.create(trainer, input);
  }

  @Get(':id')
  findOne(@CurrentTrainer() trainer: AuthContext, @Param('id') id: string): Promise<ClientResponse> {
    return this.clientsService.findOne(trainer, id);
  }

  @Patch(':id')
  update(
    @CurrentTrainer() trainer: AuthContext,
    @Param('id') id: string,
    @Body({ schema: validatorSchema(validateUpdateClientInput) }) input: ValidatedUpdateClientInput
  ): Promise<ClientResponse> {
    return this.clientsService.update(trainer, id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentTrainer() trainer: AuthContext, @Param('id') id: string): Promise<void> {
    return this.clientsService.remove(trainer, id);
  }
}
