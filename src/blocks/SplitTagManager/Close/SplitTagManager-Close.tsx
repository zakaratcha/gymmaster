import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

const cnSplitTagManagerClose = cn('SplitTagManager', 'Close');

type SplitTagManagerCloseProps = {
  readonly disabled: boolean;
  onClick(): void;
};

export const SplitTagManagerClose: FC<SplitTagManagerCloseProps> = ({ disabled, onClick }) => {
  return (
    <Button className={cnSplitTagManagerClose()} disabled={disabled} onClick={onClick} type='button'>
      Закрыть
    </Button>
  );
};
