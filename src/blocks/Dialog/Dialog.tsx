import { type FC, type ReactNode, type SyntheticEvent, useCallback, useEffect, useRef } from 'react';
import { cn } from '@bem-react/classname';

import { DialogClose } from './Close/Dialog-Close';

import './Dialog.scss';

const cnDialog = cn('Dialog');

/**
 * Крестик «Закрыть» в шапке окна включается явно. Окно с крестиком обязано передать `closeDisabled`:
 * крестик недоступен, пока недоступно действие окна «закрыть без изменений».
 */
type DialogCloseProps =
  | { readonly closable?: false; readonly closeDisabled?: never }
  | { readonly closable: true; readonly closeDisabled: boolean };

type DialogProps = {
  readonly ariaLabel: string;
  readonly children: ReactNode;
  readonly className?: string;
  onCancel(): void;
} & DialogCloseProps;

export const Dialog: FC<DialogProps> = ({
  ariaLabel,
  children,
  className,
  closable = false,
  closeDisabled = false,
  onCancel
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const handleCancel = useCallback(
    (event: SyntheticEvent<HTMLDialogElement>) => {
      event.preventDefault();
      onCancel();
    },
    [onCancel]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // Крестик после содержимого: showModal() ставит начальный фокус на первый фокусируемый элемент окна.
  return (
    <dialog
      aria-label={ariaLabel}
      className={cnDialog({ closable }, [className])}
      onCancel={handleCancel}
      ref={dialogRef}
    >
      {children}
      {closable && <DialogClose disabled={closeDisabled} onClick={onCancel} />}
    </dialog>
  );
};
