import type React from 'react';
import { useEffect, useState } from 'react';

import { useMessages } from '../../../shared/i18n';
import { REDUCED_MOTION, useMediaQuery } from '../../../shared/lib';
import { AvatarMood } from '../../../shared/ui';
import { ChatSection, ListedStatus } from '../model/all-chats';
import type { ChatAgent } from '../model/chats-source';

import { AllChatsRow } from './all-chats-row';
import { AllChatsSectionTitle } from './all-chats-section-title';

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
  'sampleHiring',
  'samplePapers',
  'sampleCall',
  'sampleVenues',
  'sampleArticle',
  'sampleContacts',
] as const;

/** From top to bottom. A sample goes the other way, from waiting to an answer. */
const SECTIONS = [
  ChatSection.NeedsYou,
  ChatSection.Working,
  ChatSection.Waiting,
];
/** By age, the newest first. The last one fades out in its place. */
const STAGES = [
  { status: ListedStatus.NotStarted, mood: AvatarMood.Waiting, row: 2 },
  { status: ListedStatus.Working, mood: AvatarMood.Working, row: 1 },
  { status: ListedStatus.Answered, mood: AvatarMood.Responded, row: 0 },
  { status: ListedStatus.Answered, mood: AvatarMood.Responded, row: 0 },
];
const FULL_BOARD_STEP = 2;
const STEP_MS = 2400;
const SECTION_HEIGHT_REM = 5;
const TITLE_HEIGHT_REM = 1.875;

/** Shows how chats move through the list while there are none. */
export const AllChatsSampleBoard: React.FC<{ agents: ChatAgent[] }> = (
  props,
) => {
  const { agents } = props;
  const t = useMessages('chats');
  const isStill = useMediaQuery(REDUCED_MOTION);
  const [step, setStep] = useState(FULL_BOARD_STEP);

  useEffect(() => {
    if (isStill) return;
    const timer = setInterval(() => setStep((value) => value + 1), STEP_MS);
    return () => clearInterval(timer);
  }, [isStill]);

  return (
    <div
      aria-hidden
      inert
      className='relative mt-2 mb-auto mask-radial-from-45% mask-radial-to-100% opacity-60 select-none'
    >
      {SECTIONS.map((section) => (
        <div key={section} style={{ height: `${SECTION_HEIGHT_REM}rem` }}>
          <AllChatsSectionTitle section={section} count={1} />
        </div>
      ))}
      {STAGES.map(({ status, mood, row }, age) => ({
        status,
        mood,
        row,
        index: step - age,
        isLeaving: age === STAGES.length - 1,
      }))
        .filter(({ index }) => index >= 0)
        .map(({ status, mood, row, index, isLeaving }) => (
          <div
            key={index}
            className={`absolute inset-x-0 top-0 transition-[translate,opacity] duration-700 ease-out motion-reduce:transition-none ${isLeaving ? 'opacity-0' : ''}`}
            style={{
              translate: `0 ${row * SECTION_HEIGHT_REM + TITLE_HEIGHT_REM}rem`,
            }}
          >
            <div className='animate-chat-entry motion-reduce:animate-none'>
              <AllChatsRow
                title={t(SAMPLES[index % SAMPLES.length]!)}
                agent={agents[index % agents.length]!}
                status={status}
                mood={mood}
              />
            </div>
          </div>
        ))}
    </div>
  );
};
