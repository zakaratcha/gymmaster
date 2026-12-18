import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './Dialog-Actions.scss';

const cnDialogActions = cn('Dialog', 'Actions');

type DialogActionsProps = {
  readonly children: ReactNode;
  /** Кнопки столбиком во всю ширину: для окон, где они не помещаются в строку. */
  readonly vertical?: boolean;
};

export const DialogActions: FC<DialogActionsProps> = ({ children, vertical = false }) => {
  return <div className={cnDialogActions({ vertical })}>{children}</div>;
};
