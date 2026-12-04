import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionRemoveSet } from '../RemoveSet/WorkoutSession-RemoveSet';
import { WorkoutSessionSetInput } from '../SetInput/WorkoutSession-SetInput';
import { WorkoutSessionSetLabel } from '../SetLabel/WorkoutSession-SetLabel';
import { WorkoutSessionSetMark } from '../SetMark/WorkoutSession-SetMark';
import { WorkoutSessionSetPlan } from '../SetPlan/WorkoutSession-SetPlan';
import { WorkoutSessionSetState } from '../SetState/WorkoutSession-SetState';
import { WorkoutSessionSetTarget } from '../SetTarget/WorkoutSession-SetTarget';
import { WorkoutSessionSetUnit } from '../SetUnit/WorkoutSession-SetUnit';
import { WorkoutSessionSetValue } from '../SetValue/WorkoutSession-SetValue';
import type { DraftSet, SetAction, SetField } from '../types';

import './WorkoutSession-SetRow.scss';

const cnWorkoutSessionSetRow = cn('WorkoutSession', 'SetRow');

// Только для чтения подход показывается на экране завершённой тренировки.
type WorkoutSessionSetRowProps = {
  readonly exercisePosition: number;
  readonly set: DraftSet;
  readonly setPosition: number;
} & (
  | {
      readonly editable: true;
      readonly disabled: boolean;
      // Поля с некорректным значением.
      readonly invalidFields: readonly SetField[] | undefined;
      onAction(action: SetAction, exercisePosition: number, setPosition?: number): void;
      onBlur(): void;
      onChange(exercisePosition: number, setPosition: number, field: SetField, value: string): void;
    }
  | { readonly editable?: false }
);

export const WorkoutSessionSetRow: FC<WorkoutSessionSetRowProps> = props => {
  const { exercisePosition, set, setPosition } = props;

  return (
    <div className={cnWorkoutSessionSetRow()}>
      <WorkoutSessionSetLabel>{setPosition + 1}</WorkoutSessionSetLabel>
      {props.editable === true ? (
        <>
          <WorkoutSessionSetInput
            disabled={props.disabled}
            exercisePosition={exercisePosition}
            field='reps'
            invalid={props.invalidFields?.includes('reps') === true}
            onBlur={props.onBlur}
            onChange={props.onChange}
            setPosition={setPosition}
            value={set.reps}
          />
          <WorkoutSessionSetUnit>повт.</WorkoutSessionSetUnit>
          <WorkoutSessionSetInput
            disabled={props.disabled}
            exercisePosition={exercisePosition}
            field='weightKg'
            invalid={props.invalidFields?.includes('weightKg') === true}
            onBlur={props.onBlur}
            onChange={props.onChange}
            setPosition={setPosition}
            value={set.weightKg}
          />
          <WorkoutSessionSetUnit>кг</WorkoutSessionSetUnit>
          <WorkoutSessionRemoveSet
            disabled={props.disabled}
            exercisePosition={exercisePosition}
            setPosition={setPosition}
            onAction={props.onAction}
          />
          {set.target !== null && (
            <WorkoutSessionSetPlan>
              <WorkoutSessionSetTarget target={set.target} />
              <WorkoutSessionSetState status={set.status} />
              {set.status === 'pending' ? (
                <>
                  <WorkoutSessionSetMark
                    action='done'
                    disabled={props.disabled}
                    exercisePosition={exercisePosition}
                    setPosition={setPosition}
                    onAction={props.onAction}
                  />
                  <WorkoutSessionSetMark
                    action='skip'
                    disabled={props.disabled}
                    exercisePosition={exercisePosition}
                    setPosition={setPosition}
                    onAction={props.onAction}
                  />
                </>
              ) : (
                <WorkoutSessionSetMark
                  action='unmark'
                  disabled={props.disabled}
                  exercisePosition={exercisePosition}
                  setPosition={setPosition}
                  onAction={props.onAction}
                />
              )}
            </WorkoutSessionSetPlan>
          )}
        </>
      ) : (
        <>
          <WorkoutSessionSetValue>{set.reps} повт.</WorkoutSessionSetValue>
          <WorkoutSessionSetValue>{set.weightKg} кг</WorkoutSessionSetValue>
        </>
      )}
    </div>
  );
};
