import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.ts';
import { ExercisesModule } from '../exercises/exercises.module.ts';
import { TrainersController } from './trainers.controller.ts';
import { TrainersService } from './trainers.service.ts';

@Module({
  imports: [ExercisesModule, AuthModule],
  controllers: [TrainersController],
  providers: [TrainersService]
})
export class TrainersModule {}
