import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-ArchiveName.scss';

const cnExercisesArchiveName = cn('Exercises', 'ArchiveName');

type ExercisesArchiveNameProps = {
  readonly name: string;
};

export const ExercisesArchiveName: FC<ExercisesArchiveNameProps> = ({ name }) => {
  return <span className={cnExercisesArchiveName()}>{name}</span>;
};
