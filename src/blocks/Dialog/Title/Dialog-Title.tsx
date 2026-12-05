import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './Dialog-Title.scss';

const cnDialogTitle = cn('Dialog', 'Title');

type DialogTitleProps = {
  readonly children: ReactNode;
  /** Начальный фокус окна на заголовке, а не на первом фокусируемом элементе. */
  readonly initialFocus?: boolean;
};

// Атрибут ставится через DOM: проп autoFocus React в атрибут не выводит. Ref привязывается до эффектов,
// то есть до showModal() в Dialog.
function setAutofocus(element: HTMLHeadingElement | null): void {
  element?.setAttribute('autofocus', '');
}

export const DialogTitle: FC<DialogTitleProps> = ({ children, initialFocus = false }) => {
  return (
    <h2
      className={cnDialogTitle()}
      ref={initialFocus ? setAutofocus : undefined}
      tabIndex={initialFocus ? -1 : undefined}
    >
      {children}
    </h2>
  );
};
