import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { PlannedExerciseInput, PlannedWorkout } from '../../../../src/services/plans/plans.models';
import { loginWithCredentials } from '../../commands/auth/apiSession';
import { findClientByName } from '../../commands/clients/findClientByName';
import { listExercisesAsAdmin } from '../../commands/exercises/listExercises';
import { createPlan } from '../../commands/plans/plans';
import {
  completeWorkoutSession,
  createWorkoutSession,
  updateWorkoutSession
} from '../../commands/workoutSessions/workoutSessions';
import { parsePlanText } from '../../utils/planText';
import { toSetInput } from '../../utils/setValues';
import type { CustomWorld } from '../../world';
import { ActiveWorkoutTabsBlock } from '../ActiveWorkoutTabs/ActiveWorkoutTabs.block';
import { AppBlock } from '../App/App.block';
import { ClientHubBlock } from '../ClientHub/ClientHub.block';
import { ExercisePickerBlock } from '../ExercisePicker/ExercisePicker.block';
import { ExercisesBlock } from '../Exercises/Exercises.block';
import { LoginFormBlock } from '../LoginForm/LoginForm.block';
import { PreviousWorkoutComparisonBlock } from '../PreviousWorkoutComparison/PreviousWorkoutComparison.block';
import { ShellBlock } from '../Shell/Shell.block';
import { type SaveStatusAction, type SetMarkAction, WorkoutSessionBlock } from './WorkoutSession.block';

async function requireExerciseId(exerciseName: string): Promise<string> {
  const response = await listExercisesAsAdmin();
  const exercise = response.exercises.find(item => item.name === exerciseName);
  if (exercise === undefined) {
    throw new Error(`Упражнение "${exerciseName}" не найдено`);
  }

  return exercise.id;
}

async function createPlanWithExercise(
  clientName: string,
  plannedDate: string,
  splitTag: string,
  exerciseName: string
): Promise<PlannedWorkout> {
  const client = await findClientByName(clientName);
  return await createPlan(client.id, {
    plannedDate,
    splitTag,
    exercises: [
      {
        exerciseId: await requireExerciseId(exerciseName),
        sets: [toSetInput({ reps: 8, weightKg: 80.5 }), toSetInput({ reps: 10, weightKg: 82.5 })]
      }
    ]
  });
}

Given(
  'для клиента {string} создан план {string} с упражнением {string}',
  async function (this: CustomWorld, clientName: string, splitTag: string, exerciseName: string) {
    await createPlanWithExercise(clientName, '2099-12-31', splitTag, exerciseName);
  }
);

Given(
  'для клиента {string} создан план {string} на дату {string} с упражнением {string}',
  async function (this: CustomWorld, clientName: string, splitTag: string, plannedDate: string, exerciseName: string) {
    await createPlanWithExercise(clientName, plannedDate, splitTag, exerciseName);
  }
);

Given(
  'для клиента {string} завершена тренировка по плану {string} на дату {string} с упражнением {string}',
  async function (this: CustomWorld, clientName: string, splitTag: string, plannedDate: string, exerciseName: string) {
    const plan = await createPlanWithExercise(clientName, plannedDate, splitTag, exerciseName);
    const created = await createWorkoutSession(plan.clientId, { plannedWorkoutId: plan.id });
    await completeWorkoutSession(plan.clientId, created.workoutSession.id);
  }
);

Given(
  'для клиента {string} создан план {string} с упражнениями {string} и {string}',
  async function (
    this: CustomWorld,
    clientName: string,
    splitTag: string,
    firstExercise: string,
    secondExercise: string
  ) {
    const client = await findClientByName(clientName);
    await createPlan(client.id, {
      plannedDate: '2099-12-31',
      splitTag,
      exercises: [
        { exerciseId: await requireExerciseId(firstExercise), sets: [toSetInput({ reps: 8, weightKg: 80.5 })] },
        { exerciseId: await requireExerciseId(secondExercise), sets: [toSetInput({ reps: 10, weightKg: 50 })] }
      ]
    });
  }
);

Given(
  'для клиента {string} создана завершённая тренировка без плана с тегом {string}, упражнением {string}, повторами {int} и весом {float}',
  async function (clientName: string, splitTag: string, exerciseName: string, reps: number, weightKg: number) {
    const client = await findClientByName(clientName);
    const created = await createWorkoutSession(client.id, { splitTag });
    await updateWorkoutSession(client.id, created.workoutSession.id, {
      exercises: [{ exerciseId: await requireExerciseId(exerciseName), sets: [toSetInput({ reps, weightKg })] }]
    });
    await completeWorkoutSession(client.id, created.workoutSession.id);
  }
);

/** Упражнения плана из текста с id упражнений справочника. */
async function parsePlanExercises(planText: string): Promise<PlannedExerciseInput[]> {
  const exercises = [];
  for (const { name, sets } of parsePlanText(planText)) {
    exercises.push({ exerciseId: await requireExerciseId(name), sets: sets.map(set => toSetInput(set)) });
  }

  return exercises;
}

Given(
  'для клиента {string} создан план {string} с подходами {string}',
  async function (this: CustomWorld, clientName: string, splitTag: string, planText: string) {
    const client = await findClientByName(clientName);
    await createPlan(client.id, { plannedDate: '2099-12-31', splitTag, exercises: await parsePlanExercises(planText) });
  }
);

When(
  'я отмечаю подход {int} упражнения {string} выполненным',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).markSet(exerciseName, setPosition - 1, 'Отметить выполненным');
  }
);

// Упражнение по номеру — для повторяющихся упражнений: по названию вхождения не различить.
When(
  'я отмечаю подход {int} упражнения {int} выполненным',
  async function (this: CustomWorld, setPosition: number, exercisePosition: number) {
    await new WorkoutSessionBlock(this.page).markSetAt(exercisePosition - 1, setPosition - 1, 'Отметить выполненным');
  }
);

When(
  'я пропускаю подход {int} упражнения {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).markSet(exerciseName, setPosition - 1, 'Пропустить подход');
  }
);

When(
  'я снимаю отметку подхода {int} упражнения {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).markSet(exerciseName, setPosition - 1, 'Снять отметку');
  }
);

When('я нажимаю «Пропустить упражнение»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).skipCurrentExercise();
});

Given(
  'подход {int} упражнения {string} удалён из этой тренировки в другом месте',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).removeSetElsewhere(exerciseName, setPosition - 1);
  }
);

Then(
  'подход {int} упражнения {string} показывает {string} и состояние {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, target: string, state: string) {
    const block = new WorkoutSessionBlock(this.page);
    await block.expectSetTarget(exerciseName, setPosition - 1, target);
    await block.expectSetState(exerciseName, setPosition - 1, state);
  }
);

Then(
  'подход {int} упражнения {string} показывает состояние {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, state: string) {
    await new WorkoutSessionBlock(this.page).expectSetState(exerciseName, setPosition - 1, state);
  }
);

Then(
  'подход {int} упражнения {string} не показывает цель и состояние',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).expectSetWithoutPlan(exerciseName, setPosition - 1);
  }
);

Then(
  'у подхода {int} упражнения {string} есть действия {string} и {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, first: string, second: string) {
    const block = new WorkoutSessionBlock(this.page);
    await block.expectSetAction(exerciseName, setPosition - 1, first as SetMarkAction);
    await block.expectSetAction(exerciseName, setPosition - 1, second as SetMarkAction);
  }
);

Then(
  'у подхода {int} упражнения {string} нет действия {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, action: string) {
    await new WorkoutSessionBlock(this.page).expectNoSetAction(exerciseName, setPosition - 1, action as SetMarkAction);
  }
);

Then('действия «Пропустить упражнение» нет', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoSkipExercise();
});

Then('вкладка показывает сообщение {string}', async function (this: CustomWorld, text: string) {
  await new WorkoutSessionBlock(this.page).expectNotice(text);
});

Given('вкладка показала сообщение {string}', async function (this: CustomWorld, text: string) {
  await new WorkoutSessionBlock(this.page).expectNotice(text);
});

Then('сообщение вкладки {string} целиком видно на экране', async function (this: CustomWorld, text: string) {
  await new WorkoutSessionBlock(this.page).expectNoticeFullyVisible(text);
});

Then('вкладка не показывает сообщение {string}', async function (this: CustomWorld, text: string) {
  await new WorkoutSessionBlock(this.page).expectNoNotice(text);
});

Then('окно поверх вкладки не открыто', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoOverlay();
});

Then('окно завершения тренировки показывает {string}', async function (this: CustomWorld, text: string) {
  await new WorkoutSessionBlock(this.page).expectCompleteDialogText(text);
});

Then('окно завершения тренировки не показывает {string}', async function (this: CustomWorld, text: string) {
  await new WorkoutSessionBlock(this.page).expectNoCompleteDialogText(text);
});

When('я начинаю тренировку с плана {string}', async function (this: CustomWorld, splitTag: string) {
  await new ClientHubBlock(this.page).startPlan(splitTag);
  await new WorkoutSessionBlock(this.page).waitForReady();
});

When('я возвращаюсь к карточке клиента', async function (this: CustomWorld) {
  await this.page.getByRole('link', { name: 'Вернуться в кабинет' }).click();
  await new ClientHubBlock(this.page).waitForReady();
});

Given(
  'следующий запуск тренировки на карточке завершится ошибкой {int}',
  async function (this: CustomWorld, status: number) {
    await new ClientHubBlock(this.page).failNextStart(status);
  }
);

When('я открываю запуск тренировки с плана {string}', async function (this: CustomWorld, splitTag: string) {
  await new ClientHubBlock(this.page).openStartDialog(splitTag);
});

When('я запускаю тренировку, ожидая ошибку {int}', async function (this: CustomWorld, status: number) {
  await new ClientHubBlock(this.page).submitStart(status);
});

Then('диалог запуска тренировки показывает ошибку {string}', async function (this: CustomWorld, message: string) {
  await new ClientHubBlock(this.page).expectStartError(message);
});

Then(
  'на карточке клиента отображается активная тренировка {string}',
  async function (this: CustomWorld, splitTag: string) {
    await new ClientHubBlock(this.page).expectActiveWorkout(splitTag);
  }
);

When('я открываю активную тренировку', async function (this: CustomWorld) {
  await new ClientHubBlock(this.page).openActiveWorkout();
  await new WorkoutSessionBlock(this.page).waitForReady();
});

When(
  'я редактирую подход {int} с повторами {string} и весом {string}',
  async function (this: CustomWorld, setPosition: number, reps: string, weightKg: string) {
    await new WorkoutSessionBlock(this.page).fillSet(0, setPosition - 1, reps, weightKg);
  }
);

When(
  'я редактирую подход {int} упражнения {int} с повторами {string} и весом {string}',
  async function (this: CustomWorld, setPosition: number, exercisePosition: number, reps: string, weightKg: string) {
    await new WorkoutSessionBlock(this.page).fillSet(exercisePosition - 1, setPosition - 1, reps, weightKg);
  }
);

When('я добавляю подход в упражнение {int}', async function (this: CustomWorld, exercisePosition: number) {
  await new WorkoutSessionBlock(this.page).addSet(exercisePosition - 1);
});

When(
  'я удаляю подход {int} из упражнения {int}',
  async function (this: CustomWorld, setPosition: number, exercisePosition: number) {
    await new WorkoutSessionBlock(this.page).removeSet(exercisePosition - 1, setPosition - 1);
  }
);

When(
  'я копирую подход {int} упражнения {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).copySet(exerciseName, setPosition - 1);
  }
);

When(
  'я с клавиатуры копирую подход {int} упражнения {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).copySetFromKeyboard(exerciseName, setPosition - 1);
  }
);

Given('следующее сохранение факта завершится ошибкой {int}', async function (this: CustomWorld, status: number) {
  await new WorkoutSessionBlock(this.page).failNextSave(status);
});

Then(
  'подход {int} содержит повторы {string} и вес {string}',
  async function (this: CustomWorld, setPosition: number, reps: string, weightKg: string) {
    await new WorkoutSessionBlock(this.page).expectSetInputs(0, setPosition - 1, reps, weightKg);
  }
);

Then(
  'подход {int} упражнения {int} содержит повторы {string} и вес {string}',
  async function (this: CustomWorld, setPosition: number, exercisePosition: number, reps: string, weightKg: string) {
    await new WorkoutSessionBlock(this.page).expectSetInputs(exercisePosition - 1, setPosition - 1, reps, weightKg);
  }
);

When('я добавляю упражнение {string}', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).addExercise(exerciseName);
});

When('я удаляю упражнение {int}', async function (this: CustomWorld, exercisePosition: number) {
  await new WorkoutSessionBlock(this.page).removeExercise(exercisePosition - 1);
});

When('я перемещаю упражнение {int} вверх', async function (this: CustomWorld, exercisePosition: number) {
  await new WorkoutSessionBlock(this.page).moveExercise(exercisePosition - 1, 'up');
});

When('я перемещаю упражнение {int} вниз', async function (this: CustomWorld, exercisePosition: number) {
  await new WorkoutSessionBlock(this.page).moveExercise(exercisePosition - 1, 'down');
});

Then('фактические упражнения идут в порядке {string}', async function (this: CustomWorld, order: string) {
  await new WorkoutSessionBlock(this.page).expectExerciseOrder(order.split(',').map(name => name.trim()));
});

// Завершает, ничего не убирая, при любом виде окна завершения.
When('я завершаю тренировку', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).completeAndWaitForResult();
});

Then('адрес страницы — экран тренировки', async function (this: CustomWorld) {
  await expect(this.page).toHaveURL(/\/workouts\/[^/]+\/[^/]+$/);
});

When('я открываю последний завершённый результат', async function (this: CustomWorld) {
  await new ClientHubBlock(this.page).openLatestCompletedResult();
  await new WorkoutSessionBlock(this.page).waitForReady();
});

When('я перезагружаю страницу тренировки', async function (this: CustomWorld) {
  const block = new WorkoutSessionBlock(this.page);
  await (this.browserClockPaused === true ? block.reloadWithPausedClock() : block.reload());
});

Then(
  'последний завершённый результат содержит {string} и {string}',
  async function (this: CustomWorld, splitTag: string, stats: string) {
    await new ClientHubBlock(this.page).expectLatestCompleted(splitTag, stats);
  }
);

Then(
  'завершённая тренировка без плана показывает упражнение {string} с повторами {int} и весом {float}',
  async function (this: CustomWorld, exerciseName: string, reps: number, weightKg: number) {
    await new WorkoutSessionBlock(this.page).expectCompletedSet(exerciseName, 0, `${weightKg} кг × ${reps}`);
  }
);

Then('тренировка отображается как завершённая', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCompleted();
});

Then(
  'на экране тренировки есть переход к сравнению с прошлой {string}',
  async function (this: CustomWorld, splitTag: string) {
    await new WorkoutSessionBlock(this.page).expectPreviousTransition(splitTag);
  }
);

Then('на экране тренировки нет перехода к сравнению с прошлой', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoPreviousTransition();
});

When('я открываю сравнение с прошлой тренировкой {string}', async function (this: CustomWorld, splitTag: string) {
  await new WorkoutSessionBlock(this.page).openPrevious(splitTag);
  await new PreviousWorkoutComparisonBlock(this.page).waitForReady();
});

When('я нажимаю «Завершить тренировку»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).openCompleteDialog();
});

When('я отменяю завершение тренировки', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).cancelCompleteDialog();
});

// Завершает, ничего не убирая: «Завершить и сохранить» или «Оставить и завершить» — смотря что есть в окне.
When('я подтверждаю завершение тренировки', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).confirmCompleteDialog();
});

When('я нажимаю «Завершить и сохранить»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).clickCompleteDialogAction('Завершить и сохранить');
});

When('я нажимаю «Удалить неотмеченные и завершить»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).clickCompleteDialogAction('Удалить неотмеченные и завершить');
});

When('я нажимаю «Оставить и завершить»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).clickCompleteDialogAction('Оставить и завершить');
});

Given('следующее завершение тренировки завершится ошибкой {int}', async function (this: CustomWorld, status: number) {
  await new WorkoutSessionBlock(this.page).failNextComplete(status);
});

Given('ответ на завершение тренировки задерживается', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).delayNextComplete();
});

Then('окно завершения тренировки открыто', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCompleteDialogOpen();
});

Then('окно завершения тренировки закрыто', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCompleteDialogClosed();
});

Then(
  'окно завершения тренировки открыто и показывает ошибку {string}',
  async function (this: CustomWorld, message: string) {
    await new WorkoutSessionBlock(this.page).expectCompleteDialogError(message);
  }
);

Then('кнопки окна завершения тренировки неактивны', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCompleteDialogButtonsDisabled();
});

// Точный список подписей через запятую, без крестика в шапке.
Then('в окне завершения тренировки кнопки {string}', async function (this: CustomWorld, names: string) {
  await new WorkoutSessionBlock(this.page).expectCompleteDialogActions(names.split(',').map(name => name.trim()));
});

Then('кнопки окна завершения тренировки целиком видны на экране', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCompleteDialogActionsFullyVisible();
});

Then('окно завершения тренировки не прокручивается по горизонтали', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCompleteDialogNoHorizontalScroll();
});

Then('сводка завершения показывает длительность в формате времени', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectSummaryDuration();
});

Then('сводка завершения показывает выполнение плана {string}', async function (this: CustomWorld, value: string) {
  await new WorkoutSessionBlock(this.page).expectSummaryPlanCompletion(value);
});

Then('сводка завершения показывает объём {string}', async function (this: CustomWorld, value: string) {
  await new WorkoutSessionBlock(this.page).expectSummaryVolume(value);
});

Then('сводка завершения показывает фразу, начинающуюся с «Это как »', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectSummaryPhrase();
});

Then('сводка завершения показывает фразу, начинающуюся с {string}', async function (this: CustomWorld, prefix: string) {
  await new WorkoutSessionBlock(this.page).expectSummaryPhraseStartsWith(prefix);
});

Then('в сводке завершения нет фразы «Это как …»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoSummaryPhrase();
});

Then('число во фразе сводки завершения — целое или с одним знаком после запятой', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectSummaryPhraseNumber();
});

Then('тренировка отображается как тренировка в процессе', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectInProgress();
});

Then('форма тренировки показывает ошибку {string}', async function (this: CustomWorld, message: string) {
  await new WorkoutSessionBlock(this.page).expectFormErrorText(message);
});

When('я выбираю «Отменить тренировку» в меню тренировки', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).openCancelDialog();
});

When('я возвращаюсь к тренировке из окна отмены', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).returnFromCancelDialog();
});

When('я подтверждаю отмену тренировки', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).confirmCancelDialog();
});

When('я нажимаю «Отменить тренировку» в окне подтверждения', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).clickConfirmCancelDialog();
});

Given('следующая отмена тренировки завершится ошибкой {int}', async function (this: CustomWorld, status: number) {
  await new WorkoutSessionBlock(this.page).failNextCancel(status);
});

Given('ответ на отмену тренировки задерживается', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).delayNextCancel();
});

Given('эта тренировка отменена через API', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).cancelCurrentViaApi();
});

Then('окно отмены тренировки закрыто', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCancelDialogClosed();
});

Then('окно отмены тренировки открыто', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCancelDialogOpen();
});

Then(
  'окно отмены тренировки открыто и показывает ошибку {string}',
  async function (this: CustomWorld, message: string) {
    await new WorkoutSessionBlock(this.page).expectCancelDialogError(message);
  }
);

Then('кнопки окна отмены тренировки неактивны', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCancelDialogButtonsDisabled();
});

Then('меню тренировки и кнопки «Отменить тренировку» нет', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoCancelButton();
});

Then('форма тренировки не показывает ошибку проверки', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoFormError();
});

Then(
  'текущее упражнение — {string}, номер {string}',
  async function (this: CustomWorld, exerciseName: string, position: string) {
    await new WorkoutSessionBlock(this.page).expectCurrentExercise(exerciseName, position);
  }
);

Then('текущее упражнение — {string}', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).expectCurrentExercise(exerciseName);
});

Then('главная зона показывает подходы только упражнения {string}', async function (this: CustomWorld, name: string) {
  await new WorkoutSessionBlock(this.page).expectOnlyCurrentSets(name);
});

Then('текущее упражнение помечено {string}', async function (this: CustomWorld, label: string) {
  await new WorkoutSessionBlock(this.page).expectPlanLabel(label);
});

Then('план текущего упражнения — {string}', async function (this: CustomWorld, text: string) {
  await new WorkoutSessionBlock(this.page).expectPlanText(text);
});

Then('план текущего упражнения не показывается', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoPlanText();
});

When('я нажимаю «Следующее упражнение»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).clickNext();
});

Then('кнопка «Следующее упражнение» неактивна', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNextDisabled();
});

Then('вкладка показывает «Это последнее упражнение»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectLastHint();
});

// Анимация смены упражнения

Given('анимация смены закончилась', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectSwitchFinished();
});

When('анимация смены дошла до середины', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).moveSwitchToMiddle();
});

When('я нажимаю «Отметить выполненным» на уезжающей карточке', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).pressLeavingSetDone();
});

Then(
  'карточка {string} уезжает влево, карточка {string} приходит справа',
  async function (this: CustomWorld, leaving: string, current: string) {
    await new WorkoutSessionBlock(this.page).expectSwitch({ name: leaving }, { name: current }, 'left');
  }
);

Then(
  'карточка {string} уезжает вправо, карточка {string} приходит слева',
  async function (this: CustomWorld, leaving: string, current: string) {
    await new WorkoutSessionBlock(this.page).expectSwitch({ name: leaving }, { name: current }, 'right');
  }
);

// Для одного упражнения на двух местах: по названию карточки не различить.
Then(
  'карточка {string} с номером {string} уезжает влево, карточка {string} с номером {string} приходит справа',
  async function (
    this: CustomWorld,
    leaving: string,
    leavingPosition: string,
    current: string,
    currentPosition: string
  ) {
    await new WorkoutSessionBlock(this.page).expectSwitch(
      { name: leaving, position: leavingPosition },
      { name: current, position: currentPosition },
      'left'
    );
  }
);

Then('анимация смены длится {int} мс', async function (this: CustomWorld, milliseconds: number) {
  await new WorkoutSessionBlock(this.page).expectSwitchDuration(milliseconds);
});

Then(
  'на уезжающей карточке подход {int} показывает состояние {string}',
  async function (this: CustomWorld, setPosition: number, state: string) {
    await new WorkoutSessionBlock(this.page).expectLeavingSetState(setPosition - 1, state);
  }
);

Then('в главной зоне только карточка {string}', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).expectOnlyCard(exerciseName);
});

Then('анимации смены нет', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoSwitch();
});

When('я сворачиваю список упражнений дня', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).collapseDayList();
});

Then('список упражнений дня свёрнут', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectDayListOpen(false);
});

Then(
  'список {string} развёрнут и показывает {string} и {string}',
  async function (this: CustomWorld, title: string, first: string, second: string) {
    await new WorkoutSessionBlock(this.page).expectDayList(title, [first, second]);
  }
);

Then('текущим в списке упражнений дня отмечен {string}', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).expectCurrentInDayList(exerciseName);
});

// Без проверки, раскрыта ли строка: повторное нажатие её сворачивает.
When('я нажимаю на строку {string} в списке упражнений дня', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).clickDayItem(exerciseName);
});

When('я нажимаю «Перейти к упражнению» в строке {string}', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).clickGoTo(exerciseName);
});

Then(
  '{string} в списке упражнений дня показывает {string}',
  async function (this: CustomWorld, exerciseName: string, progress: string) {
    await new WorkoutSessionBlock(this.page).expectDayProgress(exerciseName, progress);
  }
);

Then('в списке упражнений дня видны подходы {string}', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).expectDaySetsVisible(exerciseName);
});

Then('в списке упражнений дня не видны подходы {string}', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).expectDaySetsHidden(exerciseName);
});

// Столбцы таблицы: номер, текст, состояние.
Then(
  'раскрытая строка {string} показывает подходы:',
  async function (this: CustomWorld, exerciseName: string, sets: DataTable) {
    await new WorkoutSessionBlock(this.page).expectDaySets(exerciseName, sets.raw());
  }
);

Then(
  'раскрытая строка {string} показывает {string}',
  async function (this: CustomWorld, exerciseName: string, text: string) {
    await new WorkoutSessionBlock(this.page).expectDayDetailsText(exerciseName, text);
  }
);

Then(
  'в раскрытой строке {string} нет полей ввода и действий с подходами',
  async function (this: CustomWorld, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).expectDayDetailsReadonly(exerciseName);
  }
);

Then(
  'в раскрытой строке {string} нет действия «Перейти к упражнению»',
  async function (this: CustomWorld, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).expectNoGoTo(exerciseName);
  }
);

Then(
  'заголовок текущего упражнения {string} виден на экране',
  async function (this: CustomWorld, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).expectCurrentNameInViewport(exerciseName);
  }
);

When('я перехожу к {string} из списка упражнений дня', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).goToFromDayList(exerciseName);
});

When(
  /^я перемещаю "([^"]+)" (вверх|вниз) в списке упражнений дня$/,
  async function (this: CustomWorld, exerciseName: string, direction: string) {
    await new WorkoutSessionBlock(this.page).moveInDayList(exerciseName, direction === 'вверх' ? 'up' : 'down');
  }
);

When('я удаляю {string} в списке упражнений дня', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).removeInDayList(exerciseName);
});

When('я открываю «Другое упражнение»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).openPicker();
});

Given('я прокручиваю вкладку до «Другое упражнение»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).scrollToOtherExercise();
});

When('я выбираю {string} в разделе «В этой тренировке»', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).pickSessionExercise(exerciseName);
});

When('я выбираю {string} в разделе «Из справочника»', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).pickCatalogExercise(exerciseName);
});

Then('главная зона показывает один пустой подход', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectSingleEmptySet();
});

Then('вкладка показывает пустую тренировку', async function (this: CustomWorld) {
  const block = new WorkoutSessionBlock(this.page);
  await block.expectEmptyWorkout();
  await block.expectNoDayList();
});

Then('кнопки «Следующее упражнение» нет', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoNextButton();
});

When('я добавляю первое упражнение {string}', async function (this: CustomWorld, exerciseName: string) {
  const block = new WorkoutSessionBlock(this.page);
  await block.openFirstExercisePicker();
  await block.pickCatalogExercise(exerciseName);
});

Then(
  'шапка тренировки показывает клиента {string} и тег {string}',
  async function (this: CustomWorld, clientName: string, splitTag: string) {
    await new WorkoutSessionBlock(this.page).expectHeader(clientName, splitTag);
  }
);

Then('в шапке тренировки есть меню действий', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectHeaderMenu();
});

When('я добавляю в текущее упражнение ещё {int} подходов', async function (this: CustomWorld, count: number) {
  await new WorkoutSessionBlock(this.page).addSetsToCurrent(count);
});

When('я прокручиваю вкладку к концу списка упражнений дня', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).scrollToDayListEnd();
});

Then('вкладка длиннее экрана', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectTallerThanScreen();
});

Then('вкладка тренировки не прокручивается по горизонтали', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoHorizontalScroll();
});

Then('кнопка «Завершить тренировку» видна на экране', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectCompleteInViewport();
});

// Автосохранение факта

function requireCredentials(world: CustomWorld): { readonly email: string; readonly password: string } {
  if (world.credentials === undefined) {
    throw new Error('Тренер не входил в браузере');
  }

  return world.credentials;
}

When(
  'я ввожу в подход {int} упражнения {string} повторы {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, reps: string) {
    await new WorkoutSessionBlock(this.page).typeSetValue(exerciseName, setPosition - 1, 'Повторы', reps);
  }
);

// Уход из поля сохраняет сразу: потом клик по кнопке не вызывает сохранения через blur.
When(
  'я ввожу в подход {int} упражнения {string} повторы {string} и ухожу из поля',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, reps: string) {
    const block = new WorkoutSessionBlock(this.page);
    await block.typeSetValue(exerciseName, setPosition - 1, 'Повторы', reps);
    await block.leaveSetField(setPosition - 1, 'Повторы');
  }
);

When(
  'я ввожу в подход {int} упражнения {string} вес {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, weightKg: string) {
    await new WorkoutSessionBlock(this.page).typeSetValue(exerciseName, setPosition - 1, 'Вес', weightKg);
  }
);

When(
  'я ввожу в подход {int} упражнения {string} повторы {string} и вес {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, reps: string, weightKg: string) {
    const block = new WorkoutSessionBlock(this.page);
    await block.typeSetValue(exerciseName, setPosition - 1, 'Повторы', reps);
    await block.typeSetValue(exerciseName, setPosition - 1, 'Вес', weightKg);
  }
);

Then(
  'подход {int} упражнения {string} содержит повторы {string} и вес {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, reps: string, weightKg: string) {
    const block = new WorkoutSessionBlock(this.page);
    await block.expectSetValue(exerciseName, setPosition - 1, 'Повторы', reps);
    await block.expectSetValue(exerciseName, setPosition - 1, 'Вес', weightKg);
  }
);

Then(
  'подход {int} упражнения {string} содержит повторы {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, reps: string) {
    await new WorkoutSessionBlock(this.page).expectSetValue(exerciseName, setPosition - 1, 'Повторы', reps);
  }
);

Then('у упражнения {string} подходов: {int}', async function (this: CustomWorld, exerciseName: string, count: number) {
  await new WorkoutSessionBlock(this.page).expectSetCount(exerciseName, count);
});

Then('состояние сохранения показывает {string}', async function (this: CustomWorld, text: string) {
  await new WorkoutSessionBlock(this.page).expectSaveStatus(text);
});

// Короче следующего автоповтора (4 с): «Сохранено» не может прийти от него.
Then(
  'не позже чем через {int} секунды состояние сохранения показывает {string}',
  async function (this: CustomWorld, seconds: number, text: string) {
    await new WorkoutSessionBlock(this.page).expectSaveStatus(text, seconds * 1000);
  }
);

Then('в состоянии сохранения есть действие {string}', async function (this: CustomWorld, action: string) {
  await new WorkoutSessionBlock(this.page).expectSaveStatusAction(action as SaveStatusAction);
});

Then('состояние сохранения видно на экране', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectSaveStatusInViewport();
});

When(
  'я ставлю курсор в поле повторов подхода {int} и ухожу из него, не меняя значение',
  async function (this: CustomWorld, setPosition: number) {
    const block = new WorkoutSessionBlock(this.page);
    block.watchSaves();
    await block.focusAndLeaveSetField(setPosition - 1, 'Повторы');
  }
);

When(
  'я нажимаю Enter в поле веса подхода {int}, не меняя значение',
  async function (this: CustomWorld, setPosition: number) {
    const block = new WorkoutSessionBlock(this.page);
    block.watchSaves();
    await block.pressEnterInSetField(setPosition - 1, 'Вес');
  }
);

When('страница скрывается', async function (this: CustomWorld) {
  const block = new WorkoutSessionBlock(this.page);
  block.watchSaves();
  await block.hidePage();
});

When('страница скрывается дважды', async function (this: CustomWorld) {
  const block = new WorkoutSessionBlock(this.page);
  block.watchSaves();
  await block.hidePage();
  await block.hidePage();
});

When(
  'я ввожу в подход {int} упражнения {string} повторы {string}, и страница сразу скрывается',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, reps: string) {
    const block = new WorkoutSessionBlock(this.page);
    block.watchSaves();
    await block.typeSetValue(exerciseName, setPosition - 1, 'Повторы', reps);
    await block.hidePage();
  }
);

Then(
  'в течение {int} секунд сохранение факта не отправляется на сервер',
  async function (this: CustomWorld, n: number) {
    await new WorkoutSessionBlock(this.page).expectNoSaveRequests(n * 1000);
  }
);

Then(
  'сохранение факта с повторами {int} у подхода {int} отправляется на сервер один раз',
  async function (this: CustomWorld, reps: number, setPosition: number) {
    await new WorkoutSessionBlock(this.page).expectSingleSaveWithReps(setPosition - 1, reps);
  }
);

Then('во вкладке тренировки нет кнопки «Сохранить факт»', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectNoSaveButton();
});

Then('поле повторов подхода {int} подсвечено как ошибочное', async function (this: CustomWorld, setPosition: number) {
  await new WorkoutSessionBlock(this.page).expectSetFieldInvalid(setPosition - 1, 'Повторы');
});

Then('поля подхода {int} не подсвечены как ошибочные', async function (this: CustomWorld, setPosition: number) {
  await new WorkoutSessionBlock(this.page).expectSetFieldsValid(setPosition - 1);
});

Then('поле веса подхода {int} в фокусе', async function (this: CustomWorld, setPosition: number) {
  await new WorkoutSessionBlock(this.page).expectSetFieldFocused(setPosition - 1, 'Вес');
});

Given('ответ на сохранение факта задерживается', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).holdNextSave();
});

When('сервер отвечает на сохранение факта', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).releaseHeldSave();
});

Given('сохранение факта не доходит до сервера', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).abortSaves();
});

Given('автоматический повтор сохранения тоже не дошёл до сервера', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).waitForAbortedSaves(2);
});

When('связь восстанавливается', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).restoreSaves();
});

When(
  /^я нажимаю «(Повторить|Перезагрузить тренировку|Закрыть вкладку)» в состоянии сохранения$/,
  async function (this: CustomWorld, action: string) {
    await new WorkoutSessionBlock(this.page).clickSaveStatusAction(action as SaveStatusAction);
  }
);

Given('эта тренировка завершена через API', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).completeCurrentViaApi();
});

When('я открываю эту тренировку в новой вкладке браузера', async function (this: CustomWorld) {
  const url = this.page.isClosed() ? this.workoutUrl : this.page.url();
  if (url === undefined) {
    throw new Error('Неизвестен адрес тренировки');
  }

  this.page = await this.context.newPage();
  await this.page.goto(url);
  await new WorkoutSessionBlock(this.page).waitForReady();
});

// pagehide и скрытие страницы приходят только при закрытии с beforeunload; без ожидания close
// новая вкладка могла бы открыться раньше, чем старая отправит несохранённое.
When('я закрываю страницу', async function (this: CustomWorld) {
  this.workoutUrl = this.page.url();
  await Promise.all([this.page.waitForEvent('close'), this.page.close({ runBeforeUnload: true })]);
});

Then(
  'в течение {int} секунд с перезагрузкой страницы подход {int} упражнения {string} содержит повторы {string}',
  async function (this: CustomWorld, seconds: number, setPosition: number, exerciseName: string, reps: string) {
    await new WorkoutSessionBlock(this.page).expectSetValueAfterReloads(
      exerciseName,
      setPosition - 1,
      'Повторы',
      reps,
      seconds * 1000
    );
  }
);

Then(
  'в течение {int} секунд с перезагрузкой страницы подход {int} упражнения {string} содержит вес {string}',
  async function (this: CustomWorld, seconds: number, setPosition: number, exerciseName: string, weightKg: string) {
    await new WorkoutSessionBlock(this.page).expectSetValueAfterReloads(
      exerciseName,
      setPosition - 1,
      'Вес',
      weightKg,
      seconds * 1000
    );
  }
);

// Ожидание дольше первых автоповторов (2 и 4 с).
Then('состояние сохранения показывает {string} без действий тренера', async function (this: CustomWorld, text: string) {
  await new WorkoutSessionBlock(this.page).expectSaveStatus(text, 10_000);
});

// Вход тем же тренером с отдельными куками удаляет сессию этой вкладки браузера.
Given(
  'этот тренер вошёл на другом устройстве, и вход в этой вкладке браузера больше не действует',
  async function (this: CustomWorld) {
    const { email, password } = requireCredentials(this);
    const result = await loginWithCredentials(email, password);
    if (!result.ok) {
      throw new Error(result.error);
    }

    const response = await this.page.request.get(`${new URL(this.page.url()).origin}/api/current-user`);
    expect(response.ok()).toBe(false);
  }
);

When('я нажимаю «Войти снова» и вхожу со своими учётными данными', async function (this: CustomWorld) {
  const { email, password } = requireCredentials(this);
  await new WorkoutSessionBlock(this.page).clickSaveStatusAction('Войти снова');
  await new LoginFormBlock(this.page).login(email, password);
  await new AppBlock(this.page).waitForLoginOverlayHidden();
  await new WorkoutSessionBlock(this.page).waitForReady();
});

Then(
  'через {int} секунд на карточке клиента нет тренировки в процессе и вкладки этой тренировки нет',
  async function (this: CustomWorld, seconds: number) {
    await this.page.waitForTimeout(seconds * 1000);
    await this.page.reload();
    await new ClientHubBlock(this.page).expectNoActiveWorkout();
    await new ActiveWorkoutTabsBlock(this.page).waitForHidden();
  }
);

When('я нажимаю «Добавить упражнение» в пустой тренировке', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).openFirstExercisePicker();
});

When('я открываю экран «Упражнения» из тренировки', async function (this: CustomWorld) {
  await new ExercisePickerBlock(this.page).expectClosed();
  const tabs = new ActiveWorkoutTabsBlock(this.page);
  await tabs.openHome();
  await new ShellBlock(this.page).openExercisesTab();
  await new ExercisesBlock(this.page).waitForListReady();
});

Then('раздел «В этой тренировке» содержит {string}', async function (this: CustomWorld, exerciseName: string) {
  await new WorkoutSessionBlock(this.page).expectSessionSectionContains(exerciseName);
});

// Компактные подходы, нижняя панель и шапка

Then(
  'заголовок {string} и подходы 1–{int} этого упражнения видны на экране и не закрыты нижней панелью',
  async function (this: CustomWorld, exerciseName: string, count: number) {
    await new WorkoutSessionBlock(this.page).expectSetsOnScreen(exerciseName, count);
  }
);

Then(
  'у подхода {int} видно действие {string}',
  async function (this: CustomWorld, setPosition: number, action: string) {
    await new WorkoutSessionBlock(this.page).expectCurrentSetAction(setPosition - 1, action as SetMarkAction);
  }
);

Then(
  'у подходов {int}–{int} видно действие {string}',
  async function (this: CustomWorld, from: number, to: number, action: string) {
    const block = new WorkoutSessionBlock(this.page);
    for (let setPosition = from; setPosition <= to; setPosition += 1) {
      await block.expectCurrentSetAction(setPosition - 1, action as SetMarkAction);
    }
  }
);

Then(
  'у подхода {int} упражнения {string} кнопка {string} не меньше 44 × 44 px',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, action: string) {
    await new WorkoutSessionBlock(this.page).expectSetActionTapSize(
      exerciseName,
      setPosition - 1,
      action as SetMarkAction
    );
  }
);

Then(
  'у подхода {int} упражнения {string} кнопки {string} и {string} не меньше 44 × 44 px',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, first: string, second: string) {
    const block = new WorkoutSessionBlock(this.page);
    await block.expectSetActionTapSize(exerciseName, setPosition - 1, first as SetMarkAction);
    await block.expectSetActionTapSize(exerciseName, setPosition - 1, second as SetMarkAction);
  }
);

Then(
  'значение веса подхода {int} упражнения {string} видно в поле целиком',
  async function (this: CustomWorld, setPosition: number, exerciseName: string) {
    await new WorkoutSessionBlock(this.page).expectSetValueFits(exerciseName, setPosition - 1, 'Вес');
  }
);

Then('состояние сохранения целиком видно на экране', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectSaveStatusFullyVisible();
});

Then('нижняя панель непрозрачна по всей высоте', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectActionsOpaque();
});

Then('время старта в шапке тренировки занимает одну строку', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectStartedAtOnOneLine();
});

// Все поля подхода по порядку: «Вес —, Повторы 15».
Then(
  'у подхода {int} упражнения {string} ровно поля {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, fields: string) {
    await new WorkoutSessionBlock(this.page).expectSetFields(exerciseName, setPosition - 1, fields);
  }
);

// Строка на подход: все его поля по порядку.
Then(
  'у упражнения {string} поля подходов:',
  async function (this: CustomWorld, exerciseName: string, table: DataTable) {
    const sets = table.raw().map(([fields = '']) => fields);
    await new WorkoutSessionBlock(this.page).expectAllSetFields(exerciseName, sets);
  }
);

// Набор с клавиатуры без ухода из поля.
When(
  'я ввожу в подход {int} упражнения {string} в поле {string} значение {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, measureName: string, value: string) {
    await new WorkoutSessionBlock(this.page).typeMeasureValue(exerciseName, setPosition - 1, measureName, value);
  }
);

When(
  'я ухожу из поля {string} подхода {int}',
  async function (this: CustomWorld, measureName: string, setPosition: number) {
    await new WorkoutSessionBlock(this.page).leaveSetField(setPosition - 1, measureName);
  }
);

When(
  'я нажимаю Enter в поле {string} подхода {int}',
  async function (this: CustomWorld, measureName: string, setPosition: number) {
    await new WorkoutSessionBlock(this.page).pressEnterInSetField(setPosition - 1, measureName);
  }
);

Then(
  'поле {string} подхода {int} содержит {string}',
  async function (this: CustomWorld, measureName: string, setPosition: number, text: string) {
    await new WorkoutSessionBlock(this.page).expectFieldText(setPosition - 1, measureName, text);
  }
);

Then(
  'поле {string} подхода {int} подсвечено как ошибочное',
  async function (this: CustomWorld, measureName: string, setPosition: number) {
    await new WorkoutSessionBlock(this.page).expectSetFieldInvalid(setPosition - 1, measureName);
  }
);

Then(
  'поле {string} подхода {int} не подсвечено',
  async function (this: CustomWorld, measureName: string, setPosition: number) {
    await new WorkoutSessionBlock(this.page).expectSetFieldValid(setPosition - 1, measureName);
  }
);

Then(
  'поле {string} подхода {int} запрашивает цифровую клавиатуру',
  async function (this: CustomWorld, measureName: string, setPosition: number) {
    await new WorkoutSessionBlock(this.page).expectNumericKeyboard(setPosition - 1, measureName);
  }
);

Then('над полями текущего упражнения один раз стоят подписи:', async function (this: CustomWorld, table: DataTable) {
  await new WorkoutSessionBlock(this.page).expectColumnLabels(table.raw().map(([label = '']) => label));
});

When(
  'я нажимаю клавишу {string} в поле {string} подхода {int}',
  async function (this: CustomWorld, arrow: string, measureName: string, setPosition: number) {
    await new WorkoutSessionBlock(this.page).pressStepKey(setPosition - 1, measureName, arrow);
  }
);

// Ни на вид, ни для программы чтения с экрана.
Then(
  'поле {string} подхода {int} не отмечено как ошибочное',
  async function (this: CustomWorld, measureName: string, setPosition: number) {
    await new WorkoutSessionBlock(this.page).expectFieldNotInvalid(setPosition - 1, measureName);
  }
);

Then(
  'значения и подписи полей подхода {int} стоят по центру полей',
  async function (this: CustomWorld, setPosition: number) {
    await new WorkoutSessionBlock(this.page).expectCentered(setPosition - 1);
  }
);

Then(
  'между соседними полями подхода {int} отступ {int} px, а ширина полей одинакова',
  async function (this: CustomWorld, setPosition: number, gap: number) {
    await new WorkoutSessionBlock(this.page).expectFieldGaps(setPosition - 1, gap);
  }
);

Then(
  'над каждым полем подхода {int} стоят подписи:',
  async function (this: CustomWorld, setPosition: number, table: DataTable) {
    const labels = table.raw().map(([label = '']) => label);
    await new WorkoutSessionBlock(this.page).expectFieldLabels(setPosition - 1, labels);
  }
);

Then(
  'у подхода {int} целиком видны подписи:',
  async function (this: CustomWorld, setPosition: number, table: DataTable) {
    const labels = table.raw().map(([label = '']) => label);
    await new WorkoutSessionBlock(this.page).expectWholeFieldLabels(setPosition - 1, labels);
  }
);

// Полное название проверяется в подсказке подписи и в доступном имени поля.
Then(
  'у подхода {int} подпись {string} обрезана многоточием на второй строке, а полное название доступно',
  async function (this: CustomWorld, setPosition: number, label: string) {
    await new WorkoutSessionBlock(this.page).expectClampedFieldLabel(setPosition - 1, label);
  }
);

// «2, 1» — два поля в первом ряду и одно во втором.
Then('поля подхода {int} стоят рядами {string}', async function (this: CustomWorld, setPosition: number, rows: string) {
  await new WorkoutSessionBlock(this.page).expectSetFieldRows(setPosition - 1, rows.split(',').map(Number));
});

Then('поля подхода {int} стоят в два ряда по два', async function (this: CustomWorld, setPosition: number) {
  await new WorkoutSessionBlock(this.page).expectSetFieldRows(setPosition - 1, [2, 2]);
});

Then(
  'у подхода {int} кнопки {string}, {string} и «×» стоят справа от первого ряда полей и видны целиком',
  async function (this: CustomWorld, setPosition: number, first: string, second: string) {
    const actions = [first as SetMarkAction, second as SetMarkAction];
    await new WorkoutSessionBlock(this.page).expectSetButtonsBesideFirstRow(setPosition - 1, actions);
  }
);

Then(
  'у подхода {int} «Скопировать подход» стоит под номером подхода в ряду цели и видна целиком',
  async function (this: CustomWorld, setPosition: number) {
    await new WorkoutSessionBlock(this.page).expectCopyUnderNumber(setPosition - 1);
  }
);

Then(
  'у подхода {int} «Скопировать подход» и «×» стоят справа от первого ряда полей и видны целиком',
  async function (this: CustomWorld, setPosition: number) {
    await new WorkoutSessionBlock(this.page).expectCopyBesideRemove(setPosition - 1);
  }
);

Then('поле веса подхода {int} не подсвечено', async function (this: CustomWorld, setPosition: number) {
  await new WorkoutSessionBlock(this.page).expectSetFieldValid(setPosition - 1, 'Вес');
});

Then('поле веса подхода {int} подсвечено как ошибочное', async function (this: CustomWorld, setPosition: number) {
  await new WorkoutSessionBlock(this.page).expectSetFieldInvalid(setPosition - 1, 'Вес');
});

Then(
  'подход {int} упражнения {string} завершённой тренировки показывает {string}',
  async function (this: CustomWorld, setPosition: number, exerciseName: string, text: string) {
    await new WorkoutSessionBlock(this.page).expectCompletedSet(exerciseName, setPosition - 1, text);
  }
);

Then('план текущего упражнения виден целиком без горизонтальной прокрутки', async function (this: CustomWorld) {
  await new WorkoutSessionBlock(this.page).expectWholePlanText();
});

Then(
  'цели подходов текущего упражнения, всего {int}, видны целиком без горизонтальной прокрутки',
  async function (this: CustomWorld, count: number) {
    await new WorkoutSessionBlock(this.page).expectWholeTargets(count);
  }
);

// Заодно сверяет номера подходов: они на уровне первой строки текста.
Then(
  'подходы раскрытой строки {string}, всего {int}, видны целиком с номером у первой строки текста',
  async function (this: CustomWorld, exerciseName: string, count: number) {
    await new WorkoutSessionBlock(this.page).expectWholeDaySets(exerciseName, count);
  }
);

Then(
  'подходы {string} завершённой тренировки, всего {int}, видны целиком с номером у первой строки текста',
  async function (this: CustomWorld, exerciseName: string, count: number) {
    await new WorkoutSessionBlock(this.page).expectWholeCompletedSets(exerciseName, count);
  }
);
