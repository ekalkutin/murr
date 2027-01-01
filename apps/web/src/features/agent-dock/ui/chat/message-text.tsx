import type React from 'react';

type Props = { text: string };

/** Paragraphs and **bold** are all the mock replies need. */
export const MessageText: React.FC<Props> = (props) => {
  const { text } = props;

  return (
    <div className='grid gap-3'>
      {text.split('\n\n').map((paragraph, index) => (
        <p key={index} className='whitespace-pre-wrap'>
          {paragraph.split('**').map((part, position) =>
            position % 2 ? (
              <strong key={position} className='font-semibold'>
                {part}
              </strong>
            ) : (
              part
            ),
          )}
        </p>
      ))}
    </div>
  );
};
