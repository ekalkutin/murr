const createFlag = (key: string) => ({
  remember: (): void => {
    try {
      sessionStorage.setItem(key, 'true');
    } catch {
      // Without storage there is no hint, signing in matters more.
    }
  },
  isRemembered: (): boolean => {
    try {
      return sessionStorage.getItem(key) !== null;
    } catch {
      return false;
    }
  },
  forget: (): void => {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Nothing was remembered.
    }
  },
});

/** Another device ended the session. Gives advice after the sign-in. */
export const endedSession = createFlag('murr:session-ended');

/** "It wasn't me" was pressed here. Explains the sign-in page. */
export const disownedDevice = createFlag('murr:device-disowned');
