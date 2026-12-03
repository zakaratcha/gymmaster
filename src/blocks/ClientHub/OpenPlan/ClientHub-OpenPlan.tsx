import { type FC } from 'react';
import { cn } from '@bem-react/classname';
import { Link } from 'react-router-dom';

import { Button } from '../../Button/Button';

import './ClientHub-OpenPlan.scss';

const cnClientHubOpenPlan = cn('ClientHub', 'OpenPlan');

type ClientHubOpenPlanProps = {
  readonly clientId: string;
  readonly planId: string;
};

export const ClientHubOpenPlan: FC<ClientHubOpenPlanProps> = ({ clientId, planId }) => {
  return (
    <Button asChild className={cnClientHubOpenPlan()} color='primary'>
      <Link to={`/clients/${clientId}/plans/${planId}`}>Открыть</Link>
    </Button>
  );
};
