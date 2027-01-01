import { clamp, PANEL_HEIGHT } from './dock-geometry';

export const SHELF_GAP = 8;

export type ShelfBox = { wanted: number; height: number };

type Member = { index: number; offset: number };
type Block = { top: number; height: number; members: Member[] };

/** Puts every card at its seat and moves neighbours apart where they meet. */
export const spreadShelf = (boxes: readonly ShelfBox[]): number[] => {
  const settle = (members: Member[], height: number): Block => {
    const wantedTops = members.map(({ index, offset }) => {
      const box = boxes[index]!;
      return box.wanted - box.height / 2 - offset;
    });
    const average =
      wantedTops.reduce((sum, top) => sum + top, 0) / members.length;
    return {
      top: clamp(average, 0, PANEL_HEIGHT - height),
      height,
      members,
    };
  };

  const blocks: Block[] = [];
  const order = boxes
    .map((box, index) => ({ ...box, index }))
    .sort((a, b) => a.wanted - b.wanted || a.index - b.index);

  for (const { index, height } of order) {
    let block = settle([{ index, offset: 0 }], height);
    let previous = blocks.at(-1);
    while (previous && previous.top + previous.height + SHELF_GAP > block.top) {
      blocks.pop();
      const shift = previous.height + SHELF_GAP;
      const pushed = block.members.map((member) => ({
        ...member,
        offset: member.offset + shift,
      }));
      block = settle([...previous.members, ...pushed], shift + block.height);
      previous = blocks.at(-1);
    }
    blocks.push(block);
  }

  const centers = boxes.map(() => 0);
  for (const { top, members } of blocks)
    for (const { index, offset } of members)
      centers[index] = top + offset + boxes[index]!.height / 2;
  return centers;
};
