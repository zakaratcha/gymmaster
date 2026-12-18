import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { type MeasureKind, measureKinds } from '../../../services/exercises/exerciseMeasures.models';
import { isMeasureKind } from '../../../services/exercises/exerciseMeasures.typeguards';
import { Radio } from '../../Radio/Radio';

import './MeasureField-Kinds.scss';

const cnMeasureFieldKinds = cn('MeasureField', 'Kinds');

const kindNames: Readonly<Record<MeasureKind, string>> = {
  integer: 'Целое',
  decimal: 'Дробное',
  time: 'Время, мм:сс'
};

type MeasureFieldKindsProps = {
  readonly disabled: boolean;
  readonly value: MeasureKind;
  onChange(value: MeasureKind): void;
};

export const MeasureFieldKinds: FC<MeasureFieldKindsProps> = ({ disabled, value, onChange }) => {
  const handleChange = useCallback(
    (kind: string) => {
      if (isMeasureKind(kind)) {
        onChange(kind);
      }
    },
    [onChange]
  );

  return (
    <div aria-label='Вид меры' className={cnMeasureFieldKinds()} role='radiogroup'>
      {measureKinds.map(kind => (
        <Radio
          checked={kind === value}
          disabled={disabled}
          key={kind}
          name='measureKind'
          value={kind}
          onChange={handleChange}
        >
          {kindNames[kind]}
        </Radio>
      ))}
    </div>
  );
};
