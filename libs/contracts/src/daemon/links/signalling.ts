import { z } from 'zod';

import { LinkLimits } from './limits.ts';

/** SHA-256 of the public key of the device, in Base64 for URLs. */
export const deviceIdSchema = z.string().regex(/^[\w-]{43}$/);

const sdpSchema = z.string().min(1).max(LinkLimits.sdpLength);

/** The server passes offers and answers on and does not look inside `sdp`. */
export const linkOfferSchema = z.object({
  /** `LINK_PROTOCOL_VERSION`. The machine reads it first and refuses others. */
  protocolVersion: z.int(),
  sessionId: z.uuid(),
  deviceId: deviceIdSchema,
  sdp: sdpSchema,
});
export type LinkOfferDto = z.infer<typeof linkOfferSchema>;

export const LinkRefusal = {
  /** It has to be authorized again: the list of the machine does not have it. */
  DeviceUnknown: 'device-unknown',
  ProtocolUnsupported: 'protocol-unsupported',
  TooManyLinks: 'too-many-links',
  /** The machine cannot use WebRTC, its log has the reason. */
  Unavailable: 'unavailable',
  OfferInvalid: 'offer-invalid',
} as const;
export type LinkRefusal = (typeof LinkRefusal)[keyof typeof LinkRefusal];

/** How a NAT picks external ports. */
export const PortMapping = {
  Stable: 'stable',
  /** Another port for every address, so a direct path is unlikely. */
  PerAddress: 'per-address',
  Unknown: 'unknown',
} as const;
export type PortMapping = (typeof PortMapping)[keyof typeof PortMapping];

/** Explains to the user why there is no direct path. */
export const machineNetworkSchema = z.object({
  hasExternalAddress: z.boolean(),
  portMapping: z.enum(PortMapping),
  /** It has no NAT, so only a firewall can be in the way. */
  isPublic: z.boolean(),
  /** The only UDP port it uses, or `null` if it takes any. */
  udpPort: z.int().min(1).max(65_535).nullable(),
});
export type MachineNetworkDto = z.infer<typeof machineNetworkSchema>;

export const linkAnswerSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('accepted'),
    sdp: sdpSchema,
    network: machineNetworkSchema,
  }),
  z.object({
    status: z.literal('refused'),
    reason: z.enum(LinkRefusal),
    /** `LINK_PROTOCOL_VERSION` of the machine. */
    protocolVersion: z.int(),
  }),
]);
export type LinkAnswerDto = z.infer<typeof linkAnswerSchema>;
