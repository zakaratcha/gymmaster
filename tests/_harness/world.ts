import { type IWorldOptions, World } from '@cucumber/cucumber';
import type { Browser, BrowserContext, Page } from 'playwright';

import type { WorkoutSession } from '../../src/services/workoutSessions/workoutSessions.models';

export class CustomWorld extends World {
  browser!: Browser;
  context!: BrowserContext;
  page!: Page;
  completedWorkoutSessions?: readonly WorkoutSession[];

  constructor(options: IWorldOptions) {
    super(options);
  }
}
