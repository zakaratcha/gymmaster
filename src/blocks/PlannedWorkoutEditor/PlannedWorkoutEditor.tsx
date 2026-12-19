import { type ChangeEvent, type FC, type ReactNode, type SyntheticEvent, useCallback, useEffect } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import { CopyIcon, TrashIcon } from '@radix-ui/react-icons';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { ApiError } from '../../services/api/api.models';
import { readRejectionMessage } from '../../services/api/api.utils';
import type { Measure } from '../../services/exercises/exerciseMeasures.models';
import { formatMeasure } from '../../services/exercises/exerciseMeasures.utils';
import type { Exercise } from '../../services/exercises/exercises.models';
import { listExercises } from '../../services/exercises/exercises.service';
import { findExercisePosition } from '../../services/exercises/exercises.utils';
import type {
  CreatePlannedWorkoutRequest,
  PlannedExerciseInput,
  PlannedSetInput,
  PlannedWorkout
} from '../../services/plans/plans.models';
import { createPlan, getPlanById, updatePlan } from '../../services/plans/plans.service';
import type { DraftValues } from '../../services/setValues/setValues.models';
import {
  alignSetValues,
  describeValueHint,
  insertSetCopy,
  isMeasureValueValid,
  parseDraftValue,
  toDraftValues,
  toSetValueInputs
} from '../../services/setValues/setValues.utils';
import { listSplitTags } from '../../services/splitTags/splitTags.service';
import { ExerciseCatalogStore } from '../../stores/exerciseCatalog.store';
import { Button } from '../Button/Button';
import { ExercisePicker } from '../ExercisePicker/ExercisePicker';
import { Input } from '../Input/Input';
import { Loading } from '../Loading/Loading';
import { SetValueField } from '../SetValueField/SetValueField';
import { SplitTagField } from '../SplitTagField/SplitTagField';

import './PlannedWorkoutEditor.scss';

const cnPlannedWorkoutEditor = cn('PlannedWorkoutEditor');

type DraftSet = {
  /** Значения всех мер упражнения: текст полей. */
  values: DraftValues;
};

type DraftExercise = {
  exerciseId: string;
  exerciseName: string;
  measures: readonly Measure[];
  sets: DraftSet[];
};

type PlannedWorkoutEditorState = {
  plannedDate: string;
  splitTag: string;
  splitTags: readonly string[];
  readonly catalog: ExerciseCatalogStore;
  drafts: DraftExercise[];
  pickerOpen: boolean;
  plan?: PlannedWorkout;
  loading: boolean;
  error?: string;
  formError?: string;
  submitting: boolean;
  setPlannedDate(value: string): void;
  setSplitTag(value: string): void;
  setSplitTags(value: readonly string[]): void;
  setDrafts(value: DraftExercise[]): void;
  setPickerOpen(value: boolean): void;
  setPlan(value: PlannedWorkout | undefined): void;
  setLoading(value: boolean): void;
  setError(value: string | undefined): void;
  setFormError(value: string | undefined): void;
  setSubmitting(value: boolean): void;
  addExercise(exercise: Exercise): void;
  removeExercise(position: number): void;
  moveExercise(from: number, to: number): void;
  addSet(exercisePosition: number): void;
  copySet(exercisePosition: number, setPosition: number): void;
  removeSet(exercisePosition: number, setPosition: number): void;
  setSetValue(exercisePosition: number, setPosition: number, measureId: string, value: string): void;
};

function formatDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** ISO-даты сравниваются как строки. */
function isPastDate(value: string, today: string): boolean {
  return isValidDate(value) && value < today;
}

function createDraftSet(measures: readonly Measure[]): DraftSet {
  return { values: toDraftValues(alignSetValues(measures, [])) };
}

function copyDraftSet({ values }: DraftSet): DraftSet {
  return { values: { ...values } };
}

/** Подсказка о первой по порядку мере, значение которой пусто или некорректно. */
function findInvalidHint(measures: readonly Measure[], { values }: DraftSet): string | undefined {
  for (const measure of measures) {
    const value = parseDraftValue(measure, values[measure.id] ?? '');
    if (!isMeasureValueValid(measure, value)) {
      return describeValueHint(measure, value);
    }
  }

  return undefined;
}

function buildPayload(
  plannedDate: string,
  splitTag: string,
  drafts: readonly DraftExercise[]
): { readonly payload: CreatePlannedWorkoutRequest } | { readonly error: string } {
  if (!isValidDate(plannedDate)) {
    return { error: 'Укажите корректную дату' };
  }

  const normalizedTag = splitTag.trim();
  if (normalizedTag.length === 0) {
    return { error: 'Укажите тег тренировки' };
  }

  const exercises: PlannedExerciseInput[] = [];
  for (const draft of drafts) {
    const sets: PlannedSetInput[] = [];
    for (const set of draft.sets) {
      const hint = findInvalidHint(draft.measures, set);
      if (hint !== undefined) {
        return { error: `«${draft.exerciseName}»: ${hint}` };
      }

      sets.push({ values: toSetValueInputs(draft.measures, set.values) });
    }

    exercises.push({ exerciseId: draft.exerciseId, sets });
  }

  return { payload: { plannedDate, splitTag: normalizedTag, exercises } };
}

/** Повтор с устаревшими мерами и упражнениями снова упадёт: подсказываем открыть редактор заново. */
function describeSaveError(error: unknown): string {
  const message = error instanceof ApiError && error.status === 400 ? readRejectionMessage(error) : undefined;
  return message === undefined
    ? 'Не удалось сохранить план'
    : `${message}. Откройте редактор плана заново, чтобы получить актуальные данные`;
}

async function listSplitTagsOrEmpty(clientId: string): Promise<readonly string[]> {
  try {
    return await listSplitTags(clientId);
  } catch {
    return [];
  }
}

function toDraftExercises(plan: PlannedWorkout): DraftExercise[] {
  return plan.exercises.map(exercise => ({
    exerciseId: exercise.exerciseId,
    exerciseName: exercise.exerciseName,
    measures: exercise.measures,
    sets: exercise.sets.map(set => ({ values: toDraftValues(set.values) }))
  }));
}

type ExerciseAction = 'up' | 'down' | 'remove';

type PlannedExerciseActionProps = {
  readonly action: ExerciseAction;
  readonly disabled?: boolean;
  readonly exerciseName: string;
  readonly exercisePosition: number;
  onAction(action: ExerciseAction, exercisePosition: number): void;
};

const PlannedExerciseAction: FC<PlannedExerciseActionProps> = ({
  action,
  disabled,
  exerciseName,
  exercisePosition,
  onAction
}) => {
  const handleClick = useCallback(() => {
    onAction(action, exercisePosition);
  }, [action, exercisePosition, onAction]);

  const removing = action === 'remove';
  const direction = action === 'up' ? 'вверх' : 'вниз';
  const ariaLabel = removing
    ? `Удалить упражнение ${exerciseName}`
    : `Переместить упражнение ${exerciseName} ${direction}`;
  let content: ReactNode = '↓';
  if (action === 'up') {
    content = '↑';
  }
  if (removing) {
    content = <TrashIcon aria-hidden='true' />;
  }

  return (
    <Button aria-label={ariaLabel} color='ghost' disabled={disabled} onClick={handleClick} size='s'>
      {content}
    </Button>
  );
};

type SetAction = 'add' | 'copy' | 'remove';

const SET_ACTION_LABELS: Readonly<Record<SetAction, (exerciseNumber: number, setNumber: number) => string>> = {
  add: exerciseNumber => `Добавить подход в упражнение ${exerciseNumber}`,
  copy: (exerciseNumber, setNumber) => `Скопировать подход ${setNumber} у упражнения ${exerciseNumber}`,
  remove: (exerciseNumber, setNumber) => `Удалить подход ${setNumber} у упражнения ${exerciseNumber}`
};

const SET_ACTION_COLORS: Readonly<Record<SetAction, 'ghost' | 'secondary'>> = {
  add: 'secondary',
  copy: 'ghost',
  remove: 'ghost'
};

const SET_ACTION_CONTENT: Readonly<Record<SetAction, ReactNode>> = {
  add: '+ Подход',
  copy: <CopyIcon aria-hidden='true' />,
  remove: '×'
};

type PlannedSetActionProps = {
  readonly action: SetAction;
  readonly className?: string;
  readonly exercisePosition: number;
  readonly setPosition?: number;
  onAction(action: SetAction, exercisePosition: number, setPosition: number | undefined): void;
};

const PlannedSetAction: FC<PlannedSetActionProps> = ({
  action,
  className,
  exercisePosition,
  setPosition,
  onAction
}) => {
  const handleClick = useCallback(() => {
    onAction(action, exercisePosition, setPosition);
  }, [action, exercisePosition, onAction, setPosition]);

  return (
    <Button
      aria-label={SET_ACTION_LABELS[action](exercisePosition + 1, (setPosition ?? 0) + 1)}
      className={className}
      color={SET_ACTION_COLORS[action]}
      onClick={handleClick}
      size='s'
    >
      {SET_ACTION_CONTENT[action]}
    </Button>
  );
};

type PlannedSetInputProps = {
  readonly exercisePosition: number;
  // Подпись над полем: без неё меру называет заголовок колонки.
  readonly labelled: boolean;
  readonly measure: Measure;
  // Место поля в строке с нуля: по два в ряд.
  readonly position: number;
  readonly setPosition: number;
  readonly value: string;
  // Других полей в строке нет.
  readonly wide: boolean;
  onChange(exercisePosition: number, setPosition: number, measureId: string, value: string): void;
};

const PlannedSetInput: FC<PlannedSetInputProps> = ({
  exercisePosition,
  labelled,
  measure,
  position,
  setPosition,
  value,
  wide,
  onChange
}) => {
  const handleChange = useCallback(
    (next: string) => {
      onChange(exercisePosition, setPosition, measure.id, next);
    },
    [exercisePosition, measure.id, onChange, setPosition]
  );

  return (
    <SetValueField
      className={cnPlannedWorkoutEditor('SetInput', { place: position + 1, wide })}
      labelled={labelled}
      measure={measure}
      onChange={handleChange}
      setPosition={setPosition}
      value={value}
    />
  );
};

type PlannedSetHeadProps = {
  // Одна или две меры: у большего числа подпись стоит над каждым полем.
  readonly measures: readonly Measure[];
};

/** Подписи колонок значений над подходами. */
const PlannedSetHead: FC<PlannedSetHeadProps> = ({ measures }) => {
  return (
    <div className={cnPlannedWorkoutEditor('SetHead')}>
      {measures.map(measure => (
        <span key={measure.id}>{formatMeasure(measure)}</span>
      ))}
    </div>
  );
};

export const PlannedWorkoutEditor: FC = observer(() => {
  const navigate = useNavigate();
  const { id: clientId, planId } = useParams<{ id: string; planId: string }>();
  const editing = planId !== undefined && planId !== 'new';
  const state = useLocalObservable<PlannedWorkoutEditorState>(() => ({
    plannedDate: formatDateInput(new Date()),
    splitTag: '',
    splitTags: [],
    catalog: new ExerciseCatalogStore(),
    drafts: [],
    pickerOpen: false,
    loading: true,
    submitting: false,
    setPlannedDate(value) {
      this.plannedDate = value;
    },
    setSplitTag(value) {
      this.splitTag = value;
    },
    setSplitTags(value) {
      this.splitTags = value;
    },
    setDrafts(value) {
      this.drafts = value;
    },
    setPickerOpen(value) {
      this.pickerOpen = value;
    },
    setPlan(value) {
      this.plan = value;
    },
    setLoading(value) {
      this.loading = value;
    },
    setError(value) {
      this.error = value;
    },
    setFormError(value) {
      this.formError = value;
    },
    setSubmitting(value) {
      this.submitting = value;
    },
    addExercise({ id, name, measures }) {
      this.drafts = [
        ...this.drafts,
        {
          exerciseId: id,
          exerciseName: name,
          measures,
          sets: [createDraftSet(measures)]
        }
      ];
    },
    removeExercise(position) {
      this.drafts = this.drafts.filter((_, index) => index !== position);
    },
    moveExercise(from, to) {
      if (from === to || from < 0 || to < 0 || from >= this.drafts.length || to >= this.drafts.length) {
        return;
      }

      const next = [...this.drafts];
      const [moved] = next.splice(from, 1);
      if (moved !== undefined) {
        next.splice(to, 0, moved);
        this.drafts = next;
      }
    },
    addSet(exercisePosition) {
      this.drafts = this.drafts.map((draft, index) =>
        index === exercisePosition ? { ...draft, sets: [...draft.sets, createDraftSet(draft.measures)] } : draft
      );
    },
    copySet(exercisePosition, setPosition) {
      this.drafts = this.drafts.map((draft, index) =>
        index === exercisePosition ? { ...draft, sets: insertSetCopy(draft.sets, setPosition, copyDraftSet) } : draft
      );
    },
    removeSet(exercisePosition, setPosition) {
      const next: DraftExercise[] = [];
      for (let index = 0; index < this.drafts.length; index += 1) {
        const draft = this.drafts[index];
        if (draft === undefined || index !== exercisePosition) {
          if (draft !== undefined) {
            next.push(draft);
          }
          continue;
        }

        const sets: DraftSet[] = [];
        for (let setIndex = 0; setIndex < draft.sets.length; setIndex += 1) {
          if (setIndex !== setPosition) {
            const set = draft.sets[setIndex];
            if (set !== undefined) {
              sets.push(set);
            }
          }
        }
        next.push({ ...draft, sets });
      }
      this.drafts = next;
    },
    setSetValue(exercisePosition, setPosition, measureId, value) {
      const next: DraftExercise[] = [];
      for (let index = 0; index < this.drafts.length; index += 1) {
        const draft = this.drafts[index];
        if (draft === undefined || index !== exercisePosition) {
          if (draft !== undefined) {
            next.push(draft);
          }
          continue;
        }

        const sets: DraftSet[] = [];
        for (let setIndex = 0; setIndex < draft.sets.length; setIndex += 1) {
          const set = draft.sets[setIndex];
          if (set === undefined) {
            continue;
          }
          sets.push(setIndex === setPosition ? { values: { ...set.values, [measureId]: value } } : set);
        }
        next.push({ ...draft, sets });
      }
      this.drafts = next;
    }
  }));

  const loadEditor = useCallback(async () => {
    if (clientId === undefined || clientId.length === 0) {
      state.setError('Клиент не найден');
      state.setLoading(false);
      return;
    }

    state.setLoading(true);
    state.setError(undefined);
    const splitTagsRequest = listSplitTagsOrEmpty(clientId);
    try {
      state.catalog.set(await listExercises(true));

      if (editing && planId !== undefined) {
        const plan = await getPlanById(clientId, planId);
        state.setPlan(plan);
        state.setPlannedDate(plan.plannedDate);
        state.setSplitTag(plan.splitTag);
        state.setDrafts(toDraftExercises(plan));
      }
    } catch {
      state.setError('Не удалось загрузить план');
    } finally {
      state.setSplitTags(await splitTagsRequest);
      state.setLoading(false);
    }
  }, [clientId, editing, planId, state]);

  useEffect(() => {
    void loadEditor();
  }, [loadEditor]);

  const handleDateChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      state.setPlannedDate(event.target.value);
    },
    [state]
  );

  const handleOpenPicker = useCallback(() => {
    state.setPickerOpen(true);
  }, [state]);

  const handleClosePicker = useCallback(() => {
    state.setPickerOpen(false);
  }, [state]);

  const handlePickExercise = useCallback(
    (exercise: Exercise): string | undefined => {
      if (findExercisePosition(state.drafts, exercise.id) !== undefined) {
        return `Упражнение «${exercise.name}» уже в плане`;
      }

      state.setFormError(undefined);
      state.addExercise(exercise);
      state.setPickerOpen(false);
      return undefined;
    },
    [state]
  );

  const handleExerciseAction = useCallback(
    (action: ExerciseAction, exercisePosition: number) => {
      if (action === 'up') {
        state.moveExercise(exercisePosition, exercisePosition - 1);
      }
      if (action === 'down') {
        state.moveExercise(exercisePosition, exercisePosition + 1);
      }
      if (action === 'remove') {
        state.removeExercise(exercisePosition);
      }
    },
    [state]
  );

  const handleSetAction = useCallback(
    (action: SetAction, exercisePosition: number, setPosition: number | undefined) => {
      if (action === 'add') {
        state.addSet(exercisePosition);
      }
      if (action === 'copy' && setPosition !== undefined) {
        state.copySet(exercisePosition, setPosition);
      }
      if (action === 'remove' && setPosition !== undefined) {
        state.removeSet(exercisePosition, setPosition);
      }
    },
    [state]
  );

  const handleSetChange = useCallback(
    (exercisePosition: number, setPosition: number, measureId: string, value: string) => {
      state.setSetValue(exercisePosition, setPosition, measureId, value);
    },
    [state]
  );

  const handleSubmit = useCallback(
    async (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (clientId === undefined || state.submitting) {
        return;
      }

      const result = buildPayload(state.plannedDate, state.splitTag, state.drafts);
      if ('error' in result) {
        state.setFormError(result.error);
        return;
      }

      state.setFormError(undefined);
      state.setSubmitting(true);
      try {
        await (editing && planId !== undefined
          ? updatePlan(clientId, planId, result.payload)
          : createPlan(clientId, result.payload));
        void navigate(`/clients/${clientId}/plans`);
      } catch (error) {
        state.setFormError(describeSaveError(error));
      } finally {
        state.setSubmitting(false);
      }
    },
    [clientId, editing, navigate, planId, state]
  );

  return (
    <div className={cnPlannedWorkoutEditor()}>
      <main className={cnPlannedWorkoutEditor('Main')}>
        <header className={cnPlannedWorkoutEditor('Header')}>
          <Link
            aria-label='Назад к планам'
            className={cnPlannedWorkoutEditor('Back')}
            to={clientId === undefined ? '/clients' : `/clients/${clientId}/plans`}
          >
            ←
          </Link>
          <h1 className={cnPlannedWorkoutEditor('Title')}>{editing ? 'План тренировки' : 'Новый план'}</h1>
          <Button
            className={cnPlannedWorkoutEditor('Save')}
            color='primary'
            disabled={state.loading}
            form='plan-editor-form'
            size='s'
            type='submit'
          >
            {state.submitting ? 'Сохранение…' : 'Сохранить'}
          </Button>
        </header>

        {state.loading && <Loading className={cnPlannedWorkoutEditor('Loading')} visible />}

        {state.error !== undefined && (
          <div className={cnPlannedWorkoutEditor('ErrorBlock')}>
            <p>{state.error}</p>
            <Button color='secondary' onClick={loadEditor}>
              Повторить
            </Button>
          </div>
        )}

        {!state.loading && state.error === undefined && (
          <form className={cnPlannedWorkoutEditor('Form')} id='plan-editor-form' noValidate onSubmit={handleSubmit}>
            <Input
              className={cnPlannedWorkoutEditor('Field')}
              id='planned-date'
              label='Дата'
              onChange={handleDateChange}
              type='date'
              value={state.plannedDate}
            />
            {isPastDate(state.plannedDate, formatDateInput(new Date())) && (
              <p className={cnPlannedWorkoutEditor('DateWarning')} role='status'>
                Дата в прошлом
              </p>
            )}
            <SplitTagField
              className={cnPlannedWorkoutEditor('Field')}
              id='split-tag'
              label='Тег дня'
              placeholder='ноги'
              tags={state.splitTags}
              value={state.splitTag}
              onChange={state.setSplitTag}
            />

            <section className={cnPlannedWorkoutEditor('ExercisesSection')}>
              <div className={cnPlannedWorkoutEditor('ExercisesHeader')}>
                <h2 className={cnPlannedWorkoutEditor('SectionTitle')}>Упражнения</h2>
                <Button color='secondary' onClick={handleOpenPicker}>
                  + Упражнение
                </Button>
              </div>

              {state.drafts.length === 0 && <p className={cnPlannedWorkoutEditor('Empty')}>Упражнения не добавлены</p>}

              <div className={cnPlannedWorkoutEditor('ExerciseList')}>
                {state.drafts.map((draft, exercisePosition) => (
                  <article
                    className={cnPlannedWorkoutEditor('ExerciseCard')}
                    key={`${draft.exerciseId}-${exercisePosition}`}
                  >
                    <div className={cnPlannedWorkoutEditor('ExerciseHeader')}>
                      <strong>
                        {exercisePosition + 1}. {draft.exerciseName}
                      </strong>
                      <div className={cnPlannedWorkoutEditor('ExerciseActions')}>
                        <PlannedExerciseAction
                          action='up'
                          disabled={exercisePosition === 0}
                          exerciseName={draft.exerciseName}
                          exercisePosition={exercisePosition}
                          onAction={handleExerciseAction}
                        />
                        <PlannedExerciseAction
                          action='down'
                          disabled={exercisePosition === state.drafts.length - 1}
                          exerciseName={draft.exerciseName}
                          exercisePosition={exercisePosition}
                          onAction={handleExerciseAction}
                        />
                        <PlannedExerciseAction
                          action='remove'
                          exerciseName={draft.exerciseName}
                          exercisePosition={exercisePosition}
                          onAction={handleExerciseAction}
                        />
                      </div>
                    </div>

                    <div className={cnPlannedWorkoutEditor('SetList')}>
                      {draft.measures.length <= 2 && <PlannedSetHead measures={draft.measures} />}
                      {draft.sets.map((set, setPosition) => (
                        <div className={cnPlannedWorkoutEditor('SetRow')} key={setPosition}>
                          <span className={cnPlannedWorkoutEditor('SetLabel')}>{setPosition + 1}</span>
                          {draft.measures.map((measure, position) => (
                            <PlannedSetInput
                              exercisePosition={exercisePosition}
                              key={measure.id}
                              labelled={draft.measures.length > 2}
                              measure={measure}
                              position={position}
                              setPosition={setPosition}
                              value={set.values[measure.id] ?? ''}
                              wide={draft.measures.length === 1}
                              onChange={handleSetChange}
                            />
                          ))}
                          <PlannedSetAction
                            action='copy'
                            className={cnPlannedWorkoutEditor('CopySet')}
                            exercisePosition={exercisePosition}
                            setPosition={setPosition}
                            onAction={handleSetAction}
                          />
                          <PlannedSetAction
                            action='remove'
                            className={cnPlannedWorkoutEditor('RemoveSet')}
                            exercisePosition={exercisePosition}
                            setPosition={setPosition}
                            onAction={handleSetAction}
                          />
                        </div>
                      ))}
                    </div>
                    <PlannedSetAction
                      action='add'
                      className={cnPlannedWorkoutEditor('AddSet')}
                      exercisePosition={exercisePosition}
                      onAction={handleSetAction}
                    />
                  </article>
                ))}
              </div>
            </section>

            {state.formError !== undefined && (
              <p className={cnPlannedWorkoutEditor('FormError')} role='alert'>
                {state.formError}
              </p>
            )}
          </form>
        )}
      </main>
      {/* Вне формы плана: у окна своя форма, и её отправка не должна сохранять план. */}
      {state.pickerOpen && (
        <ExercisePicker
          catalog={state.catalog}
          title='Добавить упражнение'
          onClose={handleClosePicker}
          onPick={handlePickExercise}
        />
      )}
    </div>
  );
});
