import { type FC, type SyntheticEvent, useCallback, useEffect, useRef } from 'react';
import { comparer, reaction } from 'mobx';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { loginAgain } from '../../services/auth/auth.service';
import type { Client } from '../../services/clients/clients.models';
import { getClientById } from '../../services/clients/clients.service';
import { prefersReducedMotion } from '../../services/common/prefersReducedMotion';
import type { Measure } from '../../services/exercises/exerciseMeasures.models';
import type { Exercise } from '../../services/exercises/exercises.models';
import { listExercises } from '../../services/exercises/exercises.service';
import { findExercisePosition } from '../../services/exercises/exercises.utils';
import type { PlannedExercise } from '../../services/plans/plans.models';
import { alignSetValues, insertSetCopy, toDraftValues } from '../../services/setValues/setValues.utils';
import {
  COMPLETION_SUMMARY_UNITS,
  type CompletionSummary
} from '../../services/workoutSessions/completionSummary.models';
import { buildCompletionSummary } from '../../services/workoutSessions/completionSummary.utils';
import type { DraftsChangeMode, SaveStatusActionKind } from '../../services/workoutSessions/workoutFact.models';
import {
  createUnplannedSet,
  getRejectedFactsMessage,
  toDraftExercises,
  validateDrafts
} from '../../services/workoutSessions/workoutFact.utils';
import {
  positionAfterMove,
  positionAfterRemove,
  resolveFocusPosition
} from '../../services/workoutSessions/workoutFocus.utils';
import type {
  UnmarkedSetsChoice,
  WorkoutFocus,
  WorkoutSession as WorkoutSessionModel,
  WorkoutSessionSetStatus
} from '../../services/workoutSessions/workoutSessions.models';
import {
  cancelWorkoutSession,
  completeWorkoutSession,
  getPreviousWorkoutSession,
  getWorkoutSession,
  readWorkoutFocus,
  saveWorkoutFocus
} from '../../services/workoutSessions/workoutSessions.service';
import {
  isExercisePlanClosed,
  isUnmarkedExercise,
  skipPendingSets
} from '../../services/workoutSessions/workoutSets.utils';
import { ExerciseCatalogStore } from '../../stores/exerciseCatalog.store';
import { TransientNoticeStore } from '../../stores/transientNotice.store';
import { type WorkoutFactStore, workoutFactStores } from '../../stores/workoutFact.store';
import { workoutTabsStore } from '../../stores/workoutTabs.store';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { ExerciseHistory } from '../ExerciseHistory/ExerciseHistory';
import { ExercisePicker } from '../ExercisePicker/ExercisePicker';
import { WorkoutComparison } from '../WorkoutComparison/WorkoutComparison';
import { WorkoutSessionActions } from './Actions/WorkoutSession-Actions';
import { WorkoutSessionCancelDialog } from './CancelDialog/WorkoutSession-CancelDialog';
import { WorkoutSessionCompleteDialog } from './CompleteDialog/WorkoutSession-CompleteDialog';
import { WorkoutSessionCurrentExercise } from './CurrentExercise/WorkoutSession-CurrentExercise';
import { WorkoutSessionDayList } from './DayList/WorkoutSession-DayList';
import { WorkoutSessionEmpty } from './Empty/WorkoutSession-Empty';
import { WorkoutSessionErrorBlock } from './ErrorBlock/WorkoutSession-ErrorBlock';
import { WorkoutSessionExerciseList } from './ExerciseList/WorkoutSession-ExerciseList';
import { WorkoutSessionExerciseNav } from './ExerciseNav/WorkoutSession-ExerciseNav';
import { WorkoutSessionExerciseSwitch } from './ExerciseSwitch/WorkoutSession-ExerciseSwitch';
import { WorkoutSessionForm } from './Form/WorkoutSession-Form';
import { WorkoutSessionHeader } from './Header/WorkoutSession-Header';
import { WorkoutSessionHeaderInfo } from './HeaderInfo/WorkoutSession-HeaderInfo';
import { WorkoutSessionLoading } from './Loading/WorkoutSession-Loading';
import { WorkoutSessionMain } from './Main/WorkoutSession-Main';
import { WorkoutSessionMenu } from './Menu/WorkoutSession-Menu';
import { WorkoutSessionMeta } from './Meta/WorkoutSession-Meta';
import { WorkoutSessionNotice } from './Notice/WorkoutSession-Notice';
import { WorkoutSessionPrevious } from './Previous/WorkoutSession-Previous';
import { WorkoutSessionTitle } from './Title/WorkoutSession-Title';
import type {
  DraftExercise,
  DraftSet,
  ExerciseAction,
  ExerciseSwitch,
  LeavingExercise,
  SetAction,
  SetField
} from './types';

import './WorkoutSession.scss';

const cnWorkoutSession = cn('WorkoutSession');

type WorkoutSessionState = {
  client?: Client;
  session?: WorkoutSessionModel;
  previousSession: WorkoutSessionModel | null;
  readonly catalog: ExerciseCatalogStore;
  // Стор факта тренировки в процессе; у завершённой тренировки его нет.
  fact?: WorkoutFactStore;
  // Упражнения и подходы: из стора факта, у завершённой тренировки — с сервера.
  readonly drafts: DraftExercise[];
  // Индекс текущего упражнения в drafts, -1 у пустой тренировки.
  currentPosition: number;
  // Идущая анимация смены текущего упражнения.
  exerciseSwitch?: ExerciseSwitch;
  // Раскрытые строки списка упражнений дня: индексы в drafts.
  expandedPositions: readonly number[];
  pickerOpen: boolean;
  historyExerciseId?: string;
  loading: boolean;
  error?: string;
  // Ошибка проверки при завершении.
  formError?: string;
  completing: boolean;
  completionSummary?: CompletionSummary;
  completionError?: string;
  // Текст ошибки сервера с подсказкой, когда при завершении отклонено сохранение факта.
  completionErrorDetail?: string;
  // Сообщение о переходе: автоматическом к следующему упражнению или к уже добавленному, выбранному повторно.
  readonly notice: TransientNoticeStore;
  cancelDialogOpen: boolean;
  cancelling: boolean;
  cancelError?: string;
  setClient(value: Client): void;
  setSession(value: WorkoutSessionModel, fact: WorkoutFactStore | undefined, focus: WorkoutFocus | null): void;
  setPreviousSession(value: WorkoutSessionModel | null): void;
  // Вызывается после изменения drafts и currentPosition; leaving — упражнение, которое было текущим.
  startExerciseSwitch(leaving: LeavingExercise | undefined, direction: ExerciseSwitch['direction']): void;
  finishExerciseSwitch(): void;
  setCurrentPosition(value: number): void;
  toggleExpanded(position: number): void;
  setPickerOpen(value: boolean): void;
  setHistoryExerciseId(value: string | undefined): void;
  setLoading(value: boolean): void;
  setError(value: string | undefined): void;
  setFormError(value: string | undefined): void;
  setCompleting(value: boolean): void;
  setCompletionSummary(value: CompletionSummary | undefined): void;
  setCompletionError(value: string | undefined): void;
  setCompletionErrorDetail(value: string | undefined): void;
  setCancelDialogOpen(value: boolean): void;
  setCancelling(value: boolean): void;
  setCancelError(value: string | undefined): void;
  changeDrafts(next: DraftExercise[], mode: DraftsChangeMode): void;
  addExercise(exercise: Exercise): void;
  removeExercise(position: number): void;
  moveExercise(from: number, to: number): void;
  addSet(exercisePosition: number): void;
  copySet(exercisePosition: number, setPosition: number): void;
  removeSet(exercisePosition: number, setPosition: number): void;
  setSetValue(exercisePosition: number, setPosition: number, field: SetField, value: string): void;
  markSet(exercisePosition: number, setPosition: number, status: WorkoutSessionSetStatus): void;
  skipExercise(exercisePosition: number): void;
  // Автопереход: план текущего упражнения закрыт отметкой или пропуском, упражнение не последнее.
  advanceIfPlanClosed(exercisePosition: number): void;
};

async function readPreviousWorkoutSession(clientId: string, sessionId: string): Promise<WorkoutSessionModel | null> {
  try {
    return await getPreviousWorkoutSession(clientId, sessionId);
  } catch {
    return null;
  }
}

// Отметка меняет только подход с целью плана.
function markDraftSet(sets: readonly DraftSet[], setPosition: number, status: WorkoutSessionSetStatus): DraftSet[] {
  return sets.map((set, index) => (index === setPosition && set.target !== null ? { ...set, status } : set));
}

// Ключ строки нового подхода; без безопасного контекста randomUUID недоступен.
function createSetKey(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `new-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function createDraftSet(measures: readonly Measure[]): DraftSet {
  return createUnplannedSet(createSetKey(), toDraftValues(alignSetValues(measures, [])));
}

// Копия берёт только значения: она подход вне плана.
function copyDraftSet({ values }: DraftSet): DraftSet {
  return createUnplannedSet(createSetKey(), values);
}

// Снимок упражнения для уезжающей карточки: drafts неизменяемы, поэтому копия не нужна.
function toLeavingExercise(drafts: readonly DraftExercise[], exercisePosition: number): LeavingExercise | undefined {
  const draft = drafts[exercisePosition];
  return draft === undefined ? undefined : { draft, draftCount: drafts.length, exercisePosition };
}

function findPlanExercise(
  session: WorkoutSessionModel | undefined,
  draft: DraftExercise | undefined
): PlannedExercise | undefined {
  return draft === undefined
    ? undefined
    : session?.plan?.exercises.find(exercise => exercise.exerciseId === draft.exerciseId);
}

function isCompletionRequested(locationState: unknown): boolean {
  return (
    typeof locationState === 'object' && locationState !== null && Reflect.get(locationState, 'openCompletion') === true
  );
}

export const WorkoutSession: FC = observer(() => {
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  // Признак из окна «У клиента уже идёт тренировка»: открыть завершение после первой загрузки.
  const openCompletionRef = useRef(isCompletionRequested(location.state));
  const { clientId, sessionId } = useParams<{ clientId: string; sessionId: string }>();
  // Номер загрузки: ответ загрузки прежней тренировки не подменяет текущую.
  const loadGenerationRef = useRef(0);
  const currentExerciseRef = useRef<HTMLElement>(null);
  const state = useLocalObservable<WorkoutSessionState>(() => ({
    previousSession: null,
    catalog: new ExerciseCatalogStore(),
    get drafts(): DraftExercise[] {
      if (this.fact !== undefined) {
        return this.fact.drafts;
      }

      return this.session === undefined ? [] : toDraftExercises(this.session);
    },
    currentPosition: -1,
    expandedPositions: [],
    pickerOpen: false,
    loading: true,
    completing: false,
    cancelDialogOpen: false,
    cancelling: false,
    notice: new TransientNoticeStore(),
    setClient(value) {
      this.client = value;
    },
    setSession(value, fact, focus) {
      this.session = value;
      this.fact = fact;
      this.currentPosition = resolveFocusPosition(this.drafts, focus);
      this.expandedPositions = [];
      this.exerciseSwitch = undefined;
    },
    setPreviousSession(value) {
      this.previousSession = value;
    },
    startExerciseSwitch(leaving, direction) {
      const animated = leaving !== undefined && this.drafts.length > 0 && !this.loading && !prefersReducedMotion();
      this.exerciseSwitch = animated ? { direction, leaving } : undefined;
    },
    finishExerciseSwitch() {
      this.exerciseSwitch = undefined;
    },
    setCurrentPosition(value) {
      const previous = this.currentPosition;
      if (value === previous) {
        return;
      }

      this.currentPosition = value;
      this.startExerciseSwitch(toLeavingExercise(this.drafts, previous), value > previous ? 'forward' : 'backward');
    },
    toggleExpanded(position) {
      this.expandedPositions = this.expandedPositions.includes(position)
        ? this.expandedPositions.filter(expanded => expanded !== position)
        : [...this.expandedPositions, position];
    },
    setPickerOpen(value) {
      this.pickerOpen = value;
    },
    setHistoryExerciseId(value) {
      this.historyExerciseId = value;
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
    setCompleting(value) {
      this.completing = value;
    },
    setCompletionSummary(value) {
      this.completionSummary = value;
    },
    setCompletionError(value) {
      this.completionError = value;
    },
    setCompletionErrorDetail(value) {
      this.completionErrorDetail = value;
    },
    setCancelDialogOpen(value) {
      this.cancelDialogOpen = value;
    },
    setCancelling(value) {
      this.cancelling = value;
    },
    setCancelError(value) {
      this.cancelError = value;
    },
    changeDrafts(next, mode) {
      this.fact?.setDrafts(next, mode);
      this.formError = undefined;
    },
    addExercise({ id, name, measures }) {
      const leaving = toLeavingExercise(this.drafts, this.currentPosition);
      const position = this.currentPosition + 1;
      this.changeDrafts(
        [
          ...this.drafts.slice(0, position),
          {
            exerciseId: id,
            exerciseName: name,
            measures,
            sets: [createDraftSet(measures)]
          },
          ...this.drafts.slice(position)
        ],
        'immediate'
      );
      this.currentPosition = position;
      this.expandedPositions = this.expandedPositions.map(expanded => (expanded >= position ? expanded + 1 : expanded));
      this.startExerciseSwitch(leaving, 'forward');
    },
    removeExercise(position) {
      const current = position === this.currentPosition;
      const leaving = toLeavingExercise(this.drafts, position);
      this.changeDrafts(
        this.drafts.filter((_, index) => index !== position),
        'immediate'
      );
      this.currentPosition = positionAfterRemove(this.currentPosition, position, this.drafts.length);
      this.expandedPositions = this.expandedPositions
        .filter(expanded => expanded !== position)
        .map(expanded => positionAfterRemove(expanded, position, this.drafts.length));
      if (current) {
        // После удаления последнего в списке текущим становится упражнение выше.
        this.startExerciseSwitch(leaving, position === this.drafts.length ? 'backward' : 'forward');
      }
    },
    moveExercise(from, to) {
      if (from === to || from < 0 || to < 0 || from >= this.drafts.length || to >= this.drafts.length) {
        return;
      }

      const next = [...this.drafts];
      const [moved] = next.splice(from, 1);
      if (moved !== undefined) {
        next.splice(to, 0, moved);
        this.changeDrafts(next, 'immediate');
        this.currentPosition = positionAfterMove(this.currentPosition, from, to);
        this.expandedPositions = this.expandedPositions.map(expanded => positionAfterMove(expanded, from, to));
      }
    },
    addSet(exercisePosition) {
      this.changeDrafts(
        this.drafts.map((draft, index) =>
          index === exercisePosition ? { ...draft, sets: [...draft.sets, createDraftSet(draft.measures)] } : draft
        ),
        'immediate'
      );
    },
    copySet(exercisePosition, setPosition) {
      this.changeDrafts(
        this.drafts.map((draft, index) =>
          index === exercisePosition ? { ...draft, sets: insertSetCopy(draft.sets, setPosition, copyDraftSet) } : draft
        ),
        'immediate'
      );
    },
    removeSet(exercisePosition, setPosition) {
      this.changeDrafts(
        this.drafts.map((draft, index) => {
          if (index !== exercisePosition) {
            return draft;
          }

          const sets: DraftSet[] = [];
          for (let currentSetPosition = 0; currentSetPosition < draft.sets.length; currentSetPosition += 1) {
            const set = draft.sets[currentSetPosition];
            if (set !== undefined && currentSetPosition !== setPosition) {
              sets.push(set);
            }
          }
          return { ...draft, sets };
        }),
        'immediate'
      );
    },
    setSetValue(exercisePosition, setPosition, field, value) {
      this.changeDrafts(
        this.drafts.map((draft, index) => {
          if (index !== exercisePosition) {
            return draft;
          }

          const sets: DraftSet[] = [];
          for (let currentSetPosition = 0; currentSetPosition < draft.sets.length; currentSetPosition += 1) {
            const set = draft.sets[currentSetPosition];
            if (set === undefined) {
              continue;
            }
            sets.push(currentSetPosition === setPosition ? { ...set, values: { ...set.values, [field]: value } } : set);
          }
          return { ...draft, sets };
        }),
        'typing'
      );
    },
    markSet(exercisePosition, setPosition, status) {
      this.changeDrafts(
        this.drafts.map((draft, index) =>
          index === exercisePosition ? { ...draft, sets: markDraftSet(draft.sets, setPosition, status) } : draft
        ),
        'immediate'
      );
      if (status !== 'pending') {
        this.advanceIfPlanClosed(exercisePosition);
      }
    },
    skipExercise(exercisePosition) {
      this.changeDrafts(
        this.drafts.map((draft, index) =>
          index === exercisePosition ? { ...draft, sets: skipPendingSets(draft.sets) } : draft
        ),
        'immediate'
      );
      this.advanceIfPlanClosed(exercisePosition);
    },
    advanceIfPlanClosed(exercisePosition) {
      const draft = this.drafts[exercisePosition];
      if (
        draft === undefined ||
        exercisePosition !== this.currentPosition ||
        exercisePosition >= this.drafts.length - 1 ||
        !isExercisePlanClosed(draft.sets)
      ) {
        return;
      }

      this.currentPosition = exercisePosition + 1;
      this.startExerciseSwitch(toLeavingExercise(this.drafts, exercisePosition), 'forward');
      this.notice.show(`Упражнение «${draft.exerciseName}» закрыто`);
    }
  }));

  useEffect(
    () => () => {
      state.notice.dispose();
    },
    [state]
  );

  const openCompletionDialog = useCallback(
    (currentSession: WorkoutSessionModel) => {
      const fact = state.fact;
      if (fact === undefined) {
        return;
      }

      const validation = validateDrafts(fact.drafts, fact.confirmed);
      if (!validation.ok) {
        state.setCurrentPosition(validation.exercisePosition);
        state.setFormError(validation.error);
        return;
      }

      state.setCompletionError(undefined);
      state.setCompletionErrorDetail(undefined);
      state.setCompletionSummary(
        buildCompletionSummary({
          startedAt: currentSession.startedAt,
          now: Date.now(),
          plan: currentSession.plan,
          exercises: validation.payload.exercises,
          unmarkedExerciseNames: fact.drafts
            .filter(draft => isUnmarkedExercise(draft.sets))
            .map(draft => draft.exerciseName),
          units: COMPLETION_SUMMARY_UNITS,
          random: Math.random()
        })
      );
    },
    [state]
  );

  const loadWorkout = useCallback(async () => {
    if (clientId === undefined || clientId.length === 0 || sessionId === undefined || sessionId.length === 0) {
      state.setError('Тренировка не найдена');
      state.setLoading(false);
      return;
    }

    loadGenerationRef.current += 1;
    const generation = loadGenerationRef.current;
    state.setLoading(true);
    state.setError(undefined);
    state.setFormError(undefined);
    // Блок не пересоздаётся при смене тренировки: сообщение о переходе в прежней тренировке снимается.
    state.notice.hide();
    const settledDrafts = workoutFactStores.getSettledDrafts(sessionId);
    try {
      const [session, exercises, client, previousSession] = await Promise.all([
        getWorkoutSession(clientId, sessionId),
        listExercises(true),
        getClientById(clientId),
        readPreviousWorkoutSession(clientId, sessionId)
      ]);
      if (generation !== loadGenerationRef.current) {
        return;
      }

      const catalogMeasures = new Map(exercises.map(({ id, measures }) => [id, measures]));
      const fact = workoutFactStores.open(session, catalogMeasures, settledDrafts);
      state.setSession(session, fact, readWorkoutFocus(sessionId));
      // Без await после setSession: форма и окно завершения должны появиться в одном рендере.
      if (openCompletionRef.current && session.status === 'in_progress') {
        openCompletionRef.current = false;
        openCompletionDialog(session);
        void navigate(pathname, { replace: true, state: null });
      }
      state.setPreviousSession(previousSession);
      state.catalog.set(exercises);
      state.setClient(client);
    } catch {
      if (generation === loadGenerationRef.current) {
        state.setPreviousSession(null);
        state.setError('Не удалось загрузить тренировку');
      }
    } finally {
      if (generation === loadGenerationRef.current) {
        state.setLoading(false);
      }
    }
  }, [clientId, navigate, openCompletionDialog, pathname, sessionId, state]);

  useEffect(() => {
    void loadWorkout();
  }, [loadWorkout]);

  // Пока грузится другая тренировка, в state фокус прежней: его нельзя записать под новым ключом.
  useEffect(() => {
    if (sessionId === undefined) {
      return;
    }

    return reaction(
      () => ({
        sessionId: state.session?.id,
        position: state.currentPosition,
        exerciseId: state.drafts[state.currentPosition]?.exerciseId
      }),
      focus => {
        if (focus.sessionId === sessionId && focus.position >= 0 && focus.exerciseId !== undefined) {
          saveWorkoutFocus(sessionId, { position: focus.position, exerciseId: focus.exerciseId });
        }
      },
      { equals: comparer.structural }
    );
  }, [sessionId, state]);

  const handleRetry = useCallback(() => {
    void loadWorkout();
  }, [loadWorkout]);

  // Нажатая кнопка после перехода исчезает, поэтому фокус переносится на карточку: она выше списка.
  const handleGoToExercise = useCallback(
    (exercisePosition: number) => {
      state.setCurrentPosition(exercisePosition);
      currentExerciseRef.current?.scrollIntoView({ block: 'start' });
      currentExerciseRef.current?.focus({ preventScroll: true });
    },
    [state]
  );

  const handleToggleExpanded = useCallback(
    (exercisePosition: number) => {
      state.toggleExpanded(exercisePosition);
    },
    [state]
  );

  const handleNextExercise = useCallback(() => {
    if (state.currentPosition < state.drafts.length - 1) {
      state.setCurrentPosition(state.currentPosition + 1);
    }
  }, [state]);

  const handleOpenPicker = useCallback(() => {
    state.setPickerOpen(true);
  }, [state]);

  const handleClosePicker = useCallback(() => {
    state.setPickerOpen(false);
  }, [state]);

  const handlePickSessionExercise = useCallback(
    (exercisePosition: number) => {
      state.setCurrentPosition(exercisePosition);
      state.setPickerOpen(false);
    },
    [state]
  );

  const handlePickCatalogExercise = useCallback(
    (exercise: Exercise): undefined => {
      const addedPosition = findExercisePosition(state.drafts, exercise.id);
      if (addedPosition === undefined) {
        state.addExercise(exercise);
      } else {
        state.setCurrentPosition(addedPosition);
        state.notice.show(`Упражнение «${exercise.name}» уже в тренировке`);
      }
      state.setPickerOpen(false);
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
    (action: SetAction, exercisePosition: number, setPosition?: number) => {
      if (action === 'add') {
        state.addSet(exercisePosition);
      }
      if (setPosition === undefined) {
        return;
      }
      if (action === 'copy') {
        state.copySet(exercisePosition, setPosition);
      }
      if (action === 'remove') {
        state.removeSet(exercisePosition, setPosition);
      }
      if (action === 'done') {
        state.markSet(exercisePosition, setPosition, 'done');
      }
      if (action === 'skip') {
        state.markSet(exercisePosition, setPosition, 'skipped');
      }
      if (action === 'unmark') {
        state.markSet(exercisePosition, setPosition, 'pending');
      }
    },
    [state]
  );

  const handleSkipExercise = useCallback(
    (exercisePosition: number) => {
      state.skipExercise(exercisePosition);
    },
    [state]
  );

  const handleOpenHistory = useCallback(
    (exerciseId: string) => {
      if (clientId === undefined || clientId.length === 0) {
        return;
      }

      if (state.session?.status === 'in_progress') {
        state.setHistoryExerciseId(exerciseId);
        return;
      }

      void navigate(`/clients/${encodeURIComponent(clientId)}/exercises/${encodeURIComponent(exerciseId)}/history`);
    },
    [clientId, navigate, state]
  );

  const handleCloseHistory = useCallback(() => {
    state.setHistoryExerciseId(undefined);
  }, [state]);

  const handleSetChange = useCallback(
    (exercisePosition: number, setPosition: number, field: SetField, value: string) => {
      state.setSetValue(exercisePosition, setPosition, field, value);
    },
    [state]
  );

  const handleSetBlur = useCallback(() => {
    state.fact?.flush();
  }, [state]);

  // Enter в поле подхода: несохранённое уходит сразу.
  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      state.fact?.flush();
    },
    [state]
  );

  const handleSaveStatusAction = useCallback(
    (action: SaveStatusActionKind) => {
      if (action === 'retry') {
        state.fact?.retry();
      }
      if (action === 'reload' && sessionId !== undefined) {
        workoutFactStores.dispose(sessionId);
        void loadWorkout();
      }
      if (action === 'close') {
        void navigate(workoutTabsStore.homePath);
        void workoutTabsStore.load();
      }
      if (action === 'login') {
        loginAgain();
      }
    },
    [loadWorkout, navigate, sessionId, state]
  );

  const handleComplete = useCallback(() => {
    const currentSession = state.session;
    if (state.completing || state.cancelling || currentSession?.status !== 'in_progress') {
      return;
    }

    openCompletionDialog(currentSession);
  }, [openCompletionDialog, state]);

  const handleCancelComplete = useCallback(() => {
    if (state.completing) {
      return;
    }

    state.setCompletionSummary(undefined);
  }, [state]);

  // Завершение дожидается идущего автосохранения и само сохраняет текущий факт перед complete.
  const handleConfirmComplete = useCallback(
    async (unmarkedSets?: UnmarkedSetsChoice) => {
      const fact = state.fact;
      if (clientId === undefined || sessionId === undefined || fact === undefined || state.completing) {
        return;
      }

      state.setCompleting(true);
      state.setCompletionError(undefined);
      state.setCompletionErrorDetail(undefined);
      try {
        await fact.stop();
        const validation = validateDrafts(fact.drafts, fact.confirmed);
        if (!validation.ok) {
          state.setCurrentPosition(validation.exercisePosition);
          state.setFormError(validation.error);
          throw new Error(validation.error);
        }

        try {
          await fact.saveNow(validation);
        } catch (error) {
          state.setCompletionErrorDetail(getRejectedFactsMessage(error));
          throw error;
        }
        const homePath = workoutTabsStore.homePath;
        await completeWorkoutSession(clientId, sessionId, unmarkedSets === undefined ? undefined : { unmarkedSets });
        workoutFactStores.dispose(sessionId);
        await navigate(homePath);
      } catch {
        fact.resume();
        state.setCompletionError('Не удалось завершить тренировку');
      } finally {
        state.setCompleting(false);
      }
    },
    [clientId, navigate, sessionId, state]
  );

  const handleCancelWorkout = useCallback(() => {
    if (state.completing || state.cancelling) {
      return;
    }

    state.setCancelError(undefined);
    state.setCancelDialogOpen(true);
  }, [state]);

  const handleCloseCancelDialog = useCallback(() => {
    if (state.cancelling) {
      return;
    }

    state.setCancelDialogOpen(false);
  }, [state]);

  const handleConfirmCancel = useCallback(async () => {
    if (clientId === undefined || sessionId === undefined || state.cancelling) {
      return;
    }

    const fact = state.fact;
    state.setCancelling(true);
    state.setCancelError(undefined);
    try {
      // Отмена ждёт идущее автосохранение: PATCH не обгоняет DELETE.
      await fact?.stop();
      const homePath = workoutTabsStore.homePath;
      await cancelWorkoutSession(clientId, sessionId);
      workoutFactStores.dispose(sessionId);
      await navigate(homePath);
    } catch {
      fact?.resume();
      state.setCancelError('Не удалось отменить тренировку');
    } finally {
      state.setCancelling(false);
    }
  }, [clientId, navigate, sessionId, state]);

  const session = state.session;
  const client = state.client;
  const historyExerciseId = state.historyExerciseId;
  const completionSummary = state.completionSummary;
  const inProgress = session?.status === 'in_progress';
  // Пока не загружена тренировка из адреса, форма прежней скрыта: правки не уходят в чужой стор.
  const ready =
    !state.loading &&
    state.error === undefined &&
    session !== undefined &&
    session.id === sessionId &&
    client !== undefined;
  const fact = state.fact;
  const mutationDisabled = state.completing || state.cancelling;
  const currentPosition = state.currentPosition;
  const currentDraft = state.drafts[currentPosition];
  const leaving = state.exerciseSwitch?.leaving;

  return (
    <div className={cnWorkoutSession()}>
      <WorkoutSessionMain>
        <WorkoutSessionHeader
          backTo={workoutTabsStore.homePath}
          info={
            ready && inProgress ? (
              <WorkoutSessionHeaderInfo client={client} session={session} />
            ) : (
              <WorkoutSessionTitle />
            )
          }
          menu={
            ready && inProgress && <WorkoutSessionMenu disabled={mutationDisabled} onCancel={handleCancelWorkout} />
          }
        />

        {state.loading && <WorkoutSessionLoading />}

        {state.error !== undefined && <WorkoutSessionErrorBlock error={state.error} onRetry={handleRetry} />}

        {ready && inProgress && fact !== undefined && (
          <WorkoutSessionForm
            actions={
              <WorkoutSessionActions
                completing={state.completing}
                disabled={mutationDisabled}
                saveStatus={fact.status}
                onComplete={handleComplete}
                onSaveStatusAction={handleSaveStatusAction}
              />
            }
            formError={state.formError}
            onSubmit={handleSubmit}
          >
            {state.notice.text !== undefined && <WorkoutSessionNotice text={state.notice.text} />}
            {currentDraft === undefined ? (
              <WorkoutSessionEmpty>
                <p>В тренировке пока нет упражнений</p>
                <Button color='primary' disabled={mutationDisabled} onClick={handleOpenPicker} type='button'>
                  Добавить упражнение
                </Button>
              </WorkoutSessionEmpty>
            ) : (
              <>
                <WorkoutSessionExerciseSwitch
                  currentRef={currentExerciseRef}
                  exerciseSwitch={state.exerciseSwitch}
                  leavingCard={
                    leaving !== undefined && (
                      <WorkoutSessionCurrentExercise
                        draft={leaving.draft}
                        draftCount={leaving.draftCount}
                        exercisePosition={leaving.exercisePosition}
                        invalidKeys={fact.invalidKeys}
                        mutationDisabled={mutationDisabled}
                        planExercise={findPlanExercise(session, leaving.draft)}
                        onOpenHistory={handleOpenHistory}
                        onSetAction={handleSetAction}
                        onSetBlur={handleSetBlur}
                        onSetChange={handleSetChange}
                        onSkipExercise={handleSkipExercise}
                      />
                    )
                  }
                  onFinish={state.finishExerciseSwitch}
                >
                  <WorkoutSessionCurrentExercise
                    draft={currentDraft}
                    draftCount={state.drafts.length}
                    exercisePosition={currentPosition}
                    invalidKeys={fact.invalidKeys}
                    mutationDisabled={mutationDisabled}
                    planExercise={findPlanExercise(session, currentDraft)}
                    ref={currentExerciseRef}
                    onOpenHistory={handleOpenHistory}
                    onSetAction={handleSetAction}
                    onSetBlur={handleSetBlur}
                    onSetChange={handleSetChange}
                    onSkipExercise={handleSkipExercise}
                  />
                </WorkoutSessionExerciseSwitch>
                <WorkoutSessionExerciseNav
                  last={currentPosition === state.drafts.length - 1}
                  onNext={handleNextExercise}
                  onOther={handleOpenPicker}
                />
                <WorkoutSessionDayList
                  currentPosition={currentPosition}
                  drafts={state.drafts}
                  expandedPositions={state.expandedPositions}
                  mutationDisabled={mutationDisabled}
                  onExerciseAction={handleExerciseAction}
                  onGoTo={handleGoToExercise}
                  onToggleExpanded={handleToggleExpanded}
                />
              </>
            )}
          </WorkoutSessionForm>
        )}

        {ready && !inProgress && (
          <>
            <WorkoutSessionMeta client={client} session={session} />
            <WorkoutComparison clientId={clientId} plan={session.plan} session={session} />
            {session.plan === null && (
              <WorkoutSessionExerciseList exercises={session.exercises} onOpenHistory={handleOpenHistory} />
            )}
            {state.previousSession !== null && clientId !== undefined && sessionId !== undefined && (
              <WorkoutSessionPrevious clientId={clientId} previous={state.previousSession} sessionId={sessionId} />
            )}
          </>
        )}
      </WorkoutSessionMain>
      {inProgress && state.pickerOpen && (
        <ExercisePicker
          addedSection={
            state.drafts.length > 0
              ? {
                  title: 'В этой тренировке',
                  names: state.drafts.map(draft => draft.exerciseName),
                  onSelect: handlePickSessionExercise
                }
              : undefined
          }
          catalog={state.catalog}
          disabled={mutationDisabled}
          key={session.id}
          title={state.drafts.length > 0 ? 'Другое упражнение' : 'Добавить упражнение'}
          onClose={handleClosePicker}
          onPick={handlePickCatalogExercise}
        />
      )}
      {inProgress && completionSummary !== undefined && (
        <WorkoutSessionCompleteDialog
          completing={state.completing}
          error={state.completionError}
          errorDetail={state.completionErrorDetail}
          summary={completionSummary}
          onCancel={handleCancelComplete}
          onConfirm={handleConfirmComplete}
        />
      )}
      {inProgress && state.cancelDialogOpen && (
        <WorkoutSessionCancelDialog
          cancelling={state.cancelling}
          error={state.cancelError}
          onCancel={handleCloseCancelDialog}
          onConfirm={handleConfirmCancel}
        />
      )}
      {inProgress && historyExerciseId !== undefined && clientId !== undefined && clientId.length > 0 && (
        <Dialog ariaLabel='История упражнения' onCancel={handleCloseHistory}>
          <ExerciseHistory
            clientId={clientId}
            closeLabel='Закрыть'
            exerciseId={historyExerciseId}
            onClose={handleCloseHistory}
          />
        </Dialog>
      )}
    </div>
  );
});
