import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';
import { describeFilledValues } from '../../../services/workoutSessions/workoutSets.utils';
import { WorkoutSessionRemoveSet } from '../RemoveSet/WorkoutSession-RemoveSet';
import { WorkoutSessionSetInput } from '../SetInput/WorkoutSession-SetInput';
import { WorkoutSessionSetLabel } from '../SetLabel/WorkoutSession-SetLabel';
import { WorkoutSessionSetMark } from '../SetMark/WorkoutSession-SetMark';
import { WorkoutSessionSetPlan } from '../SetPlan/WorkoutSession-SetPlan';
import { WorkoutSessionSetState } from '../SetState/WorkoutSession-SetState';
import { WorkoutSessionSetTarget } from '../SetTarget/WorkoutSession-SetTarget';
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
      // Меры упражнения в порядке полей.
      readonly measures: readonly Measure[];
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
  const measures = props.editable === true ? props.measures : [];
  // Больше двух полей не помещаются в один ряд.
  const tall = measures.length > 2;

  return (
    <div className={cnWorkoutSessionSetRow({ editable: props.editable === true, tall })}>
      <WorkoutSessionSetLabel compact={props.editable === true} field={props.editable === true}>
        {setPosition + 1}
      </WorkoutSessionSetLabel>
      {props.editable === true ? (
        // Фокус с клавиатуры идёт по разметке: все поля, затем кнопки, хотя кнопки видны в первом ряду полей.
        <>
          {measures.map((measure, position) => (
            <WorkoutSessionSetInput
              disabled={props.disabled}
              exercisePosition={exercisePosition}
              invalid={props.invalidFields?.includes(measure.id) === true}
              key={measure.id}
              labelled={tall}
              measure={measure}
              onBlur={props.onBlur}
              onChange={props.onChange}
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
            ))}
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
            </WorkoutSessionSetPlan>
          )}
        </>
      ) : (
        describeFilledValues(set.values).map(text => <WorkoutSessionSetValue key={text}>{text}</WorkoutSessionSetValue>)
      )}
    </div>
  );
};
