const STORAGE_KEY = 'murr:session-ended';

/** Lasts through the sign-in, to give advice after it. */
export const endedSession = {
  remember: (): void => {
    try {
      sessionStorage.setItem(STORAGE_KEY, 'true');
    } catch {
      // Without storage there is no advice, signing in matters more.
    }
  },
  isRemembered: (): boolean => {
    try {
      return sessionStorage.getItem(STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  },
  forget: (): void => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing was remembered.
    }
  },
};
