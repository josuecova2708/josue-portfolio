import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { LOCALE_COOKIE } from './lib/site';

const intlMiddleware = createMiddleware(routing);

function detectLocale(acceptLanguage: string | null) {
  const preferred = (acceptLanguage ?? '')
    .split(',')
    .map((part) => part.trim().slice(0, 2).toLowerCase());
  return preferred.find((lang) => (routing.locales as readonly string[]).includes(lang))
    ?? routing.defaultLocale;
}

export default function middleware(request: NextRequest) {
  // First visit to the bare root with no saved language: render the page in
  // place (no redirect) so the client can show the "Choose your language" modal.
  // Any URL that already has a locale, or a saved choice, goes through next-intl.
  if (request.nextUrl.pathname === '/' && !request.cookies.has(LOCALE_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${detectLocale(request.headers.get('accept-language'))}`;
    return NextResponse.rewrite(url);
  }
  return intlMiddleware(request);
}

export const config = {
  // Skip API routes, Next internals and static files.
  matcher: ['/', '/(es|en)/:path*', '/((?!api|_next|_vercel|.*\\..*).*)'],
};
