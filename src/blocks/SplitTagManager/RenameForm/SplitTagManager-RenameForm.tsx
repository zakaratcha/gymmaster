import { type ChangeEvent, type FC, type SyntheticEvent, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';
import { DialogActions } from '../../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';
import { Input } from '../../Input/Input';

const cnSplitTagManagerRenameForm = cn('SplitTagManager', 'RenameForm');

type SplitTagManagerRenameFormProps = {
  readonly error: string | undefined;
  readonly submitting: boolean;
  readonly value: string;
  onCancel(): void;
  onChange(value: string): void;
  onSubmit(event: SyntheticEvent<HTMLFormElement>): void;
};

export const SplitTagManagerRenameForm: FC<SplitTagManagerRenameFormProps> = ({
  error,
  submitting,
  value,
  onCancel,
  onChange,
  onSubmit
}) => {
  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(event.target.value);
    },
    [onChange]
  );

  return (
    <form className={cnSplitTagManagerRenameForm()} noValidate onSubmit={onSubmit}>
      <DialogContent>
        <Input
          disabled={submitting}
          error={error}
          id='split-tag-manager-rename'
          label='Новое имя'
          onChange={handleChange}
          value={value}
        />
      </DialogContent>
      <DialogActions>
        <Button disabled={submitting} onClick={onCancel} type='button'>
          Отмена
        </Button>
        <Button color='primary' disabled={submitting} type='submit'>
          {submitting ? 'Сохранение…' : 'Сохранить'}
        </Button>
      </DialogActions>
    </form>
  );
};
