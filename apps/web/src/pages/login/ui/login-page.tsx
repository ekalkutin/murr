import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';

import { MurrLogo, NightScene } from '@murr/ui/brand';
import { LoadingButton } from '@murr/ui/components/loading-button';
import { ThemeToggle } from '@murr/ui/components/theme-toggle';
import { Button } from '@murr/ui/primitives/button';
import { Input } from '@murr/ui/primitives/input';

const fieldStyle = 'h-12 rounded-xl px-3 dark:bg-input/30';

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
    <main className='grid min-h-svh grid-rows-[min(28svh,65vw)_1fr] p-3 md:p-6 md:grid-cols-[1fr_minmax(400px,48%)] md:grid-rows-1'>
      <section className='row-start-2 grid grid-rows-[auto_1fr] px-3 pt-5 md:col-start-2 md:row-start-1 md:px-[clamp(1.5rem,4vw,7rem)] md:py-3'>
        <header className='flex items-center justify-between'>
          <MurrLogo width={108} />
          <ThemeToggle />
        </header>
        <div className='mx-auto flex w-full max-w-sm flex-col justify-center pt-6 pb-14 md:pb-[max(3.5rem,10svh)]'>
          <h1 className='text-[clamp(2rem,3.8vw,3.25rem)] leading-[1.07] font-semibold tracking-tight'>
            Вход
          </h1>
          <p className='mt-2 text-base text-muted-foreground'>
            Введите почту и пароль от аккаунта Murr.
          </p>
          <form
            className='relative mt-6 grid gap-4'
            onSubmit={submit}
            onChange={() => setStatus('idle')}
          >
            <div>
              <label htmlFor='email' className='text-sm font-semibold'>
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
              <label htmlFor='password' className='text-sm font-semibold'>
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
                  className='absolute top-1/2 right-1.5 size-10 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-primary'
                  aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
                  disabled={pending}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? (
                    <EyeOff className='size-5' />
                  ) : (
                    <Eye className='size-5' />
                  )}
                </Button>
              </div>
            </div>
            <LoadingButton
              type='submit'
              loading={pending}
              className='mt-2 h-12 cursor-pointer rounded-xl text-base'
            >
              {pending ? 'Входим…' : 'Войти'}
              {!pending && <ArrowRight aria-hidden className='size-5' />}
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
        className='col-start-1 row-start-1 rounded-[22px]'
        pose={pose}
      />
    </main>
  );
};
