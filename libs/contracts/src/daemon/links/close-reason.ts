/** Why a side has closed the channel. A newer side may send other reasons. */
export const LinkCloseReason = {
  Done: 'done',
  /** The machine does not accept this device, or not any more. */
  DeviceRefused: 'device-refused',
  /** The machine works, but cannot open its chats. */
  ChatsUnavailable: 'chats-unavailable',
  /** A message is too large, damaged, or there are too many of them. */
  ProtocolViolated: 'protocol-violated',
  /** The other side reads too slowly. */
  Overflowed: 'overflowed',
  /** Nothing has come for too long. Never sent, each side finds it out itself. */
  Silent: 'silent',
  /** The transport has closed without a reason. Never sent. */
  Lost: 'lost',
} as const;
export type LinkCloseReason =
  (typeof LinkCloseReason)[keyof typeof LinkCloseReason];
