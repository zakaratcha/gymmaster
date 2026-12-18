import { expect } from '@playwright/test';
import type { Page as PlaywrightPage } from 'playwright';

import { Block } from '../../../classes/Block';

/** Сообщение экрана «Упражнения» о том, что сделано с упражнением. */
export class ExercisesNoticeBlock extends Block {
  readonly selectors = {
    root: '.Exercises-Notice'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async expectText(text: string): Promise<void> {
    await expect(this.findBySelector('root')).toHaveText(text);
    await expect(this.findBySelector('root')).toHaveRole('status');
  }

  async expectAbsent(): Promise<void> {
    await expect(this.findBySelector('root')).toHaveCount(0);
  }

  /** Сообщение целиком в окне: за край прокрученного списка оно не уходит. */
  async expectInViewport(): Promise<void> {
    await expect(this.findBySelector('root')).toBeInViewport({ ratio: 1 });
  }
}
