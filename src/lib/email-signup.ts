export const EMAIL_SIGNUP_CONFIG = {
  consentVersion: "2026-08-20",
  productKey: "a3dotlol",
  publisherKey: "alec-schneider-solutions",
  source: "homepage",
} as const;

export function getSignupLocale() {
  const locale = navigator.language.trim();
  // The backend rejects locales over 35 characters. The locale is optional, so
  // leave it out rather than let it block a signup or a withdrawal.
  return locale.length <= 35 &&
    /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(locale)
    ? locale
    : undefined;
}
