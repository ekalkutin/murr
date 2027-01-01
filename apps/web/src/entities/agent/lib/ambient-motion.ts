import { createContext, use } from 'react';

/** Avatars that only live in the background rest while it is false. */
export const AmbientMotionContext = createContext(true);

export const useAmbientMotion = () => use(AmbientMotionContext);
