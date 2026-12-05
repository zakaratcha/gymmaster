import { type ChangeEvent, type FC, type SyntheticEvent, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { Button } from '../../Button/Button';
import { Input } from '../../Input/Input';
import { WorkoutSessionError } from '../Error/WorkoutSession-Error';

import './WorkoutSession-NewExercise.scss';

const cnWorkoutSessionNewExercise = cn('WorkoutSession', 'NewExercise');

type WorkoutSessionNewExerciseProps = {
  readonly error?: string;
  // Упражнение справочника с тем же названием: вместо создания предлагается выбор.
  readonly match?: Exercise;
  readonly name: string;
  readonly submitting: boolean;
  onBack(): void;
  onCreateAnyway(): void;
  onNameChange(value: string): void;
  onSubmit(): void;
  onUseMatch(): void;
};

export const WorkoutSessionNewExercise: FC<WorkoutSessionNewExerciseProps> = ({
  error,
  match,
  name,
  submitting,
  onBack,
  onCreateAnyway,
  onNameChange,
  onSubmit,
  onUseMatch
}) => {
  const handleNameChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onNameChange(event.target.value);
    },
    [onNameChange]
  );

  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      onSubmit();
    },
    [onSubmit]
  );

  const archived = match?.archivedAt !== undefined;

  return (
    <form className={cnWorkoutSessionNewExercise()} onSubmit={handleSubmit}>
      <Input
        autoFocus
        disabled={submitting}
        id='workout-new-exercise-name'
        label='Название'
        name='name'
        onChange={handleNameChange}
        value={name}
      />
      {error !== undefined && <WorkoutSessionError error={error} />}
      {match === undefined ? (
        <Button color='primary' disabled={submitting} type='submit'>
          Создать и добавить
        </Button>
      ) : (
        <>
          <p role='status'>
            {archived ? 'В архиве' : 'В справочнике'} уже есть «{match.name}»
          </p>
          <Button color='primary' disabled={submitting} key='use-match' onClick={onUseMatch} type='button'>
            {archived ? 'Вернуть из архива и добавить' : 'Добавить существующее'}
          </Button>
          <Button disabled={submitting} onClick={onCreateAnyway} type='button'>
            Всё равно создать
          </Button>
        </>
      )}
      <Button disabled={submitting} onClick={onBack} type='button'>
        Назад
      </Button>
    </form>
  );
};
