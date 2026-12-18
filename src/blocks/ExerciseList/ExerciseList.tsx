import { type FC, type ReactNode, type SyntheticEvent, useCallback } from 'react';
import { cn } from '@bem-react/classname';
import { TrashIcon } from '@radix-ui/react-icons';

import type { Exercise } from '../../services/exercises/exercises.models';
import { AlphabeticalList } from '../AlphabeticalList/AlphabeticalList';
import { Button } from '../Button/Button';

import './ExerciseList.scss';

const cnExerciseList = cn('ExerciseList');

type ExerciseListProps = {
  readonly exercises: readonly Exercise[];
  readonly filterActive: boolean;
  /** Упражнение, к которому прокрутить и подсветить; см. `AlphabeticalList`. */
  readonly revealId?: string;
  onRevealHandled?(): void;
  onEdit(exercise: Exercise): void;
  onDelete(exercise: Exercise): void;
};

export const ExerciseList: FC<ExerciseListProps> = ({
  exercises,
  filterActive,
  revealId,
  onRevealHandled,
  onEdit,
  onDelete
}) => {
  const handleRowClick = useCallback(
    (event: SyntheticEvent<HTMLButtonElement>) => {
      const exerciseId = event.currentTarget.dataset.exerciseId;
      const exercise = exercises.find(item => item.id === exerciseId);
      if (exercise !== undefined) {
        onEdit(exercise);
      }
    },
    [exercises, onEdit]
  );

  const handleDeleteClick = useCallback(
    (event: SyntheticEvent<HTMLButtonElement>) => {
      const item = event.currentTarget.closest(`.${cnExerciseList('Item')}`);
      const exerciseId = item?.querySelector<HTMLElement>('[data-exercise-id]')?.dataset.exerciseId;
      const exercise = exercises.find(entry => entry.id === exerciseId);
      if (exercise !== undefined) {
        onDelete(exercise);
      }
    },
    [exercises, onDelete]
  );

  const renderItem = useCallback(
    (exercise: Exercise): ReactNode => (
      <div className={cnExerciseList('Item')}>
        <button className={cnExerciseList('Row')} data-exercise-id={exercise.id} onClick={handleRowClick} type='button'>
          <span className={cnExerciseList('RowName')}>{exercise.name}</span>
        </button>
        <Button
          aria-label={`Удалить ${exercise.name}`}
          className={cnExerciseList('DeleteButton')}
          color='ghost'
          onClick={handleDeleteClick}
          size='s'
          type='button'
        >
          <TrashIcon aria-hidden='true' />
        </Button>
      </div>
    ),
    [handleRowClick, handleDeleteClick]
  );

  return (
    <section className={cnExerciseList()}>
      <h2 className={cnExerciseList('SectionTitle')}>Справочник</h2>
      {exercises.length === 0 ? (
        <p className={cnExerciseList('Empty')}>{filterActive ? 'Ничего не найдено' : 'Добавить упражнение'}</p>
      ) : (
        <AlphabeticalList
          items={exercises}
          onRevealHandled={onRevealHandled}
          renderItem={renderItem}
          revealId={revealId}
        />
      )}
    </section>
  );
};
