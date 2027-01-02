export {
  admitDevice,
  deviceIdOf,
  proveDevice,
  VerificationFailed,
  type MachineIdentity,
  type DeviceIdentity,
} from './authentication.ts';
export { fromBase64, toBase64 } from './base64.ts';
export {
  dtlsBinding,
  fingerprintOf,
  normalizeFingerprint,
} from './dtls-binding.ts';
export { MessageStream } from './message-stream.ts';
export type { PacketChannel, PacketListener } from './packet-channel.ts';
