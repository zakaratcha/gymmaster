import { action, computed, makeObservable, observable } from 'mobx';

import type { Exercise } from '../services/exercises/exercises.models.ts';
import {
  type Equipment,
  type ExerciseTags,
  type MuscleGroup,
  noExerciseTags
} from '../services/exercises/exerciseTags.models.ts';
import { cleanCustomTags, resolveCustomTag, sortCustomTags } from '../services/exercises/exerciseTags.utils.ts';

/** Поля формы упражнения: в справочнике и в окне выбора. */
export class ExerciseFormStore {
  @observable name = '';
  @observable notes = '';
  @observable.ref muscleGroups: readonly MuscleGroup[] = [];
  @observable.ref equipment: readonly Equipment[] = [];
  @observable.ref customTags: readonly string[] = [];
  /** Свои теги в открытой форме: теги тренера, теги упражнения и добавленные; снятый тег остаётся до сброса. */
  @observable.ref customTagOptions: readonly string[] = [];
  @observable customTagInput = '';

  constructor() {
    makeObservable(this);
  }

  @computed
  get tags(): ExerciseTags {
    return { muscleGroups: this.muscleGroups, equipment: this.equipment, customTags: this.customTags };
  }

  /** Поля упражнения, а без него — пустая форма. */
  @action.bound
  reset(exercise?: Exercise): void {
    const { muscleGroups, equipment, customTags } = exercise ?? noExerciseTags;
    this.name = exercise?.name ?? '';
    this.notes = exercise?.notes ?? '';
    this.muscleGroups = muscleGroups;
    this.equipment = equipment;
    this.customTags = customTags;
    this.customTagOptions = customTags;
    this.customTagInput = '';
  }

  @action.bound
  setName(value: string): void {
    this.name = value;
  }

  @action.bound
  setNotes(value: string): void {
    this.notes = value;
  }

  @action.bound
  setMuscleGroups(value: readonly MuscleGroup[]): void {
    this.muscleGroups = value;
  }

  @action.bound
  setEquipment(value: readonly Equipment[]): void {
    this.equipment = value;
  }

  @action.bound
  setCustomTags(value: readonly string[]): void {
    this.customTags = value;
  }

  @action.bound
  setCustomTagInput(value: string): void {
    this.customTagInput = value;
  }

  /** Теги тренера — первыми: у тега, введённого до загрузки списка, остаётся их написание. */
  @action.bound
  offerCustomTags(trainerTags: readonly string[]): void {
    this.customTagOptions = sortCustomTags(cleanCustomTags([...trainerTags, ...this.customTagOptions]));
  }

  /** Добавляет и отмечает тег из строки ввода; строка очищается. */
  @action.bound
  addCustomTag(): void {
    const tag = resolveCustomTag(this.customTagOptions, this.customTagInput);
    this.customTagInput = '';
    if (tag !== undefined) {
      this.customTagOptions = sortCustomTags(cleanCustomTags([...this.customTagOptions, tag]));
      this.customTags = cleanCustomTags([...this.customTags, tag]);
    }
  }
}
