import { LOCALE_COOKIE, LOCALE_STORAGE_KEY } from './site';

export type AppLocale = 'en' | 'es';

/** Persist the visitor's language choice (cookie for the server, storage for the client). */
export function rememberLocale(locale: AppLocale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Storage can be unavailable (private mode); the cookie is enough.
  }
}

export function getRememberedLocale(): AppLocale | null {
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === 'en' || stored === 'es') return stored;
  } catch {
    // ignore
  }
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=(en|es)`));
  return (match?.[1] as AppLocale | undefined) ?? null;
}
