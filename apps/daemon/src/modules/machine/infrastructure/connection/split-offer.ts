import type { OfferAgentsDto } from '@murr/contracts/server/machines';

/** Столько сервер принимает в одном сообщении, большее обрывает соединение. */
const MESSAGE_MAX_BYTES = 1024 * 1024;
const PART_MAX_BYTES = 500 * 1024;

type SplitOffer = Readonly<{
  parts: OfferAgentsDto[];
  /** Не поместятся в сообщение даже поодиночке. */
  oversized: OfferAgentsDto['agents'];
}>;

export const splitOffer = ({
  accountId,
  agents,
}: OfferAgentsDto): SplitOffer => {
  const parts: OfferAgentsDto[] = [];
  const oversized: OfferAgentsDto['agents'] = [];
  let partBytes = Infinity;
  for (const agent of agents) {
    const bytes = Buffer.byteLength(JSON.stringify(agent));
    if (bytes > MESSAGE_MAX_BYTES - 1024) {
      oversized.push(agent);
      continue;
    }
    if (partBytes + bytes > PART_MAX_BYTES) {
      parts.push({ accountId, agents: [] });
      partBytes = 0;
    }
    parts.at(-1)!.agents.push(agent);
    partBytes += bytes;
  }
  return { parts, oversized };
};
