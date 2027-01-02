const FINGERPRINT = /^a=fingerprint:(\S+) ([\da-f]{2}(?::[\da-f]{2})*)$/i;

/**
 * The only fingerprint of an SDP, for example `sha-256 AB:CD`. Another line that
 * only looks like one is refused too: a browser may read it in its own way and
 * trust a key that Murr has not seen.
 */
export const fingerprintOf = (sdp: string): string => {
  const lines = sdp
    .split(/\r\n|\r|\n/)
    .filter((line) => /fingerprint/i.test(line));
  const [, algorithm, value] = lines[0]?.match(FINGERPRINT) ?? [];
  if (!algorithm || !value || lines.length > 1)
    throw new Error('SDP must have exactly one fingerprint');
  return normalizeFingerprint(algorithm, value);
};

/** The same fingerprint always looks the same. */
export const normalizeFingerprint = (
  algorithm: string,
  value: string,
): string => `${algorithm.toLowerCase()} ${value.toUpperCase()}`;

/** Channel binding of WebRTC. The device has made the offer. */
export const dtlsBinding = (
  deviceFingerprint: string,
  machineFingerprint: string,
): string => `dtls ${deviceFingerprint} ${machineFingerprint}`;
