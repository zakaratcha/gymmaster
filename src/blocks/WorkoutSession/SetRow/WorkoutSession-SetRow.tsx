import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';
import { WorkoutSessionCopySet } from '../CopySet/WorkoutSession-CopySet';
import { WorkoutSessionRemoveSet } from '../RemoveSet/WorkoutSession-RemoveSet';
import { WorkoutSessionSetInput } from '../SetInput/WorkoutSession-SetInput';
import { WorkoutSessionSetLabel } from '../SetLabel/WorkoutSession-SetLabel';
import { WorkoutSessionSetMark } from '../SetMark/WorkoutSession-SetMark';
import { WorkoutSessionSetPlan } from '../SetPlan/WorkoutSession-SetPlan';
import { WorkoutSessionSetState } from '../SetState/WorkoutSession-SetState';
import { WorkoutSessionSetTarget } from '../SetTarget/WorkoutSession-SetTarget';
import type { DraftSet, SetAction, SetField } from '../types';

import './WorkoutSession-SetRow.scss';

const cnWorkoutSessionSetRow = cn('WorkoutSession', 'SetRow');

type WorkoutSessionSetRowProps = {
  readonly disabled: boolean;
  readonly exercisePosition: number;
  // Поля с некорректным значением.
  readonly invalidFields: readonly SetField[] | undefined;
  // Меры упражнения в порядке полей.
  readonly measures: readonly Measure[];
  readonly set: DraftSet;
  readonly setPosition: number;
  onAction(action: SetAction, exercisePosition: number, setPosition?: number): void;
  onBlur(): void;
  onChange(exercisePosition: number, setPosition: number, field: SetField, value: string): void;
};

export const WorkoutSessionSetRow: FC<WorkoutSessionSetRowProps> = ({
  disabled,
  exercisePosition,
  invalidFields,
  measures,
  set,
  setPosition,
  onAction,
  onBlur,
  onChange
}) => {
  // Больше двух полей не помещаются в один ряд.
  const tall = measures.length > 2;

  // Фокус с клавиатуры идёт по разметке: все поля, затем кнопки, хотя кнопки видны в первом ряду полей, а
  // копирование подхода с целью — под номером.
  return (
    <div className={cnWorkoutSessionSetRow({ tall })}>
      <WorkoutSessionSetLabel compact field>
        {setPosition + 1}
      </WorkoutSessionSetLabel>
      {measures.map((measure, position) => (
        <WorkoutSessionSetInput
          disabled={disabled}
          exercisePosition={exercisePosition}
          invalid={invalidFields?.includes(measure.id) === true}
          key={measure.id}
          labelled={tall}
          measure={measure}
          onBlur={onBlur}
          onChange={onChange}
          position={position}
          setPosition={setPosition}
          value={set.values[measure.id] ?? ''}
          wide={measures.length === 1}
        />
      ))}
      {set.target !== null &&
        (set.status === 'pending' ? (
          <>
            <WorkoutSessionSetMark
              action='done'
              disabled={disabled}
              exercisePosition={exercisePosition}
              setPosition={setPosition}
              onAction={onAction}
            />
            <WorkoutSessionSetMark
              action='skip'
              disabled={disabled}
              exercisePosition={exercisePosition}
              setPosition={setPosition}
              onAction={onAction}
            />
          </>
        ) : (
          <WorkoutSessionSetMark
            action='unmark'
            disabled={disabled}
            exercisePosition={exercisePosition}
            setPosition={setPosition}
            onAction={onAction}
          />
        ))}
      <WorkoutSessionCopySet
        disabled={disabled}
        exercisePosition={exercisePosition}
        planned={set.target !== null}
        setPosition={setPosition}
        onAction={onAction}
      />
      <WorkoutSessionRemoveSet
        disabled={disabled}
        exercisePosition={exercisePosition}
        setPosition={setPosition}
        onAction={onAction}
      />
      {set.target !== null && (
        <WorkoutSessionSetPlan>
          <WorkoutSessionSetTarget target={set.target} />
          <WorkoutSessionSetState status={set.status} />
        </WorkoutSessionSetPlan>
      )}
    </div>
  );
};
