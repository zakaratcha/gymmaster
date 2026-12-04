import { type FC, type SyntheticEvent, useCallback, useEffect, useRef } from 'react';
import { comparer, reaction } from 'mobx';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { ApiError } from '../../services/api/api.models';
import type { Client } from '../../services/clients/clients.models';
import { getClientById } from '../../services/clients/clients.service';
import type { Exercise } from '../../services/exercises/exercises.models';
import { listExercises } from '../../services/exercises/exercises.service';
import {
  COMPLETION_SUMMARY_UNITS,
  type CompletionSummary
} from '../../services/workoutSessions/completionSummary.models';
import { buildCompletionSummary } from '../../services/workoutSessions/completionSummary.utils';
import {
  positionAfterMove,
  positionAfterRemove,
  resolveFocusPosition
} from '../../services/workoutSessions/workoutFocus.utils';
import type {
  UpdateWorkoutSessionRequest,
  WorkoutFocus,
  WorkoutSession as WorkoutSessionModel,
  WorkoutSessionSetInput,
  WorkoutSessionSetStatus
} from '../../services/workoutSessions/workoutSessions.models';
import {
  cancelWorkoutSession,
  completeWorkoutSession,
  getPreviousWorkoutSession,
  getWorkoutSession,
  readWorkoutFocus,
  saveWorkoutFocus,
  updateWorkoutSession
} from '../../services/workoutSessions/workoutSessions.service';
import { isExercisePlanClosed, skipPendingSets } from '../../services/workoutSessions/workoutSets.utils';
import { TransientNoticeStore } from '../../stores/transientNotice.store';
import { workoutTabsStore } from '../../stores/workoutTabs.store';
import { Button } from '../Button/Button';
import { Dialog } from '../Dialog/Dialog';
import { ExerciseHistory } from '../ExerciseHistory/ExerciseHistory';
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
import { WorkoutSessionExercisePicker } from './ExercisePicker/WorkoutSession-ExercisePicker';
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
import type { DraftExercise, DraftSet, ExerciseAction, SetAction, SetField } from './types';

import './WorkoutSession.scss';

const cnWorkoutSession = cn('WorkoutSession');

type WorkoutSessionState = {
  client?: Client;
  session?: WorkoutSessionModel;
  previousSession: WorkoutSessionModel | null;
  exercises: readonly Exercise[];
  drafts: DraftExercise[];
  // Индекс текущего упражнения в drafts, -1 у пустой тренировки.
  currentPosition: number;
  pickerOpen: boolean;
  historyExerciseId?: string;
  loading: boolean;
  error?: string;
  formError?: string;
  saveSuccess: boolean;
  saving: boolean;
  completing: boolean;
  completionSummary?: CompletionSummary;
  completionError?: string;
  // Текст ошибки сервера с подсказкой, когда при завершении отклонено сохранение факта.
  completionErrorDetail?: string;
  // Сообщение об автопереходе к следующему упражнению.
  readonly notice: TransientNoticeStore;
  cancelDialogOpen: boolean;
  cancelling: boolean;
  cancelError?: string;
  setClient(value: Client): void;
  // focus не передан — позиция остаётся на текущем упражнении (после сохранения).
  setSession(value: WorkoutSessionModel, focus?: WorkoutFocus | null): void;
  setPreviousSession(value: WorkoutSessionModel | null): void;
  setExercises(value: readonly Exercise[]): void;
  setCurrentPosition(value: number): void;
  setPickerOpen(value: boolean): void;
  setHistoryExerciseId(value: string | undefined): void;
  setLoading(value: boolean): void;
  setError(value: string | undefined): void;
  setFormError(value: string | undefined): void;
  setSaveSuccess(value: boolean): void;
  setSaving(value: boolean): void;
  setCompleting(value: boolean): void;
  setCompletionSummary(value: CompletionSummary | undefined): void;
  setCompletionError(value: string | undefined): void;
  setCompletionErrorDetail(value: string | undefined): void;
  setCancelDialogOpen(value: boolean): void;
  setCancelling(value: boolean): void;
  setCancelError(value: string | undefined): void;
  addExercise(exerciseId: string, exerciseName: string): void;
  removeExercise(position: number): void;
  moveExercise(from: number, to: number): void;
  addSet(exercisePosition: number): void;
  removeSet(exercisePosition: number, setPosition: number): void;
  setSetValue(exercisePosition: number, setPosition: number, field: SetField, value: string): void;
  markSet(exercisePosition: number, setPosition: number, status: WorkoutSessionSetStatus): void;
  skipExercise(exercisePosition: number): void;
  // Автопереход: план текущего упражнения закрыт отметкой или пропуском, упражнение не последнее.
  advanceIfPlanClosed(exercisePosition: number): void;
};

type FactsPayloadSet = WorkoutSessionSetInput & {
  readonly status: WorkoutSessionSetStatus;
};

type FactsPayload = {
  readonly exercises: readonly {
    readonly exerciseId: string;
    readonly sets: readonly FactsPayloadSet[];
  }[];
};

type ValidationResult =
  | { readonly ok: true; readonly payload: FactsPayload }
  | { readonly ok: false; readonly error: string; readonly exercisePosition: number };

async function readPreviousWorkoutSession(clientId: string, sessionId: string): Promise<WorkoutSessionModel | null> {
  try {
    return await getPreviousWorkoutSession(clientId, sessionId);
  } catch {
    return null;
  }
}

function toDraftExercises(session: WorkoutSessionModel): DraftExercise[] {
  return session.exercises.map(exercise => ({
    exerciseId: exercise.exerciseId,
    exerciseName: exercise.exerciseName,
    sets: exercise.sets.map(set => ({
      id: set.id,
      reps: `${set.reps}`,
      weightKg: `${set.weightKg}`,
      status: set.status,
      target: set.target
    }))
  }));
}

// Отметка меняет только подход с целью плана.
function markDraftSet(sets: readonly DraftSet[], setPosition: number, status: WorkoutSessionSetStatus): DraftSet[] {
  return sets.map((set, index) => (index === setPosition && set.target !== null ? { ...set, status } : set));
}

function createDraftSet(): DraftSet {
  return { reps: '', weightKg: '', status: 'done', target: null };
}

// Повтор сохранения с устаревшими подходами снова упадёт: подсказываем перезагрузить тренировку.
function getRejectedFactsMessage(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || error.status !== 400 || typeof error.body !== 'object' || error.body === null) {
    return undefined;
  }

  const bodyError: unknown = Reflect.get(error.body, 'error');
  return typeof bodyError === 'string' && bodyError.length > 0
    ? `${bodyError}. Перезагрузите тренировку, чтобы получить актуальные подходы`
    : undefined;
}

function buildPayload(drafts: readonly DraftExercise[]): ValidationResult {
  const exercises: FactsPayload['exercises'][number][] = [];
  for (const [exercisePosition, draft] of drafts.entries()) {
    const sets: FactsPayloadSet[] = [];
    for (const set of draft.sets) {
      const repsValue = set.reps.trim();
      const weightValue = set.weightKg.trim();
      const reps = Number(repsValue);
      const weightKg = Number(weightValue);

      if (repsValue.length === 0 || !Number.isInteger(reps) || reps <= 0) {
        return {
          ok: false,
          error: `Повторы для «${draft.exerciseName}» должны быть положительным целым числом`,
          exercisePosition
        };
      }
      if (weightValue.length === 0 || !Number.isFinite(weightKg) || weightKg < 0) {
        return {
          ok: false,
          error: `Вес для «${draft.exerciseName}» должен быть неотрицательным числом`,
          exercisePosition
        };
      }

      sets.push({ ...(set.id === undefined ? {} : { id: set.id }), reps, weightKg, status: set.status });
    }
    exercises.push({ exerciseId: draft.exerciseId, sets });
  }

  return { ok: true, payload: { exercises } };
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
  const state = useLocalObservable<WorkoutSessionState>(() => ({
    previousSession: null,
    exercises: [],
    drafts: [],
    currentPosition: -1,
    pickerOpen: false,
    loading: true,
    saveSuccess: false,
    saving: false,
    completing: false,
    cancelDialogOpen: false,
    cancelling: false,
    notice: new TransientNoticeStore(),
    setClient(value) {
      this.client = value;
    },
    setSession(value, focus) {
      const currentExerciseId = this.drafts[this.currentPosition]?.exerciseId;
      const currentFocus =
        currentExerciseId === undefined ? null : { position: this.currentPosition, exerciseId: currentExerciseId };
      this.session = value;
      this.drafts = toDraftExercises(value);
      this.currentPosition = resolveFocusPosition(this.drafts, focus === undefined ? currentFocus : focus);
    },
    setPreviousSession(value) {
      this.previousSession = value;
    },
    setExercises(value) {
      this.exercises = value;
    },
    setCurrentPosition(value) {
      this.currentPosition = value;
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
    setSaveSuccess(value) {
      this.saveSuccess = value;
    },
    setSaving(value) {
      this.saving = value;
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
    addExercise(exerciseId, exerciseName) {
      const position = this.currentPosition + 1;
      this.drafts = [
        ...this.drafts.slice(0, position),
        {
          exerciseId,
          exerciseName,
          sets: [createDraftSet()]
        },
        ...this.drafts.slice(position)
      ];
      this.currentPosition = position;
      this.formError = undefined;
      this.saveSuccess = false;
    },
    removeExercise(position) {
      this.drafts = this.drafts.filter((_, index) => index !== position);
      this.currentPosition = positionAfterRemove(this.currentPosition, position, this.drafts.length);
      this.formError = undefined;
      this.saveSuccess = false;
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
        this.currentPosition = positionAfterMove(this.currentPosition, from, to);
        this.formError = undefined;
        this.saveSuccess = false;
      }
    },
    addSet(exercisePosition) {
      this.drafts = this.drafts.map((draft, index) =>
        index === exercisePosition ? { ...draft, sets: [...draft.sets, createDraftSet()] } : draft
      );
      this.formError = undefined;
      this.saveSuccess = false;
    },
    removeSet(exercisePosition, setPosition) {
      this.drafts = this.drafts.map((draft, index) => {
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
      });
      this.formError = undefined;
      this.saveSuccess = false;
    },
    setSetValue(exercisePosition, setPosition, field, value) {
      this.drafts = this.drafts.map((draft, index) => {
        if (index !== exercisePosition) {
          return draft;
        }

        const sets: DraftSet[] = [];
        for (let currentSetPosition = 0; currentSetPosition < draft.sets.length; currentSetPosition += 1) {
          const set = draft.sets[currentSetPosition];
          if (set === undefined) {
            continue;
          }
          sets.push(currentSetPosition === setPosition ? { ...set, [field]: value } : set);
        }
        return { ...draft, sets };
      });
      this.formError = undefined;
      this.saveSuccess = false;
    },
    markSet(exercisePosition, setPosition, status) {
      this.drafts = this.drafts.map((draft, index) =>
        index === exercisePosition ? { ...draft, sets: markDraftSet(draft.sets, setPosition, status) } : draft
      );
      this.formError = undefined;
      this.saveSuccess = false;
      if (status !== 'pending') {
        this.advanceIfPlanClosed(exercisePosition);
      }
    },
    skipExercise(exercisePosition) {
      this.drafts = this.drafts.map((draft, index) =>
        index === exercisePosition ? { ...draft, sets: skipPendingSets(draft.sets) } : draft
      );
      this.formError = undefined;
      this.saveSuccess = false;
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
      const validation = buildPayload(state.drafts);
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

    state.setLoading(true);
    state.setError(undefined);
    state.setFormError(undefined);
    state.setSaveSuccess(false);
    // Блок не пересоздаётся при смене тренировки: сообщение об автопереходе прежней тренировки снимается.
    state.notice.hide();
    try {
      const [session, exercises, client, previousSession] = await Promise.all([
        getWorkoutSession(clientId, sessionId),
        listExercises(),
        getClientById(clientId),
        readPreviousWorkoutSession(clientId, sessionId)
      ]);
      state.setSession(session, readWorkoutFocus(sessionId));
      // Без await после setSession: форма и окно завершения должны появиться в одном рендере.
      if (openCompletionRef.current && session.status === 'in_progress') {
        openCompletionRef.current = false;
        openCompletionDialog(session);
        void navigate(pathname, { replace: true, state: null });
      }
      state.setPreviousSession(previousSession);
      state.setExercises(exercises);
      state.setClient(client);
    } catch {
      state.setPreviousSession(null);
      state.setError('Не удалось загрузить тренировку');
    } finally {
      state.setLoading(false);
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

  const handleSelectExercise = useCallback(
    (exercisePosition: number) => {
      state.setCurrentPosition(exercisePosition);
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
    (exerciseId: string) => {
      const exercise = state.exercises.find(item => item.id === exerciseId);
      if (exercise === undefined) {
        return;
      }

      state.addExercise(exercise.id, exercise.name);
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

  const persistFacts = useCallback(
    async (payload: UpdateWorkoutSessionRequest): Promise<void> => {
      if (clientId === undefined || sessionId === undefined) {
        throw new Error('Тренировка не найдена');
      }

      const updated = await updateWorkoutSession(clientId, sessionId, payload);
      state.setSession(updated);
    },
    [clientId, sessionId, state]
  );

  const saveFacts = useCallback(async (): Promise<void> => {
    if (clientId === undefined || sessionId === undefined || state.session?.status !== 'in_progress') {
      return;
    }

    const validation = buildPayload(state.drafts);
    if (!validation.ok) {
      state.setCurrentPosition(validation.exercisePosition);
      state.setFormError(validation.error);
      return;
    }

    state.setFormError(undefined);
    state.setSaveSuccess(false);
    try {
      await persistFacts(validation.payload);
      state.setSaveSuccess(true);
    } catch (error) {
      state.setFormError(getRejectedFactsMessage(error) ?? 'Не удалось сохранить факт тренировки');
    }
  }, [clientId, persistFacts, sessionId, state]);

  const handleSave = useCallback(
    async (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (state.saving || state.completing || state.cancelling) {
        return;
      }

      state.setSaving(true);
      try {
        await saveFacts();
      } finally {
        state.setSaving(false);
      }
    },
    [saveFacts, state]
  );

  const handleComplete = useCallback(() => {
    const currentSession = state.session;
    if (state.saving || state.completing || state.cancelling || currentSession?.status !== 'in_progress') {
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

  const handleConfirmComplete = useCallback(async () => {
    if (clientId === undefined || sessionId === undefined || state.completing) {
      return;
    }

    state.setCompleting(true);
    state.setCompletionError(undefined);
    state.setCompletionErrorDetail(undefined);
    try {
      const validation = buildPayload(state.drafts);
      if (!validation.ok) {
        state.setCurrentPosition(validation.exercisePosition);
        state.setFormError(validation.error);
        throw new Error(validation.error);
      }

      try {
        await persistFacts(validation.payload);
      } catch (error) {
        state.setCompletionErrorDetail(getRejectedFactsMessage(error));
        throw error;
      }
      const homePath = workoutTabsStore.homePath;
      await completeWorkoutSession(clientId, sessionId);
      await navigate(homePath);
    } catch {
      state.setCompletionError('Не удалось завершить тренировку');
    } finally {
      state.setCompleting(false);
    }
  }, [clientId, navigate, persistFacts, sessionId, state]);

  const handleCancelWorkout = useCallback(() => {
    if (state.saving || state.completing || state.cancelling) {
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

    state.setCancelling(true);
    state.setCancelError(undefined);
    try {
      const homePath = workoutTabsStore.homePath;
      await cancelWorkoutSession(clientId, sessionId);
      await navigate(homePath);
    } catch {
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
  const ready = !state.loading && state.error === undefined && session !== undefined && client !== undefined;
  const mutationDisabled = state.saving || state.completing || state.cancelling;
  const currentPosition = state.currentPosition;
  const currentDraft = state.drafts[currentPosition];
  const planExercise =
    currentDraft === undefined
      ? undefined
      : session?.plan?.exercises.find(exercise => exercise.exerciseId === currentDraft.exerciseId);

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

        {ready && inProgress && (
          <WorkoutSessionForm
            actions={
              <WorkoutSessionActions
                completing={state.completing}
                disabled={mutationDisabled}
                saving={state.saving}
                onComplete={handleComplete}
              />
            }
            formError={state.formError}
            saveSuccess={state.saveSuccess}
            onSubmit={handleSave}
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
                <WorkoutSessionCurrentExercise
                  draft={currentDraft}
                  draftCount={state.drafts.length}
                  exercisePosition={currentPosition}
                  mutationDisabled={mutationDisabled}
                  planExercise={planExercise}
                  onOpenHistory={handleOpenHistory}
                  onSetAction={handleSetAction}
                  onSetChange={handleSetChange}
                  onSkipExercise={handleSkipExercise}
                />
                <WorkoutSessionExerciseNav
                  last={currentPosition === state.drafts.length - 1}
                  onNext={handleNextExercise}
                  onOther={handleOpenPicker}
                />
                <WorkoutSessionDayList
                  currentPosition={currentPosition}
                  drafts={state.drafts}
                  mutationDisabled={mutationDisabled}
                  onExerciseAction={handleExerciseAction}
                  onSelect={handleSelectExercise}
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
              <WorkoutSessionExerciseList drafts={state.drafts} onOpenHistory={handleOpenHistory} />
            )}
            {state.previousSession !== null && clientId !== undefined && sessionId !== undefined && (
              <WorkoutSessionPrevious clientId={clientId} previous={state.previousSession} sessionId={sessionId} />
            )}
          </>
        )}
      </WorkoutSessionMain>
      {inProgress && state.pickerOpen && (
        <WorkoutSessionExercisePicker
          drafts={state.drafts}
          exercises={state.exercises}
          mutationDisabled={mutationDisabled}
          onAdd={handlePickCatalogExercise}
          onClose={handleClosePicker}
          onSelect={handlePickSessionExercise}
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
