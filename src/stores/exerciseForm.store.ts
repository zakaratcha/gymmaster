import { action, computed, makeObservable, observable } from 'mobx';

import {
  defaultMeasures,
  MAX_MEASURES,
  type Measure,
  type MeasureDraft,
  type MeasureKind,
  type NewMeasure,
  readyMeasures
} from '../services/exercises/exerciseMeasures.models.ts';
import { isExistingMeasure, isReadyMeasureId } from '../services/exercises/exerciseMeasures.typeguards.ts';
import {
  adoptCustomMeasures,
  buildNewMeasure,
  findMeasureByName,
  moveMeasureUp
} from '../services/exercises/exerciseMeasures.utils.ts';
import type { Exercise } from '../services/exercises/exercises.models.ts';
import {
  type Equipment,
  type ExerciseTags,
  type MuscleGroup,
  noExerciseTags
} from '../services/exercises/exerciseTags.models.ts';
import { cleanCustomTags, resolveCustomTag, sortCustomTags } from '../services/exercises/exerciseTags.utils.ts';
import { sortByName } from '../services/util/collation.utils.ts';

/** Поля «Своя мера» в том виде, как их ввёл тренер. */
export type MeasureEntry = Required<NewMeasure>;

/** Подтверждение удаления своей меры. */
export type MeasureDeletion = {
  readonly measure: Measure;
  readonly submitting: boolean;
  readonly error?: string;
};

const emptyMeasureEntry: MeasureEntry = { name: '', unit: '', kind: 'integer' };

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
  /** Выбранные меры по порядку. Новая, ещё не сохранённая мера есть только здесь. */
  @observable.ref measures: readonly MeasureDraft[] = defaultMeasures;
  /** Известные форме свои меры тренера; до загрузки списка — только свои меры упражнения. */
  @observable.ref customMeasures: readonly Measure[] = [];
  @observable measureSettingsOpen = false;
  /** Поля «Своя мера»; без значения они закрыты. */
  @observable.ref measureEntry?: MeasureEntry = undefined;
  @observable measureEntryError?: string = undefined;
  /** Сколько раз форма отказалась добавить свою меру: повтор той же причины тоже возвращает фокус в поля. */
  @observable measureEntryErrorCount = 0;
  @observable.ref measureDeletion?: MeasureDeletion = undefined;

  constructor() {
    makeObservable(this);
  }

  @computed
  get tags(): ExerciseTags {
    return { muscleGroups: this.muscleGroups, equipment: this.equipment, customTags: this.customTags };
  }

  /** Невыбранные меры: готовые в порядке каталога, затем свои по алфавиту. */
  @computed
  get offeredMeasures(): readonly Measure[] {
    const selectedIds = new Set(this.measures.filter(measure => isExistingMeasure(measure)).map(({ id }) => id));
    return [...readyMeasures, ...sortByName(this.customMeasures)].filter(({ id }) => !selectedIds.has(id));
  }

  /** Идёт удаление своей меры: форму нельзя ни править, ни сохранить, ни закрыть. */
  @computed
  get deletingMeasure(): boolean {
    return this.measureDeletion?.submitting === true;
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
    this.measures = exercise?.measures ?? defaultMeasures;
    this.customMeasures = exercise?.measures.filter(({ id }) => !isReadyMeasureId(id)) ?? [];
    this.measureSettingsOpen = false;
    this.closeMeasureEntry();
    this.measureEntryErrorCount = 0;
    this.measureDeletion = undefined;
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

  @action.bound
  toggleMeasureSettings(): void {
    this.measureSettingsOpen = !this.measureSettingsOpen;
  }

  /** Ставит предложенную меру в конец выбранных. */
  @action.bound
  addMeasure(measure: Measure): void {
    if (this.measures.length < MAX_MEASURES) {
      this.measures = [...this.measures, measure];
    }
  }

  @action.bound
  moveMeasureUp(position: number): void {
    this.measures = moveMeasureUp(this.measures, position);
  }

  /** Единственную меру убрать нельзя. */
  @action.bound
  removeMeasure(position: number): void {
    if (this.measures.length > 1) {
      this.measures = this.measures.filter((_measure, index) => index !== position);
    }
  }

  /** Открывает пустые поля «Своя мера», а открытые убирает вместе с введённым. */
  @action.bound
  toggleMeasureEntry(): void {
    if (this.measureEntry === undefined) {
      this.measureEntry = emptyMeasureEntry;
    } else {
      this.closeMeasureEntry();
    }
  }

  @action.bound
  setMeasureEntryName(name: string): void {
    this.changeMeasureEntry({ name });
  }

  @action.bound
  setMeasureEntryUnit(unit: string): void {
    this.changeMeasureEntry({ unit });
  }

  @action.bound
  setMeasureEntryKind(kind: MeasureKind): void {
    this.changeMeasureEntry({ kind });
  }

  /** Добавляет меру из полей «Своя мера». При отказе показывает причину в раскрытой настройке и возвращает `false`. */
  @action.bound
  addCustomMeasure(): boolean {
    const measure = buildNewMeasure(this.measureEntry ?? emptyMeasureEntry);
    const error = this.findMeasureEntryError(measure.name);
    if (error !== undefined) {
      this.measureEntryError = error;
      this.measureEntryErrorCount += 1;
      this.measureSettingsOpen = true;
      return false;
    }

    this.measures = [...this.measures, measure];
    this.closeMeasureEntry();
    return true;
  }

  /** Перед сохранением добавляет введённую, но не добавленную меру; `false` — добавить её нельзя. */
  @action.bound
  commitMeasureEntry(): boolean {
    if (this.measureEntry === undefined) {
      return true;
    }

    // Единицу, скрытую видом «время», тренер не видит: `buildNewMeasure` её отбрасывает.
    const { name, unit } = buildNewMeasure(this.measureEntry);
    return name.length === 0 && unit === undefined ? true : this.addCustomMeasure();
  }

  /** Свои меры тренера с сервера. Новая мера формы, которая уже заведена такой же, дальше передаётся по `id`. */
  @action.bound
  offerCustomMeasures(trainerMeasures: readonly Measure[]): void {
    this.customMeasures = trainerMeasures;
    this.measures = adoptCustomMeasures(this.measures, trainerMeasures);
  }

  /** Спрашивает подтверждение удаления своей меры. */
  @action.bound
  askMeasureDeletion(measure: Measure): void {
    this.measureDeletion = { measure, submitting: false };
  }

  @action.bound
  cancelMeasureDeletion(): void {
    this.measureDeletion = undefined;
  }

  @action.bound
  startMeasureDeletion(measure: Measure): void {
    this.measureDeletion = { measure, submitting: true };
  }

  @action.bound
  failMeasureDeletion(measure: Measure, error: string): void {
    this.measureDeletion = { measure, submitting: false, error };
  }

  /** Своей меры больше нет на сервере. */
  @action.bound
  removeCustomMeasure(id: string): void {
    this.customMeasures = this.customMeasures.filter(measure => measure.id !== id);
    this.measureDeletion = undefined;
  }

  private closeMeasureEntry(): void {
    this.measureEntry = undefined;
    this.measureEntryError = undefined;
  }

  private changeMeasureEntry(fields: Partial<MeasureEntry>): void {
    if (this.measureEntry !== undefined) {
      this.measureEntry = { ...this.measureEntry, ...fields };
      this.measureEntryError = undefined;
    }
  }

  private findMeasureEntryError(name: string): string | undefined {
    if (this.measures.length >= MAX_MEASURES) {
      return `Не больше ${MAX_MEASURES} мер`;
    }
    if (name.length === 0) {
      return 'Укажите название меры';
    }

    const namesake = findMeasureByName([...readyMeasures, ...this.customMeasures, ...this.measures], name);
    return namesake === undefined ? undefined : `Мера «${namesake.name}» уже есть`;
  }
}
