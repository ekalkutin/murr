import {
  deviceProofSchema,
  LINK_PROTOCOL_VERSION,
  linkChallengeSchema,
  LinkCloseReason,
  linkProofText,
  LinkRole,
  machineProofSchema,
  type LinkTranscript,
} from '@murr/contracts/daemon/links';

import { fromBase64, toBase64, type Bytes } from './base64.ts';
import type { MessageStream } from './message-stream.ts';

const MACHINE_ALGORITHM = { name: 'Ed25519' };
const DEVICE_ALGORITHM = {
  name: 'ECDSA',
  namedCurve: 'P-256',
  hash: 'SHA-256',
};

/** The other side is not who it has to be, or it has broken the protocol. */
export class VerificationFailed extends Error {}

/** Returns a signature in Base64. */
type Sign = (text: string) => Promise<string> | string;

export type MachineIdentity = Readonly<{
  id: string;
  /** SPKI DER in Base64. */
  publicKey: string;
}>;

export type DeviceIdentity = Readonly<{ id: string; sign: Sign }>;

/** What both sides know before the first message. */
type Channel = Readonly<{
  sessionId: string;
  machine: MachineIdentity;
  /** See `LinkTranscript`. Each side has to find it out on its own. */
  channelBinding: string;
}>;

const createNonce = (): string =>
  toBase64(crypto.getRandomValues(new Uint8Array(32)));

const encode = (text: string): Bytes => new TextEncoder().encode(text);

/** Ed25519 came to browsers late: Chrome has had it since version 137. */
export const canVerifyMachine = (): Promise<boolean> =>
  crypto.subtle.generateKey(MACHINE_ALGORITHM, false, ['sign', 'verify']).then(
    () => true,
    () => false,
  );

const isSigned = async (
  algorithm: typeof MACHINE_ALGORITHM | typeof DEVICE_ALGORITHM,
  publicKey: string,
  text: string,
  signature: string,
): Promise<boolean> => {
  const key = await crypto.subtle.importKey(
    'spki',
    fromBase64(publicKey),
    algorithm,
    false,
    ['verify'],
  );
  return crypto.subtle.verify(
    algorithm,
    key,
    fromBase64(signature),
    encode(text),
  );
};

/** The id is made from the key, so nobody can take the id of another device. */
export const deviceIdOf = async (publicKey: string): Promise<string> => {
  const hash = await crypto.subtle.digest('SHA-256', fromBase64(publicKey));
  return toBase64(new Uint8Array(hash))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
};

/** Of the device. Resolves once the machine has proved who it is. */
export const proveDevice = async (
  stream: MessageStream,
  device: DeviceIdentity,
  { sessionId, machine, channelBinding }: Channel,
): Promise<void> => {
  const challenge = linkChallengeSchema.safeParse(await stream.next());
  if (challenge.data?.protocolVersion !== LINK_PROTOCOL_VERSION)
    throw new VerificationFailed('The challenge cannot be read');

  const transcript: LinkTranscript = {
    sessionId,
    machineId: machine.id,
    machinePublicKey: machine.publicKey,
    deviceId: device.id,
    machineNonce: challenge.data.nonce,
    deviceNonce: createNonce(),
    channelBinding,
  };
  stream.send({
    deviceId: device.id,
    nonce: transcript.deviceNonce,
    signature: await device.sign(linkProofText(LinkRole.Device, transcript)),
  });

  const proof = machineProofSchema.safeParse(await stream.next());
  const isMachine =
    proof.success &&
    (await isSigned(
      MACHINE_ALGORITHM,
      machine.publicKey,
      linkProofText(LinkRole.Machine, transcript),
      proof.data.signature,
    ));
  if (!isMachine)
    throw new VerificationFailed('The machine has not proved who it is');
};

/**
 * Of the machine. Resolves with the id of the device. Until then the other side
 * gets nothing but a random number, a wrong one not even the reason.
 */
export const admitDevice = async (
  stream: MessageStream,
  sign: Sign,
  /** The key of an allowed device, or `null`. */
  findKey: (deviceId: string) => string | null,
  { sessionId, machine, channelBinding }: Channel,
): Promise<string> => {
  const machineNonce = createNonce();
  stream.send({ protocolVersion: LINK_PROTOCOL_VERSION, nonce: machineNonce });

  const proof = deviceProofSchema.safeParse(await stream.next());
  const publicKey = proof.success ? findKey(proof.data.deviceId) : null;
  if (!proof.success || !publicKey) return refuse(stream);

  const { deviceId, nonce, signature } = proof.data;
  const transcript: LinkTranscript = {
    sessionId,
    machineId: machine.id,
    machinePublicKey: machine.publicKey,
    deviceId,
    machineNonce,
    deviceNonce: nonce,
    channelBinding,
  };
  const isDevice = await isSigned(
    DEVICE_ALGORITHM,
    publicKey,
    linkProofText(LinkRole.Device, transcript),
    signature,
  );
  // It may have been revoked while its signature was being checked.
  if (!isDevice || !findKey(deviceId)) return refuse(stream);

  stream.send({
    signature: await sign(linkProofText(LinkRole.Machine, transcript)),
  });
  return deviceId;
};

const refuse = (stream: MessageStream): never => {
  stream.close(LinkCloseReason.DeviceRefused);
  throw new VerificationFailed('The device has not proved who it is');
};
