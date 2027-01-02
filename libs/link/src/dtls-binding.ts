/**
 * The only fingerprint of an SDP, for example `sha-256 AB:CD`. With several, the
 * sides might disagree on which one is in use.
 */
export const fingerprintOf = (sdp: string): string => {
  const fingerprints = new Set(
    [...sdp.matchAll(/^a=fingerprint:(\S+) (\S+)\s*$/gim)].map(
      ([, algorithm, value]) => normalizeFingerprint(algorithm!, value!),
    ),
  );
  const [fingerprint] = fingerprints;
  if (!fingerprint || fingerprints.size > 1)
    throw new Error('SDP must have exactly one fingerprint');
  return fingerprint;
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
