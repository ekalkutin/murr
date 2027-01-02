import { ImageUpIcon } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';

import {
  AvatarKind,
  type GeneratedAvatarDto,
  type UpdateAgentDto,
} from '@murr/contracts/server/agents';
import { Button } from '@murr/ui/primitives/button';
import { FieldError } from '@murr/ui/primitives/field';
import { ToggleGroup, ToggleGroupItem } from '@murr/ui/primitives/toggle-group';

import { useErrorText, type FormError } from '../../../shared/errors';
import { useMessages } from '../../../shared/i18n';
import { AgentAvatar, AvatarMotion } from '../../../shared/ui';
import { readAvatarImage } from '../lib/read-avatar-image';
import {
  AVATAR_COLORS,
  AVATAR_FACES,
  randomAvatar,
  type AvatarFace,
} from '../model/avatar-presets';

type Props = {
  value: UpdateAgentDto['avatar'];
  onChange: (avatar: UpdateAgentDto['avatar']) => void;
  error?: FormError;
};

const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif';

const faceId = ({ shape, expression }: AvatarFace) => `${shape}-${expression}`;

export const AvatarField: React.FC<Props> = (props) => {
  const { value, onChange, error } = props;
  const t = useMessages('agentForm');
  const errorText = useErrorText();
  const fileInput = useRef<HTMLInputElement>(null);
  const [isUnreadable, setIsUnreadable] = useState(false);
  const isGenerated = value.kind === AvatarKind.Generated;

  // Remembers the last generated avatar while an image takes its place.
  const [generated, setGenerated] = useState<GeneratedAvatarDto>(() =>
    isGenerated ? value : randomAvatar(),
  );
  if (isGenerated && value !== generated) {
    setGenerated(value);
    setIsUnreadable(false);
  }

  const draw = (changes: Partial<GeneratedAvatarDto>) =>
    onChange({ ...generated, ...changes });

  const upload = async (file: File) => {
    try {
      const image = await readAvatarImage(file);
      setIsUnreadable(false);
      onChange({ kind: AvatarKind.Image, image });
    } catch {
      setIsUnreadable(true);
    }
  };

  const shownError = isUnreadable
    ? { message: 'agents.avatarImageInvalid' }
    : error;

  return (
    <div className='grid gap-3'>
      <AgentAvatar
        avatar={value}
        motion={AvatarMotion.Always}
        followsPointer
        className='mb-1 size-15.5 justify-self-center md:size-18'
      />
      <ToggleGroup
        aria-label={t('color')}
        value={isGenerated ? [value.color] : []}
        onValueChange={([id]) => {
          const color = AVATAR_COLORS.find((option) => option.id === id);
          if (color) draw({ color: color.id });
        }}
        spacing={1}
        className='flex-wrap justify-center justify-self-center'
      >
        {AVATAR_COLORS.map(({ id, hex }) => (
          <ToggleGroupItem
            key={id}
            value={id}
            aria-label={t(`colors.${id}`)}
            className='group size-7 min-w-0 rounded-full p-0 hover:bg-accent aria-pressed:bg-transparent pointer-coarse:size-9'
          >
            <span
              style={{ background: hex }}
              className='size-4.5 rounded-full outline-offset-4 outline-ring group-aria-pressed:outline'
            />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ToggleGroup
        aria-label={t('face')}
        value={isGenerated ? [faceId(value)] : []}
        onValueChange={([id]) => {
          const face = AVATAR_FACES.find((option) => faceId(option) === id);
          if (face) draw(face);
        }}
        spacing={0.5}
        className='flex-wrap justify-center justify-self-center max-sm:pointer-fine:max-w-56 pointer-coarse:max-w-72'
      >
        {AVATAR_FACES.map((face, index) => (
          <ToggleGroupItem
            key={faceId(face)}
            value={faceId(face)}
            aria-label={t('faceOption', { number: index + 1 })}
            className='size-8.25 min-w-0 rounded-md border border-transparent p-0 hover:bg-accent aria-pressed:border-ring aria-pressed:bg-accent pointer-coarse:size-11'
          >
            <AgentAvatar
              avatar={{ ...generated, ...face }}
              className='size-6'
            />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Button
        variant='secondary'
        onClick={() => fileInput.current?.click()}
        className='justify-self-center'
      >
        <ImageUpIcon data-icon='inline-start' />
        {t(isGenerated ? 'uploadImage' : 'replaceImage')}
      </Button>
      <input
        ref={fileInput}
        type='file'
        accept={IMAGE_TYPES}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Otherwise choosing the same file again would change nothing.
          event.target.value = '';
          if (file) void upload(file);
        }}
      />
      {shownError && (
        <FieldError className='text-center'>{errorText(shownError)}</FieldError>
      )}
    </div>
  );
};
