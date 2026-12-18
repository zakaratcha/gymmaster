import { type FC, type Ref, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { PlannedExercise } from '../../../services/plans/plans.models';
import { listFieldMeasures, listUnsupportedMeasures } from '../../../services/setValues/setValues.utils';
import { countPendingSets } from '../../../services/workoutSessions/workoutSets.utils';
import { WorkoutSessionAddSet } from '../AddSet/WorkoutSession-AddSet';
import { WorkoutSessionExerciseHeader } from '../ExerciseHeader/WorkoutSession-ExerciseHeader';
import { WorkoutSessionExerciseHistory } from '../ExerciseHistory/WorkoutSession-ExerciseHistory';
import { WorkoutSessionPlanContext } from '../PlanContext/WorkoutSession-PlanContext';
import { WorkoutSessionPosition } from '../Position/WorkoutSession-Position';
import { WorkoutSessionSetHead } from '../SetHead/WorkoutSession-SetHead';
import { WorkoutSessionSetList } from '../SetList/WorkoutSession-SetList';
import { WorkoutSessionSetRow } from '../SetRow/WorkoutSession-SetRow';
import { WorkoutSessionSkipExercise } from '../SkipExercise/WorkoutSession-SkipExercise';
import type { DraftExercise, SetAction, SetField } from '../types';
import { WorkoutSessionUnsupportedMeasures } from '../UnsupportedMeasures/WorkoutSession-UnsupportedMeasures';

import './WorkoutSession-CurrentExercise.scss';

const cnWorkoutSessionCurrentExercise = cn('WorkoutSession', 'CurrentExercise');

type WorkoutSessionCurrentExerciseProps = {
  readonly draft: DraftExercise;
  readonly draftCount: number;
  readonly exercisePosition: number;
  // Некорректные поля по ключу подхода.
  readonly invalidKeys: Readonly<Record<string, readonly SetField[]>>;
  readonly mutationDisabled: boolean;
  readonly planExercise: PlannedExercise | undefined;
  // Переход из списка упражнений дня прокручивает к карточке и переносит на неё фокус.
  readonly ref?: Ref<HTMLElement>;
  onOpenHistory(exerciseId: string): void;
  onSetAction(action: SetAction, exercisePosition: number, setPosition?: number): void;
  onSetBlur(): void;
  onSkipExercise(exercisePosition: number): void;
  onSetChange(exercisePosition: number, setPosition: number, field: SetField, value: string): void;
};

export const WorkoutSessionCurrentExercise: FC<WorkoutSessionCurrentExerciseProps> = ({
  draft,
  draftCount,
  exercisePosition,
  invalidKeys,
  mutationDisabled,
  planExercise,
  ref,
  onOpenHistory,
  onSetAction,
  onSetBlur,
  onSetChange,
  onSkipExercise
}) => {
  const handleAddSet = useCallback(() => {
    onSetAction('add', exercisePosition);
  }, [exercisePosition, onSetAction]);

  const handleSkipExercise = useCallback(() => {
    onSkipExercise(exercisePosition);
  }, [exercisePosition, onSkipExercise]);

  const handleOpenHistory = useCallback(() => {
    onOpenHistory(draft.exerciseId);
  }, [draft.exerciseId, onOpenHistory]);

  const fieldMeasures = listFieldMeasures(draft.measures);
  const unsupportedMeasures = listUnsupportedMeasures(draft.measures);

  return (
    <section aria-label='Текущее упражнение' className={cnWorkoutSessionCurrentExercise()} ref={ref} tabIndex={-1}>
      <WorkoutSessionExerciseHeader>
        <h2>{draft.exerciseName}</h2>
        <WorkoutSessionPosition count={draftCount} position={exercisePosition} />
        <WorkoutSessionExerciseHistory exerciseName={draft.exerciseName} onOpen={handleOpenHistory} />
      </WorkoutSessionExerciseHeader>
      <WorkoutSessionPlanContext planExercise={planExercise} />
      {unsupportedMeasures.length > 0 && <WorkoutSessionUnsupportedMeasures measures={unsupportedMeasures} />}

      <WorkoutSessionSetList>
        {fieldMeasures.length > 0 && <WorkoutSessionSetHead measures={fieldMeasures} />}
        {draft.sets.map((set, setPosition) => (
          <WorkoutSessionSetRow
            disabled={mutationDisabled}
            editable
            exercisePosition={exercisePosition}
            invalidFields={invalidKeys[set.key]}
            key={set.key}
            measures={draft.measures}
            onAction={onSetAction}
            onBlur={onSetBlur}
            onChange={onSetChange}
            set={set}
            setPosition={setPosition}
          />
        ))}
      </WorkoutSessionSetList>
      {/* Подход с мерой без поля заполнить нечем. */}
      {unsupportedMeasures.length === 0 && (
        <WorkoutSessionAddSet disabled={mutationDisabled} exercisePosition={exercisePosition} onAdd={handleAddSet} />
      )}
      {countPendingSets([draft]) > 0 && (
        <WorkoutSessionSkipExercise disabled={mutationDisabled} onSkip={handleSkipExercise} />
      )}
    </section>
  );
};
