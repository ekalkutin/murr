import React from 'react';
import { Link } from 'react-router';

import {
  MachineStatus,
  RuntimeKind,
  RuntimeStatus,
  type MachineDto,
} from '@murr/contracts/server/machines';
import { Button } from '@murr/ui/primitives/button';
import { Field, FieldDescription, FieldError } from '@murr/ui/primitives/field';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@murr/ui/primitives/select';

import { Routes, RUNTIME_NAMES } from '../../../shared/config';
import { useErrorText, type FormError } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { RuntimeLogo } from '../../../shared/ui';
import { findRuntime } from '../model/usable-runtimes';

type Props = {
  ref?: React.Ref<HTMLButtonElement>;
  machines: MachineDto[];
  value: string | null;
  onChange: (runtimeId: string) => void;
  error?: FormError;
};

const ERROR_ID = 'agent-runtime-error';
const PERMISSIONS_ID = 'agent-runtime-permissions';

/** The settings of each CLI are its own, and Murr does not override them. */
const PERMISSIONS = {
  [RuntimeKind.ClaudeCode]: 'claudePermissions',
  [RuntimeKind.Codex]: 'codexPermissions',
} as const satisfies Record<RuntimeKind, string>;

const PROBLEMS = {
  [RuntimeStatus.Outdated]: 'runtimeOutdated',
  [RuntimeStatus.SignedOut]: 'runtimeSignedOut',
  [RuntimeStatus.Failed]: 'runtimeFailed',
  [RuntimeStatus.Ready]: undefined,
  [RuntimeStatus.NotInstalled]: 'runtimeNotInstalled',
} as const satisfies Record<RuntimeStatus, string | undefined>;

export const RuntimeField: React.FC<Props> = (props) => {
  const { ref, machines, value, onChange, error } = props;
  const t = useMessages('agentForm');
  const errorText = useErrorText();
  const selected = findRuntime(machines, value);

  if (machines.length === 0)
    return (
      <Field data-invalid={!!error}>
        <div className='murr-field flex min-h-11 items-center justify-between gap-2 rounded-md border py-1.5 text-[13px] text-muted-foreground'>
          {t('noRuntimes')}
          <Button
            variant='secondary'
            size='sm'
            nativeButton={false}
            render={<Link to={Routes.Machines} />}
          >
            {t('openMachines')}
          </Button>
        </div>
        {error && <FieldError>{errorText(error)}</FieldError>}
      </Field>
    );

  return (
    <Field data-invalid={!!error}>
      <Select
        value={selected ? value : null}
        onValueChange={(id) => id && onChange(id)}
      >
        <SelectTrigger
          ref={ref}
          aria-label={t('runtime')}
          aria-invalid={!!error}
          aria-describedby={error ? ERROR_ID : selected && PERMISSIONS_ID}
          className='murr-field w-full gap-2 data-[size=default]:h-11'
        >
          <span className='text-[13px] text-description'>{t('runtime')}</span>
          <SelectValue className='min-w-0 justify-end'>
            {selected ? (
              <React.Fragment>
                <RuntimeLogo kind={selected.runtime.kind} />
                <span className='truncate'>
                  {RUNTIME_NAMES[selected.runtime.kind]}
                  <span className='text-muted-foreground'>
                    {` · ${selected.machine.name}`}
                  </span>
                </span>
              </React.Fragment>
            ) : (
              t('chooseRuntime')
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {machines.map(({ id, name, status, runtimes }) => (
            <SelectGroup key={id}>
              <SelectLabel>
                {status === MachineStatus.Online
                  ? name
                  : t('offline', { name })}
              </SelectLabel>
              {runtimes.map((runtime) => {
                const problem = PROBLEMS[runtime.status];

                return (
                  <SelectItem key={runtime.id} value={runtime.id}>
                    <RuntimeLogo kind={runtime.kind} />
                    {RUNTIME_NAMES[runtime.kind]}
                    {problem && (
                      <span className='text-warning-text'>{t(problem)}</span>
                    )}
                  </SelectItem>
                );
              })}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      {error && <FieldError id={ERROR_ID}>{errorText(error)}</FieldError>}
      {selected && (
        <FieldDescription id={PERMISSIONS_ID}>
          {t(PERMISSIONS[selected.runtime.kind])}
        </FieldDescription>
      )}
    </Field>
  );
};
