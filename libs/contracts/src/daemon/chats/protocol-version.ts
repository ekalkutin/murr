/**
 * The version of everything in this folder. Raise it when a client or a daemon
 * of the previous version would misread the other side: a field is removed,
 * renamed, required in a command or means something else, a status gets a new
 * value, or a command the older side knows gets a new error code.
 *
 * Keep it when the older side copes on its own:
 * - a client ignores new fields and events it does not know, and gets an item of
 *   a new kind as `ChatItemKind.Unknown`;
 * - a daemon ignores new optional fields and rejects a new command with
 *   `INVALID_COMMAND`.
 */
export const CHATS_PROTOCOL_VERSION = 1;
