import type React from 'react';

import {
  AvatarKind,
  type CreateAgentDto,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';
import { Button } from '@murr/ui/primitives/button';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  useCarousel,
} from '@murr/ui/primitives/carousel';

import { useMessages } from '../../../shared/i18n';
import { AgentAvatar } from '../../../shared/ui';
import { AGENT_TEMPLATES } from '../model/agent-templates';

type TemplateField = 'name' | 'description' | 'instructions' | 'avatar';
type Template = Pick<CreateAgentDto, TemplateField>;

type Props = {
  draft: Pick<UpdateAgentDto, TemplateField>;
  onSelect: (changes: Partial<Template>) => void;
};

const TITLE_ID = 'agent-templates-title';

const EdgeFades: React.FC = () => {
  const { canScrollNext, canScrollPrev } = useCarousel();
  const fade =
    'pointer-events-none absolute inset-y-0 w-12 from-background to-transparent transition-opacity duration-normal';

  return (
    <div aria-hidden>
      <div
        className={`left-0 bg-linear-to-r ${fade} ${canScrollPrev ? '' : 'opacity-0'}`}
      />
      <div
        className={`right-0 bg-linear-to-l ${fade} ${canScrollNext ? '' : 'opacity-0'}`}
      />
    </div>
  );
};

export const AgentTemplates: React.FC<Props> = (props) => {
  const { draft, onSelect } = props;
  const t = useMessages('agentForm');
  const templates = AGENT_TEMPLATES.map(({ id, avatar }) => ({
    id,
    avatar,
    name: t(`templateTexts.${id}.name`),
    description: t(`templateTexts.${id}.description`),
    instructions: t(`templateTexts.${id}.instructions`),
  }));

  /** Keeps what the user has typed or uploaded. */
  const select = ({ avatar, ...texts }: Template) => {
    const isReplaceable = (field: keyof typeof texts) =>
      draft[field].trim() === '' ||
      templates.some((template) => template[field] === draft[field]);

    onSelect({
      ...(draft.avatar.kind === AvatarKind.Generated && { avatar }),
      ...(isReplaceable('name') && { name: texts.name }),
      ...(isReplaceable('description') && { description: texts.description }),
      ...(isReplaceable('instructions') && {
        instructions: texts.instructions,
      }),
    });
  };

  return (
    <section aria-labelledby={TITLE_ID} className='min-w-0 px-4 pb-4 md:px-6'>
      <h2
        id={TITLE_ID}
        className='mb-2 text-[13px]/4.5 font-medium text-muted-foreground'
      >
        {t('templates')}
      </h2>
      <Carousel
        aria-labelledby={TITLE_ID}
        opts={{ align: 'start', dragFree: true, containScroll: 'trimSnaps' }}
        className='cursor-grab active:cursor-grabbing'
      >
        <CarouselContent className='-ml-3'>
          {templates.map(({ id, ...template }) => {
            const isSelected = draft.instructions === template.instructions;

            return (
              <CarouselItem key={id} className='basis-67 pl-3'>
                <Button
                  variant='ghost'
                  aria-pressed={isSelected}
                  onClick={() => select(template)}
                  className='h-28 w-full cursor-[inherit]! justify-start gap-4 rounded-control border-border p-4 text-start whitespace-normal hover:border-input hover:bg-accent aria-pressed:border-ring aria-pressed:bg-accent'
                >
                  <AgentAvatar avatar={template.avatar} className='size-10.5' />
                  <span className='grid min-w-0 gap-1'>
                    <strong className='text-base/5.5 font-medium'>
                      {template.name}
                    </strong>
                    <small className='text-sm/5 font-reading text-muted-foreground'>
                      {template.description}
                    </small>
                  </span>
                </Button>
              </CarouselItem>
            );
          })}
        </CarouselContent>
        <EdgeFades />
      </Carousel>
    </section>
  );
};
