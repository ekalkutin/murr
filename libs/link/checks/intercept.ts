import { PeerConnection, type DataChannel } from 'node-datachannel';

type Answer<T> = { message: T; body: Buffer };

const gathered = (peer: PeerConnection): Promise<string> =>
  new Promise((resolve) => {
    peer.onGatheringStateChange((state) => {
      if (state === 'complete') resolve(peer.localDescription()!.sdp);
    });
  });
const createPeer = (name: string) =>
  new PeerConnection(name, { iceServers: ['stun:198.51.100.1:3478'] });

/** Passes packets on both ways, as if neither side had anybody in between. */
const join = (one: DataChannel, other: DataChannel) => {
  for (const [from, to] of [
    [one, other],
    [other, one],
  ] as const) {
    const early: Buffer[] = [];
    from.onMessage((data) => {
      const packet = Buffer.from(data as unknown as Uint8Array);
      if (to.isOpen()) to.sendMessageBinary(packet);
      else early.push(packet);
    });
    to.onOpen(() =>
      early.splice(0).forEach((one) => to.sendMessageBinary(one)),
    );
  }
};

/**
 * A server that has been broken into: answers the device itself, calls the
 * machine itself and stands between them with keys of its own.
 */
export const intercept = async <T>(
  body: Buffer,
  ask: (body: Buffer) => Promise<Answer<T>>,
): Promise<Answer<T>> => {
  const offer = JSON.parse(body.toString()) as { sdp: string };
  const toMachine = createPeer('to-machine');
  const machineOffer = gathered(toMachine);
  const machineChannel = toMachine.createDataChannel('murr');
  const answered = await ask(
    Buffer.from(JSON.stringify({ ...offer, sdp: await machineOffer })),
  );
  const answer = JSON.parse(answered.body.toString()) as { sdp?: string };
  if (!answer.sdp) return answered;

  const toDevice = createPeer('to-device');
  const deviceAnswer = gathered(toDevice);
  toDevice.onDataChannel((channel) => {
    process.stderr.write('intercepted\n');
    join(channel, machineChannel);
  });
  toDevice.setRemoteDescription(offer.sdp, 'offer');
  toMachine.setRemoteDescription(answer.sdp, 'answer');
  const changed = { ...answer, sdp: await deviceAnswer };
  return {
    message: answered.message,
    body: Buffer.from(JSON.stringify(changed)),
  };
};
