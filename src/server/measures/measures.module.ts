import { Module } from '@nestjs/common';

import { MeasuresService } from './measures.service.ts';
import { MeasureUsageService } from './measureUsage.service.ts';

@Module({
  providers: [MeasuresService, MeasureUsageService],
  exports: [MeasuresService]
})
export class MeasuresModule {}
