import { type FC, useCallback, useEffect, useRef } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import { readRejectionMessage } from '../../services/api/api.utils';
import {
  type ExerciseFilter as ExerciseFilterValue,
  noExerciseFilter
} from '../../services/exercises/exerciseFilter.models';
import {
  collectCustomTags,
  filterExercises,
  isExerciseFilterActive,
  keepOfferedCustomTags
} from '../../services/exercises/exerciseFilter.utils';
import type { Measure } from '../../services/exercises/exerciseMeasures.models';
import type { Exercise } from '../../services/exercises/exercises.models';
import {
  createExercise,
  deleteCustomMeasure,
  listCustomMeasures,
  listExercises,
  updateExercise
} from '../../services/exercises/exercises.service';
import { buildCreateExerciseRequest, findExerciseByName } from '../../services/exercises/exercises.utils';
import type { ExerciseCatalogStore } from '../../stores/exerciseCatalog.store';
import { ExerciseFormStore } from '../../stores/exerciseForm.store';
import { Button } from '../Button/Button';
import { DialogActions } from '../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../Dialog/Content/Dialog-Content';
import { Dialog } from '../Dialog/Dialog';
import { DialogTitle } from '../Dialog/Title/Dialog-Title';
import { ExerciseFilter } from '../ExerciseFilter/ExerciseFilter';
import { ExercisePickerCreateActions } from './CreateActions/ExercisePicker-CreateActions';
import { ExercisePickerEmpty } from './Empty/ExercisePicker-Empty';
import { ExercisePickerNewExercise } from './NewExercise/ExercisePicker-NewExercise';
import { ExercisePickerNotice } from './Notice/ExercisePicker-Notice';
import { ExercisePickerOption } from './Option/ExercisePicker-Option';
import { ExercisePickerSection } from './Section/ExercisePicker-Section';

import './ExercisePicker.scss';

const cnExercisePicker = cn('ExercisePicker');

const CREATE_ERROR = 'Не удалось создать упражнение';

export type ExercisePickerAddedSection = {
  readonly title: string;
  /** Названия уже добавленных упражнений по порядку. */
  readonly names: readonly string[];
  onSelect(position: number): void;
};

export type ExercisePickerProps = {
  /** Заголовок окна на шаге поиска. */
  readonly title: string;
  readonly catalog: ExerciseCatalogStore;
  /** Раздел уже добавленных упражнений; без него раздела нет. */
  readonly addedSection?: ExercisePickerAddedSection;
  /** Добавлять и создавать упражнения сейчас нельзя. */
  readonly disabled?: boolean;
  /** Текст, если упражнение не добавлено: окно остаётся открытым и показывает его. Иначе окно закрывает экран. */
  onPick(exercise: Exercise): string | undefined;
  onClose(): void;
};

type ExercisePickerState = {
  mode: 'search' | 'create';
  filter: ExerciseFilterValue;
  readonly form: ExerciseFormStore;
  match?: Exercise;
  submitting: boolean;
  error?: string;
  /** Сколько раз открытая форма ответила ошибкой или совпадением. */
  messageCount: number;
  notice?: string;
  setFilter(value: ExerciseFilterValue): void;
  openCreate(customTags: readonly string[]): void;
  closeCreate(): void;
  showMatch(value: Exercise): void;
  showError(value: string): void;
  clearError(): void;
  clearMessages(): void;
  setSubmitting(value: boolean): void;
  showNotice(value: string): void;
  clearNotice(): void;
  /** Идёт запрос формы или удаление своей меры: окно нельзя ни править, ни закрыть. */
  get busy(): boolean;
};

/** Окно выбора упражнения из справочника: поиск, фильтр и создание нового. */
export const ExercisePicker: FC<ExercisePickerProps> = observer(
  ({ title, catalog, addedSection, disabled = false, onPick, onClose }) => {
    const state = useLocalObservable<ExercisePickerState>(() => ({
      mode: 'search',
      filter: noExerciseFilter,
      form: new ExerciseFormStore(),
      submitting: false,
      messageCount: 0,
      setFilter(value) {
        this.filter = value;
      },
      openCreate(customTags) {
        this.form.reset();
        this.form.setName(this.filter.query.trim());
        this.form.offerCustomTags(customTags);
        this.clearMessages();
        this.messageCount = 0;
        this.notice = undefined;
        this.mode = 'create';
      },
      closeCreate() {
        this.mode = 'search';
      },
      showMatch(value) {
        this.match = value;
        this.messageCount += 1;
      },
      showError(value) {
        this.error = value;
        this.messageCount += 1;
      },
      clearError() {
        this.error = undefined;
      },
      clearMessages() {
        this.match = undefined;
        this.clearError();
      },
      setSubmitting(value) {
        this.submitting = value;
      },
      showNotice(value) {
        this.notice = value;
        this.mode = 'search';
      },
      clearNotice() {
        this.notice = undefined;
      },
      get busy() {
        return this.submitting || this.form.deletingMeasure;
      }
    }));

    // Ответ, пришедший после закрытия окна, не применяется: на экране уже может быть другая тренировка или план.
    const mountedRef = useRef(true);
    useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
      };
    }, []);

    useEffect(() => {
      if (state.mode !== 'create') {
        return;
      }

      let formClosed = false;
      const offerTrainerMeasures = async (): Promise<void> => {
        try {
          const trainerMeasures = await listCustomMeasures();
          if (!formClosed) {
            state.form.offerCustomMeasures(trainerMeasures);
          }
        } catch {
          // Без списка форма предлагает готовые меры, а занятое название новой меры проверит сервер.
        }
      };
      void offerTrainerMeasures();

      return () => {
        formClosed = true;
      };
    }, [state, state.mode]);

    const refreshCustomMeasures = useCallback(async () => {
      try {
        state.form.offerCustomMeasures(await listCustomMeasures());
      } catch {
        // Остаются меры, известные форме.
      }
    }, [state]);

    const pick = useCallback(
      (exercise: Exercise) => {
        state.clearNotice();
        const notice = onPick(exercise);
        if (notice !== undefined) {
          state.showNotice(notice);
        }
      },
      [onPick, state]
    );

    const createAndPick = useCallback(async () => {
      state.setSubmitting(true);
      try {
        const created = await createExercise(buildCreateExerciseRequest(state.form));
        if (mountedRef.current) {
          catalog.upsert(created);
          pick(created);
        }
      } catch (error) {
        if (mountedRef.current) {
          catalog.markStale();
          // Ответ мог потеряться, а мера — завестись: повтор передаст её по id. Ошибка показывается после списка мер,
          // иначе новые пилюли сдвинули бы её за край экрана.
          await refreshCustomMeasures();
          state.showError(readRejectionMessage(error) ?? CREATE_ERROR);
        }
      } finally {
        state.setSubmitting(false);
      }
    }, [catalog, pick, refreshCustomMeasures, state]);

    // После ошибки создания упражнение могло появиться на сервере: справочник перечитывается до сверки названия.
    const refreshCatalog = useCallback(async (): Promise<boolean> => {
      state.setSubmitting(true);
      try {
        const exercises = await listExercises(true);
        if (!mountedRef.current) {
          return false;
        }
        catalog.set(exercises);
        state.setFilter(keepOfferedCustomTags(state.filter, collectCustomTags(exercises)));
        return true;
      } catch {
        state.showError(CREATE_ERROR);
        return false;
      } finally {
        state.setSubmitting(false);
      }
    }, [catalog, state]);

    const checkAndCreate = useCallback(async () => {
      if (state.busy) {
        return;
      }

      state.form.addCustomTag();
      state.clearMessages();
      if (state.form.name.trim().length === 0) {
        state.showError('Укажите название упражнения');
        return;
      }
      if (!state.form.commitMeasureEntry()) {
        return;
      }

      if (catalog.stale && !(await refreshCatalog())) {
        return;
      }

      const match = findExerciseByName(catalog.exercises, state.form.name);
      if (match !== undefined) {
        state.showMatch(match);
        return;
      }

      await createAndPick();
    }, [catalog, createAndPick, refreshCatalog, state]);

    const handleSubmit = useCallback(() => {
      void checkAndCreate();
    }, [checkAndCreate]);

    const handleCreateAnyway = useCallback(() => {
      if (state.busy) {
        return;
      }

      state.form.addCustomTag();
      state.clearMessages();
      if (state.form.commitMeasureEntry()) {
        void createAndPick();
      }
    }, [createAndPick, state]);

    const restoreAndPick = useCallback(
      async (id: string) => {
        state.clearError();
        state.setSubmitting(true);
        try {
          const restored = await updateExercise(id, { archived: false });
          if (mountedRef.current) {
            catalog.upsert(restored);
            pick(restored);
          }
        } catch {
          state.showError('Не удалось вернуть упражнение');
        } finally {
          state.setSubmitting(false);
        }
      },
      [catalog, pick, state]
    );

    const handleUseMatch = useCallback(() => {
      const match = state.match;
      if (match === undefined || state.busy) {
        return;
      }

      if (match.archivedAt === undefined) {
        pick(match);
        return;
      }

      void restoreAndPick(match.id);
    }, [pick, restoreAndPick, state]);

    const handleDeleteMeasure = useCallback(
      async (measure: Measure) => {
        state.form.startMeasureDeletion(measure);
        const error = await deleteCustomMeasure(measure.id);
        if (error === undefined) {
          state.form.removeCustomMeasure(measure.id);
        } else {
          state.form.failMeasureDeletion(measure, error);
        }
      },
      [state]
    );

    const handleCancel = useCallback(() => {
      if (!state.busy) {
        onClose();
      }
    }, [onClose, state]);

    const handleSelectAdded = useCallback(
      (value: string) => {
        addedSection?.onSelect(Number(value));
      },
      [addedSection]
    );

    const handlePick = useCallback(
      (exerciseId: string) => {
        const exercise = catalog.exercises.find(item => item.id === exerciseId);
        if (exercise !== undefined) {
          pick(exercise);
        }
      },
      [catalog, pick]
    );

    const handleOpenCreate = useCallback(() => {
      state.openCreate(collectCustomTags(catalog.exercises));
    }, [catalog, state]);

    const currentTitle = state.mode === 'create' ? 'Новое упражнение' : title;
    const exercises = filterExercises(
      catalog.exercises.filter(exercise => exercise.archivedAt === undefined),
      state.filter
    );

    return (
      <Dialog
        ariaLabel={currentTitle}
        className={cnExercisePicker()}
        closable
        closeDisabled={state.busy}
        onCancel={handleCancel}
      >
        {/* Без раздела добавленных первым фокусируемым был бы поиск, и клавиатура телефона открылась бы сама. */}
        <DialogTitle initialFocus>{currentTitle}</DialogTitle>
        <DialogContent>
          {state.mode === 'create' ? (
            <ExercisePickerNewExercise
              actions={
                <ExercisePickerCreateActions
                  error={state.error}
                  match={state.match}
                  messageCount={state.messageCount}
                  submitting={state.busy}
                  onBack={state.closeCreate}
                  onCreateAnyway={handleCreateAnyway}
                  onUseMatch={handleUseMatch}
                />
              }
              form={state.form}
              submitting={state.busy}
              onDeleteMeasure={handleDeleteMeasure}
              onNameChange={state.clearMessages}
              onSubmit={handleSubmit}
            />
          ) : (
            <>
              {state.notice !== undefined && <ExercisePickerNotice text={state.notice} />}
              {addedSection !== undefined && (
                <ExercisePickerSection title={addedSection.title}>
                  {addedSection.names.map((name, position) => (
                    <ExercisePickerOption
                      disabled={false}
                      key={position}
                      value={String(position)}
                      onSelect={handleSelectAdded}
                    >
                      {position + 1}. {name}
                    </ExercisePickerOption>
                  ))}
                </ExercisePickerSection>
              )}
              <ExerciseFilter
                customTags={collectCustomTags(catalog.exercises)}
                value={state.filter}
                onChange={state.setFilter}
              />
              <ExercisePickerSection title='Из справочника'>
                {exercises.map(exercise => (
                  <ExercisePickerOption disabled={disabled} key={exercise.id} value={exercise.id} onSelect={handlePick}>
                    {exercise.name}
                  </ExercisePickerOption>
                ))}
                {exercises.length === 0 && <ExercisePickerEmpty filterActive={isExerciseFilterActive(state.filter)} />}
              </ExercisePickerSection>
              <Button disabled={disabled} onClick={handleOpenCreate} type='button'>
                Новое упражнение
              </Button>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={state.busy} onClick={onClose} type='button'>
            Закрыть
          </Button>
        </DialogActions>
      </Dialog>
    );
  }
);
