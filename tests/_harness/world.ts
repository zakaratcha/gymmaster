import { type IWorldOptions, World } from '@cucumber/cucumber';
import type { Browser, BrowserContext, CDPSession, Page } from 'playwright';

import type { WorkoutSession } from '../../src/services/workoutSessions/workoutSessions.models';

export class CustomWorld extends World {
  browser!: Browser;
  context!: BrowserContext;
  page!: Page;
  completedWorkoutSessions?: readonly WorkoutSession[];
  /** Учётные данные последнего входа в браузере. */
  credentials?: { readonly email: string; readonly password: string };
  /** Адрес экрана тренировки закрытой страницы. */
  workoutUrl?: string;
  /** Отпускает задержанный сценарием ответ на удаление упражнения. */
  respondToExerciseDeletion?: () => void;
  /** Часы страницы стоят: время двигает только шаг «проходит N секунд». */
  browserClockPaused?: boolean;
  /** Сессия CDP страницы: скорость анимаций действует, пока сессия открыта. */
  animationSession?: CDPSession;

  constructor(options: IWorldOptions) {
    super(options);
  }
}
