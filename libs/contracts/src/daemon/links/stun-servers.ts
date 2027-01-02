/**
 * They tell each side its external address and see nothing else. Several,
 * because some networks block some of them.
 */
export const STUN_SERVERS = [
  'stun.netbird.io:443',
  'stun.freeswitch.org:3478',
  'stun.sipnet.net:3478',
  'stun.l.google.com:19302',
] as const;
