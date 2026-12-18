import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

import './Dialog-Close.scss';

const cnDialogClose = cn('Dialog', 'Close');

type DialogCloseProps = {
  readonly disabled: boolean;
  onClick(): void;
};

export const DialogClose: FC<DialogCloseProps> = ({ disabled, onClick }) => {
  return (
    <Button aria-label='Закрыть' className={cnDialogClose()} color='ghost' disabled={disabled} onClick={onClick}>
      ×
    </Button>
  );
};
