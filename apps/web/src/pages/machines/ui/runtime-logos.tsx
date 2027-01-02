import type React from 'react';

import {
  RuntimeStatus,
  type RuntimeDto,
} from '@murr/contracts/server/machines';

import { RUNTIME_NAMES } from '../../../shared/config';
import { useMessages } from '../../../shared/i18n';
import { RuntimeLogo } from '../../../shared/ui';
import { runtimeState } from '../lib/runtime-state';

type Props = {
  runtimes: RuntimeDto[];
  isKnown: boolean;
};

/** Sums up the installed runtimes of a collapsed machine. */
export const RuntimeLogos: React.FC<Props> = (props) => {
  const { runtimes, isKnown } = props;
  const t = useMessages('machinesPage');
  const installed = runtimes.filter(
    ({ status }) => status !== RuntimeStatus.NotInstalled,
  );

  return (
    <div className={`flex gap-2.5 pe-1.5 ${isKnown ? '' : 'opacity-50'}`}>
      {installed.map((runtime) => {
        const name = RUNTIME_NAMES[runtime.kind];
        const { text, needsAttention } = runtimeState(runtime);

        return (
          <span
            key={runtime.id}
            role='img'
            aria-label={isKnown && text ? `${name}: ${t(text)}` : name}
            className='relative [&>svg]:size-4.5'
          >
            <RuntimeLogo kind={runtime.kind} />
            {isKnown && needsAttention && (
              <span className='absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-background bg-warning' />
            )}
          </span>
        );
      })}
    </div>
  );
};
