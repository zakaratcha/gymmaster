import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { formatVolumeDeltaKg, toneOfDelta } from '../../../services/util/format.utils';
import type { PreviousWorkoutComparisonRow as RowModel } from '../../../services/workoutSessions/previousWorkoutComparison.models';
import { PreviousWorkoutComparisonLine } from '../Line/PreviousWorkoutComparison-Line';

import './PreviousWorkoutComparison-Row.scss';

const cnPreviousWorkoutComparisonRow = cn('PreviousWorkoutComparison', 'Row');

type PreviousWorkoutComparisonRowProps = {
  readonly row: RowModel;
};

export const PreviousWorkoutComparisonRow: FC<PreviousWorkoutComparisonRowProps> = ({ row }) => {
  const deltaKg = row.volume === undefined ? undefined : row.volume.currentKg - row.volume.previousKg;

  return (
    <article className={cnPreviousWorkoutComparisonRow()}>
      <strong>{row.exerciseName}</strong>
      <PreviousWorkoutComparisonLine label='прошлая' value={row.previousText} />
      <PreviousWorkoutComparisonLine label='текущая' value={row.currentText} />
      {deltaKg !== undefined && (
        <PreviousWorkoutComparisonLine
          label='Δ объём'
          tone={toneOfDelta(deltaKg)}
          value={formatVolumeDeltaKg(deltaKg)}
        />
      )}
    </article>
  );
};
