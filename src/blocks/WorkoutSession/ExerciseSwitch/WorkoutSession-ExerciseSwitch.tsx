import { type FC, type ReactNode, type RefObject, useLayoutEffect, useRef } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionLeavingExercise } from '../LeavingExercise/WorkoutSession-LeavingExercise';
import type { ExerciseSwitch } from '../types';

import './WorkoutSession-ExerciseSwitch.scss';

const cnWorkoutSessionExerciseSwitch = cn('WorkoutSession', 'ExerciseSwitch');

const SWITCH_MS = 250;

/** Путь карточки: её ширина и поле вкладки. */
const DISTANCE = 'calc(100% + var(--space-lg))';

type WorkoutSessionExerciseSwitchProps = {
  // Карточка текущего упражнения.
  readonly children: ReactNode;
  readonly currentRef: RefObject<HTMLElement | null>;
  // Идущая смена; новый объект запускает анимацию заново.
  readonly exerciseSwitch: ExerciseSwitch | undefined;
  readonly leavingCard: ReactNode;
  onFinish(): void;
};

// Обёртка есть и без анимации: карточка текущего упражнения не пересоздаётся, когда смена начинается.
export const WorkoutSessionExerciseSwitch: FC<WorkoutSessionExerciseSwitchProps> = ({
  children,
  currentRef,
  exerciseSwitch,
  leavingCard,
  onFinish
}) => {
  const leavingRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const current = currentRef.current;
    const leaving = leavingRef.current;
    if (exerciseSwitch === undefined || current === null || leaving === null) {
      return;
    }

    const left = `translateX(calc(-1 * ${DISTANCE}))`;
    const right = `translateX(${DISTANCE})`;
    const forward = exerciseSwitch.direction === 'forward';
    const timing: KeyframeAnimationOptions = { duration: SWITCH_MS, easing: 'ease' };
    const arrival = current.animate({ transform: [forward ? right : left, 'none'] }, timing);
    // Без fill карточка мелькнула бы на прежнем месте между концом анимации и удалением узла.
    const departure = leaving.animate({ transform: ['none', forward ? left : right] }, { ...timing, fill: 'forwards' });
    departure.onfinish = onFinish;

    return () => {
      arrival.cancel();
      departure.cancel();
    };
  }, [currentRef, exerciseSwitch, onFinish]);

  return (
    <div className={cnWorkoutSessionExerciseSwitch({ switching: exerciseSwitch !== undefined })}>
      {exerciseSwitch !== undefined && (
        <WorkoutSessionLeavingExercise ref={leavingRef}>{leavingCard}</WorkoutSessionLeavingExercise>
      )}
      {children}
    </div>
  );
};
