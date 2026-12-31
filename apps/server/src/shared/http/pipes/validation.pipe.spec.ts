import { expect, it } from 'vitest';
import { z } from 'zod';

import { ValidationPipe } from './validation.pipe.js';

const schema = z.object({
  name: z.string().min(2, 'name.tooShort').regex(/^\w+$/, 'name.invalid'),
  tags: z.array(z.object({ title: z.string().min(1, 'tag.required') })),
});

it('maps every invalid field to its first error', async () => {
  const value = { name: '', tags: [{ title: 'ok' }, { title: '' }] };

  await expect(
    new ValidationPipe().transform(value, { type: 'body', schema }),
  ).rejects.toMatchObject({
    code: 'VALIDATION_FAILED',
    fields: { name: 'name.tooShort', 'tags.1.title': 'tag.required' },
  });
});
