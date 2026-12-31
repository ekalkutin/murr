/** Everything the app reports. Never send prompts, source code or local paths. */
export type AnalyticsEvent =
  'sign_in_form_shown' | 'sign_in_started' | 'sign_in_submitted';
