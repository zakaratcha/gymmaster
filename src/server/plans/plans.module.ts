import { Module } from '@nestjs/common';

import { MeasuresModule } from '../measures/measures.module.ts';
import { SetValuesModule } from '../setValues/setValues.module.ts';
import { SplitTagsModule } from '../splitTags/splitTags.module.ts';
import { PlansController } from './plans.controller.ts';
import { PlansService } from './plans.service.ts';

@Module({
  imports: [SplitTagsModule, MeasuresModule, SetValuesModule],
  controllers: [PlansController],
  providers: [PlansService],
  exports: [PlansService]
})
export class PlansModule {}
