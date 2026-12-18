import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import { ExercisePickerSectionTitle } from '../SectionTitle/ExercisePicker-SectionTitle';

import './ExercisePicker-Section.scss';

const cnExercisePickerSection = cn('ExercisePicker', 'Section');

type ExercisePickerSectionProps = {
  readonly title: string;
  readonly children: ReactNode;
};

export const ExercisePickerSection: FC<ExercisePickerSectionProps> = ({ title, children }) => {
  return (
    <section aria-label={title} className={cnExercisePickerSection()}>
      <ExercisePickerSectionTitle>{title}</ExercisePickerSectionTitle>
      {children}
    </section>
  );
};
