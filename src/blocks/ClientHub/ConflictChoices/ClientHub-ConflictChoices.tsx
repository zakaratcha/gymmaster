import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './ClientHub-ConflictChoices.scss';

const cnClientHubConflictChoices = cn('ClientHub', 'ConflictChoices');

type ClientHubConflictChoicesProps = {
  readonly children: ReactNode;
};

export const ClientHubConflictChoices: FC<ClientHubConflictChoicesProps> = ({ children }) => {
  return <div className={cnClientHubConflictChoices()}>{children}</div>;
};
