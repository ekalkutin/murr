/** A fresh install is not in PATH until the next login. */
const MURR = '~/.local/bin/murr';

export const START_COMMAND = `${MURR} service install`;
export const UPDATE_COMMAND = `${MURR} update`;
