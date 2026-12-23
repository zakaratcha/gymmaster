import { Module } from '@nestjs/common';

import { MeasuresModule } from '../measures/measures.module.ts';
import { SetValuesService } from './setValues.service.ts';

@Module({
  imports: [MeasuresModule],
  providers: [SetValuesService],
  exports: [SetValuesService]
})
export class SetValuesModule {}
