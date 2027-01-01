import { API_PREFIX } from '@murr/contracts/server/address';

export const apiUrl = (serverUrl: string, path: string): URL =>
  new URL(`${API_PREFIX}${path}`, serverUrl);

export const webSocketUrl = (serverUrl: string, path: string): URL => {
  const url = apiUrl(serverUrl, path);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';

  return url;
};
