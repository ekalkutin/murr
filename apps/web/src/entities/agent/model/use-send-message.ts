import { nanoid } from '@reduxjs/toolkit';
import { useDispatch } from 'react-redux';

import { agentsSlice } from './agents-slice';
import { mockReplies, mockScreenReply } from './mock-agents';

const THINKING_MS = 1400;
const WORD_MS = 45;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const { messageSent, replyUpdated, replyFinished } = agentsSlice.actions;

let nextReply = 0;

/** Plays a canned reply until the server can run agents. */
export const useSendMessage = () => {
  const dispatch = useDispatch();

  return async (
    agentId: string,
    threadId: string,
    text: string,
    image?: string,
  ) => {
    const thread = { agentId, threadId };
    dispatch(messageSent({ ...thread, id: nanoid(), text, image }));
    await wait(THINKING_MS);

    const id = nanoid();
    const reply = image
      ? mockScreenReply
      : (mockReplies[nextReply++ % mockReplies.length] ?? '');
    for (const word of reply.matchAll(/\S+\s*/g)) {
      const end = word.index + word[0].length;
      dispatch(replyUpdated({ ...thread, id, text: reply.slice(0, end) }));
      await wait(WORD_MS);
    }
    dispatch(replyFinished({ ...thread, messageId: id }));
  };
};
