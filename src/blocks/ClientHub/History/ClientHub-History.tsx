import { type FC } from 'react';
import { cn } from '@bem-react/classname';
import { Link } from 'react-router-dom';

import { Button } from '../../Button/Button';
import { ClientHubSection } from '../Section/ClientHub-Section';

const cnClientHub = cn('ClientHub');

type ClientHubHistoryProps = {
  readonly clientId: string;
  onOpen(): void;
};

export const ClientHubHistory: FC<ClientHubHistoryProps> = ({ clientId, onOpen }) => {
  return (
    <ClientHubSection className={cnClientHub('History')} title='История' type='history'>
      <Button onClick={onOpen} type='button'>
        История упражнения…
      </Button>
      <Button asChild>
        <Link to={`/clients/${encodeURIComponent(clientId)}/workouts`}>Последние тренировки</Link>
      </Button>
    </ClientHubSection>
  );
};
