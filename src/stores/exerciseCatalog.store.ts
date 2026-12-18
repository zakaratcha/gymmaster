import { action, makeObservable, observable } from 'mobx';

import type { Exercise } from '../services/exercises/exercises.models.ts';
import { sortByName } from '../services/util/collation.utils.ts';

/** Справочник тренера для окна выбора. Владеет им экран: `stale` переживает закрытие окна. */
export class ExerciseCatalogStore {
  /** Весь справочник, вместе с архивом. */
  @observable.ref exercises: readonly Exercise[] = [];
  /** Создание упражнения завершилось ошибкой, а справочник после этого не перечитан. */
  @observable stale = false;

  constructor() {
    makeObservable(this);
  }

  /** Справочник, только что прочитанный с сервера. */
  @action
  set(exercises: readonly Exercise[]): void {
    this.exercises = exercises;
    this.stale = false;
  }

  /** Заменяет упражнение или добавляет новое; порядок остаётся по названию. */
  @action
  upsert(exercise: Exercise): void {
    this.exercises = sortByName([...this.exercises.filter(({ id }) => id !== exercise.id), exercise]);
  }

  @action
  markStale(): void {
    this.stale = true;
  }
}
