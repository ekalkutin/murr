import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';

import { MurrLogo, NightScene } from '@murr/ui/brand';
import { LoadingButton } from '@murr/ui/components/loading-button';
import { ThemeToggle } from '@murr/ui/components/theme-toggle';
import { Button } from '@murr/ui/primitives/button';
import { Input } from '@murr/ui/primitives/input';

const fieldStyle =
  'h-13 rounded-xl bg-control px-4 md:text-base dark:bg-control hover:not-focus:border-ring/80 caret-ring focus-visible:ring-1 focus-visible:ring-ring';

export const LoginPage = () => {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const [status, setStatus] = useState<'idle' | 'work' | 'done'>('idle');
  const pending = status === 'work';
  const pose = pending ? 'work' : focused || visible ? 'password' : status;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setVisible(false);
    setFocused(false);
    setStatus('work');
    await new Promise(resolve => setTimeout(resolve, 850));
    setStatus('done');
  }

  return (
    <main className='grid min-h-svh min-[781px]:h-dvh grid-rows-[min(32svh,70vw)_1fr] min-[781px]:grid-cols-[minmax(0,1fr)_minmax(420px,49%)] min-[781px]:grid-rows-1 [@media(max-width:780px)_and_(max-height:660px)]:grid-rows-[0_1fr]'>
      <section className='row-start-2 grid min-w-0 grid-rows-[auto_1fr] px-[clamp(24px,5vw,110px)] py-6 min-[781px]:col-start-2 min-[781px]:row-start-1 min-[781px]:overflow-y-auto'>
        <header className='mx-auto flex w-full max-w-[480px] items-center justify-between'>
          <MurrLogo width={90} />
          <ThemeToggle />
        </header>
        <div className='mx-auto flex w-full max-w-[480px] flex-col justify-center pt-6 pb-10 min-[781px]:pb-[min(10svh,86px)]'>
          <h1 className='min-w-0 text-[clamp(2rem,3.8vw,3.5rem)] leading-[1.07] font-semibold tracking-[-0.04em] wrap-break-word'>
            Вход
          </h1>
          <p className='mt-4 text-[15px] leading-[22px] text-description'>
            Введите почту и пароль от аккаунта Murr.
          </p>
          <form
            className='relative mt-8 grid gap-3'
            onSubmit={submit}
            onChange={() => setStatus('idle')}
          >
            <div>
              <label
                htmlFor='email'
                className='text-sm font-medium text-description'
              >
                Электронная почта
              </label>
              <div className='relative mt-2'>
                <Input
                  className={fieldStyle}
                  type='email'
                  id='email'
                  name='email'
                  autoComplete='username'
                  required
                  disabled={pending}
                />
              </div>
            </div>
            <div>
              <label
                htmlFor='password'
                className='text-sm font-medium text-description'
              >
                Пароль
              </label>
              <div className='relative mt-2'>
                <Input
                  className={fieldStyle + ' pr-13'}
                  id='password'
                  name='password'
                  type={visible ? 'text' : 'password'}
                  autoComplete='current-password'
                  required
                  disabled={pending}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                />
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  className='absolute inset-y-0 right-1 my-auto size-11 transition-colors cursor-pointer text-muted-foreground hover:text-primary'
                  aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
                  disabled={pending}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? (
                    <EyeOff className='size-4' />
                  ) : (
                    <Eye className='size-4' />
                  )}
                </Button>
              </div>
            </div>
            <LoadingButton
              type='submit'
              loading={pending}
              className='mt-1 h-10 justify-self-end gap-2 rounded-full px-4 text-[15px] transition-colors cursor-pointer active:bg-primary/70 disabled:cursor-not-allowed focus-visible:ring-0'
            >
              {pending ? 'Входим…' : 'Войти'}
              {!pending && <ArrowRight aria-hidden className='size-4' />}
            </LoadingButton>
            <p
              role='status'
              className='absolute top-full mt-4 w-full text-center text-sm text-muted-foreground'
            >
              {status === 'done' && 'Демо-режим. Вход пока не подключён.'}
            </p>
          </form>
        </div>
      </section>
      <NightScene
        className='col-start-1 row-start-1 isolate after:pointer-events-none after:absolute after:inset-0 after:bg-(--murr-ink) after:opacity-[0.34] [@media(max-width:780px)_and_(max-height:660px)]:invisible'
        pose={pose}
      />
    </main>
  );
};
