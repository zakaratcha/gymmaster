import { Module } from '@nestjs/common';

import { SplitTagsController } from './splitTags.controller.ts';
import { SplitTagsService } from './splitTags.service.ts';

@Module({
  controllers: [SplitTagsController],
  providers: [SplitTagsService],
  exports: [SplitTagsService]
})
export class SplitTagsModule {}
