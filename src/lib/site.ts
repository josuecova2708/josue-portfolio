// Public origin of the site, used for canonical, hreflang and Open Graph URLs.
// Override per environment with NEXT_PUBLIC_SITE_URL.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://josue-covarrubias.duckdns.org'
).replace(/\/+$/, '');

// Cookie read by next-intl's middleware to pick the locale for "/".
export const LOCALE_COOKIE = 'NEXT_LOCALE';
export const LOCALE_STORAGE_KEY = 'preferred-locale';
