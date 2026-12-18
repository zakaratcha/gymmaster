import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './ClientHub-ExerciseHistoryEmpty.scss';

const cnClientHubExerciseHistoryEmpty = cn('ClientHub', 'ExerciseHistoryEmpty');

type ClientHubExerciseHistoryEmptyProps = {
  readonly filterActive: boolean;
};

export const ClientHubExerciseHistoryEmpty: FC<ClientHubExerciseHistoryEmptyProps> = ({ filterActive }) => {
  return <p className={cnClientHubExerciseHistoryEmpty()}>{filterActive ? 'Ничего не найдено' : 'Справочник пуст'}</p>;
};
