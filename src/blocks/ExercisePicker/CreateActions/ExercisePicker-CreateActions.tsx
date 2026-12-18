import { type FC, useEffect, useRef } from 'react';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { Button } from '../../Button/Button';
import { ExercisePickerError } from '../Error/ExercisePicker-Error';
import { ExercisePickerMatch } from '../Match/ExercisePicker-Match';

import './ExercisePicker-CreateActions.scss';

const cnExercisePickerCreateActions = cn('ExercisePicker', 'CreateActions');

type ExercisePickerCreateActionsProps = {
  readonly error?: string;
  /** Упражнение справочника с тем же названием: вместо создания предлагается выбор. */
  readonly match?: Exercise;
  /** Сколько раз форма ответила сообщением: повтор того же текста тоже прокручивает к нему. */
  readonly messageCount: number;
  readonly submitting: boolean;
  onBack(): void;
  onCreateAnyway(): void;
  onUseMatch(): void;
};

export const ExercisePickerCreateActions: FC<ExercisePickerCreateActionsProps> = ({
  error,
  match,
  messageCount,
  submitting,
  onBack,
  onCreateAnyway,
  onUseMatch
}) => {
  const rootRef = useRef<HTMLDivElement>(null);

  // Enter в поле «Название» отправляет форму, когда сообщение и кнопки ниже экрана.
  useEffect(() => {
    if (messageCount > 0) {
      rootRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [messageCount]);

  const archived = match?.archivedAt !== undefined;

  return (
    <div className={cnExercisePickerCreateActions()} ref={rootRef}>
      {error !== undefined && <ExercisePickerError error={error} />}
      {match === undefined ? (
        <Button color='primary' disabled={submitting} type='submit'>
          Создать и добавить
        </Button>
      ) : (
        <>
          <ExercisePickerMatch archived={archived} name={match.name} />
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
    </div>
  );
};
