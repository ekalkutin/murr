import { InfoIcon, TriangleAlertIcon } from 'lucide-react';
import type React from 'react';

import {
  Alert,
  AlertAction,
  AlertDescription,
} from '@murr/ui/primitives/alert';

const ICONS = { default: InfoIcon, destructive: TriangleAlertIcon };

type Props = {
  variant?: keyof typeof ICONS;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

export const Notice: React.FC<Props> = (props) => {
  const { variant = 'default', action, className, children } = props;
  const Icon = ICONS[variant];

  return (
    <Alert variant={variant} data-variant={variant} className={className}>
      <Icon aria-hidden />
      <AlertDescription>{children}</AlertDescription>
      {action && <AlertAction>{action}</AlertAction>}
    </Alert>
  );
};
