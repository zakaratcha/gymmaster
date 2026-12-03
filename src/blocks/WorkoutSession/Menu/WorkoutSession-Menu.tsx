import { type FC, useCallback, useEffect, useRef } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';
import { WorkoutSessionCancel } from '../Cancel/WorkoutSession-Cancel';

import './WorkoutSession-Menu.scss';

const cnWorkoutSessionMenu = cn('WorkoutSession', 'Menu');

type WorkoutSessionMenuProps = {
  readonly disabled: boolean;
  onCancel(): void;
};

type WorkoutSessionMenuState = {
  open: boolean;
  setOpen(value: boolean): void;
};

export const WorkoutSessionMenu: FC<WorkoutSessionMenuProps> = observer(({ disabled, onCancel }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const state = useLocalObservable<WorkoutSessionMenuState>(() => ({
    open: false,
    setOpen(value) {
      this.open = value;
    }
  }));
  const open = state.open;

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent): void => {
      const root = rootRef.current;
      if (root !== null && event.target instanceof Node && !root.contains(event.target)) {
        state.setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        state.setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, state]);

  const handleToggle = useCallback(() => {
    state.setOpen(!state.open);
  }, [state]);

  const handleCancel = useCallback(() => {
    state.setOpen(false);
    onCancel();
  }, [onCancel, state]);

  return (
    <div className={cnWorkoutSessionMenu()} ref={rootRef}>
      <Button asChild color='ghost'>
        <button
          aria-expanded={open}
          aria-haspopup='menu'
          aria-label='Действия тренировки'
          onClick={handleToggle}
          type='button'
        >
          ···
        </button>
      </Button>
      {open && (
        <div aria-label='Действия тренировки' role='menu'>
          <WorkoutSessionCancel disabled={disabled} onClick={handleCancel} />
        </div>
      )}
    </div>
  );
});
