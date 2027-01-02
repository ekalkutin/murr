import type React from 'react';
import { useEffect, useState } from 'react';

import { useMessages } from '../../../shared/i18n';
import {
  REDUCED_MOTION,
  useMediaQuery,
  useWindowActivity,
  WindowActivity,
} from '../../../shared/lib';
import { AvatarMood } from '../../../shared/ui';
import { ChatSection, ListedStatus } from '../model/all-chats';
import type { ChatAgent } from '../model/chats-source';

import { AllChatsRow } from './all-chats-row';
import { AllChatsSectionTitle } from './all-chats-section-title';
import { SwapLabel } from './swap-label';

export const AllChatsPitch: React.FC = () => {
  const t = useMessages('chats');

  return (
    <div className='mt-auto flex flex-col items-center gap-3 px-2 pt-6 pb-6 text-center'>
      <h2 className='text-[28px]/8.5 font-semibold text-balance'>
        <span className='block text-muted-foreground'>{t('pitchLead')}</span>
        {t('pitchTitle')}{' '}
        <span className='text-chat-accent-text'>{t('pitchAnswer')}</span>
      </h2>
      <p className='text-[15px]/5.5 text-muted-foreground'>
        <span className='block'>{t('pitchTogether')}</span>
        <span className='block'>{t('pitchWaits')}</span>
      </p>
    </div>
  );
};

const SAMPLES = [
  { title: 'sampleHiring', progress: 'sampleHiringProgress' },
  { title: 'samplePapers', progress: 'samplePapersProgress' },
  { title: 'sampleCall', progress: 'sampleCallProgress' },
  { title: 'sampleVenues', progress: 'sampleVenuesProgress' },
  { title: 'sampleArticle', progress: 'sampleArticleProgress' },
  { title: 'sampleContacts', progress: 'sampleContactsProgress' },
] as const;

/** From top to bottom. A sample goes the other way, from waiting to an answer. */
const SECTIONS = [
  ChatSection.NeedsYou,
  ChatSection.Working,
  ChatSection.Waiting,
];
/** By age, the newest first. An older one gives its place away. */
const STAGES = [
  { status: ListedStatus.NotStarted, mood: AvatarMood.Waiting, row: 2 },
  { status: ListedStatus.Working, mood: AvatarMood.Working, row: 1 },
  { status: ListedStatus.Answered, mood: AvatarMood.Responded, row: 0 },
];
const FULL_BOARD_STEP = STAGES.length - 1;
const STEP_MS = 2400;

/** Shows how chats move through the list while there are none. */
export const AllChatsSampleBoard: React.FC<{ agents: ChatAgent[] }> = (
  props,
) => {
  const { agents } = props;
  const t = useMessages('chats');
  const isStill = useMediaQuery(REDUCED_MOTION);
  const isResting = useWindowActivity() === WindowActivity.Resting;
  const isPlaying = !isStill && !isResting;
  const [step, setStep] = useState(FULL_BOARD_STEP);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => setStep((value) => value + 1), STEP_MS);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const statusText = (
    status: ListedStatus,
    { progress }: (typeof SAMPLES)[number],
  ) => {
    switch (status) {
      case ListedStatus.NotStarted:
        return t('sampleQueued');
      case ListedStatus.Working:
        return t(progress);
      default:
        return t('statusAnswered');
    }
  };

  return (
    <div
      aria-hidden
      inert
      className='relative mt-4 mb-auto mask-radial-[80%_100%] mask-radial-from-45% mask-radial-to-100% mask-radial-at-[50%_45%] pb-8 opacity-60 select-none [--chat-accent-text:var(--chat-accent)] [--row:--spacing(9)] [--section:calc(--spacing(11)+var(--row))] pointer-coarse:[--row:--spacing(11)]'
    >
      {SECTIONS.map((section) => (
        <div key={section} className='h-(--section)'>
          <AllChatsSectionTitle section={section} count={1} />
        </div>
      ))}
      {STAGES.map(({ status, mood, row }, age) => {
        const index = step - age;
        const sample = SAMPLES[index % SAMPLES.length]!;

        return (
          <div
            key={index}
            className='absolute inset-x-0 top-7.5 text-muted-foreground transition-[translate] duration-760 ease-wheel'
            style={{ translate: `0 calc(${row} * var(--section))` }}
          >
            <div className='animate-chat-sample-entry'>
              <AllChatsRow
                title={t(sample.title)}
                agent={agents[index % agents.length]!}
                status={status}
                mood={mood}
                statusText={<SwapLabel text={statusText(status, sample)} />}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
