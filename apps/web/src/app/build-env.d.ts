interface ImportMetaEnv {
  /** Release version without `v`, or `dev`. */
  readonly VITE_APP_VERSION: string;
  /** `on` opens chats in a build that is not for users yet. */
  readonly VITE_CHATS?: string;
}
