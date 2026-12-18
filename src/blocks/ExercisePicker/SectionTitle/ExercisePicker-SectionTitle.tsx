import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './ExercisePicker-SectionTitle.scss';

const cnExercisePickerSectionTitle = cn('ExercisePicker', 'SectionTitle');

type ExercisePickerSectionTitleProps = {
  readonly children: ReactNode;
};

export const ExercisePickerSectionTitle: FC<ExercisePickerSectionTitleProps> = ({ children }) => {
  return <h2 className={cnExercisePickerSectionTitle()}>{children}</h2>;
};
