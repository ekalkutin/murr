export const LinksErrorCode = {
  DeviceKeyInvalid: 'DEVICE_KEY_INVALID',
  /** For good, the device needs a new key. */
  DeviceRevoked: 'DEVICE_REVOKED',
  /** The server does not know the device of this session, it has to be authorized again. */
  DeviceNotFound: 'DEVICE_NOT_FOUND',
  /** It is online, but has not answered. An older daemon never does. */
  MachineNotAnswering: 'MACHINE_NOT_ANSWERING',
  TooManyOffers: 'TOO_MANY_OFFERS',
  TooManyDevices: 'TOO_MANY_DEVICES',
} as const;
export type LinksErrorCode =
  (typeof LinksErrorCode)[keyof typeof LinksErrorCode];
