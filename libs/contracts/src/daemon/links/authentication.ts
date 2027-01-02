import { z } from 'zod';

import { deviceIdSchema } from './signalling.ts';

/**
 * The version of signalling, packets and authentication. Chats have their own.
 * Raise it when an older side would misread the new one.
 */
export const LINK_PROTOCOL_VERSION = 1;

/** 32 random bytes, both sides choose their own. */
export const nonceSchema = z.base64().length(44);

/**
 * The first messages of a channel: challenge, device proof, machine proof. The
 * device goes first, so a stranger learns nothing from the machine.
 */
export const linkChallengeSchema = z.object({
  protocolVersion: z.int(),
  nonce: nonceSchema,
});

export const deviceProofSchema = z.object({
  deviceId: deviceIdSchema,
  nonce: nonceSchema,
  signature: z.base64(),
});

export const machineProofSchema = z.object({ signature: z.base64() });

export const LinkRole = { Machine: 'machine', Device: 'device' } as const;
export type LinkRole = (typeof LinkRole)[keyof typeof LinkRole];

export type LinkTranscript = Readonly<{
  sessionId: string;
  machineId: string;
  machinePublicKey: string;
  deviceId: string;
  machineNonce: string;
  deviceNonce: string;
  /**
   * What is unique to this channel and both its ends see for themselves. For
   * WebRTC the fingerprints of both DTLS certificates.
   */
  channelBinding: string;
}>;

/** What a side signs. The role keeps a signature from being sent back. */
export const linkProofText = (
  role: LinkRole,
  transcript: LinkTranscript,
): string =>
  JSON.stringify([
    'murr:link',
    LINK_PROTOCOL_VERSION,
    role,
    transcript.sessionId,
    transcript.machineId,
    transcript.machinePublicKey,
    transcript.deviceId,
    transcript.machineNonce,
    transcript.deviceNonce,
    transcript.channelBinding,
  ]);
