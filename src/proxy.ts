// Next.js proxy (was src/middleware.ts until 1.0.17) for the I5 auth boundary.
// Protects backend pages and API routes; leaves public routes open.
// Runs on the Node.js runtime (Next 16 default for proxy), so it can verify
// the signed session cookie with the same secret as the route handlers.

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_CONFIG } from '@/lib/auth';
import { verifySessionToken } from '@/lib/session-token';
import { isLoggedPath, noteRequest } from '@/lib/logs/request-buffer';
import { bearerToken, tokenCredentialId } from '@/lib/integrations/token-format';

// Routes that require authentication
const PROTECTED_PAGE_PREFIXES = [
  '/dashboard',
  '/organization',
  '/collaboration',
  '/environment',
  '/stats',
  '/users',
  '/agents',
  '/projects',
  '/tasks',
  '/settings',
  '/print',
];

const PROTECTED_API_PREFIXES = [
  '/api/projects',
  '/api/tasks',
  '/api/users',
];

// Public routes (no auth)
const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/api/health',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/session',
  '/api/public',
  '/api', // API index is public
];

function isProtected(pathname: string): boolean {
  // Check public routes first
  for (const route of PUBLIC_ROUTES) {
    if (route === '/api') {
      if (pathname === '/api' || pathname === '/api/') return false;
    } else if (route === '/api/public') {
      if (pathname.startsWith('/api/public')) return false;
    } else if (route === '/api/auth') {
      // All auth routes are public
    } else if (pathname === route) {
      return false;
    }
  }

  // Check protected API routes
  for (const prefix of PROTECTED_API_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) {
      return true;
    }
  }

  // Check protected page routes
  for (const prefix of PROTECTED_PAGE_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) {
      return true;
    }
  }

  return false;
}

function readSession(cookie: string): { mustChangePassword?: boolean; userId?: string } | null {
  const match = cookie
    .split('; ')
    .find((c) => c.trim().startsWith(AUTH_CONFIG.cookieName + '='));
  if (!match) return null;
  const token = match.split('=')[1];
  // 1.0.17: only a signed, unexpired session counts (an unsigned or forged cookie is no session).
  return verifySessionToken<{ mustChangePassword?: boolean; userId?: string }>(token);
}

const PASSWORD_CHANGE_OK = new Set([
  '/login/change-password',
  '/api/auth/password',
  '/api/auth/logout',
  '/api/auth/session',
]);

function isVisitorPath(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/terms' ||
    pathname === '/board' ||
    pathname.startsWith('/p/') ||
    pathname.startsWith('/api/public') ||
    pathname === '/api/health' ||
    pathname === '/api/auth/login' ||
    pathname === '/api/auth/challenge' ||
    pathname === '/api/auth/logout'
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const cookie = request.headers.get('cookie') || '';
  const session = readSession(cookie);

  // 1.0.40: the request log. Every call to an /api address is noted here, whatever the answer
  // will be; the server writes the notes to the log (logs/request-log.ts).
  if (isLoggedPath(pathname)) {
    const credentialId = session ? null : tokenCredentialId(bearerToken(request.headers.get('authorization')));
    noteRequest({
      at: Date.now(),
      method: request.method,
      path: pathname,
      caller_kind: session ? 'user' : credentialId ? 'token' : 'none',
      caller_id: session ? String(session.userId ?? '') : credentialId ?? '',
      address: (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || (request.headers.get('x-real-ip') ?? '').trim(),
    });
  }

  if (
    session?.mustChangePassword &&
    !PASSWORD_CHANGE_OK.has(pathname) &&
    !isVisitorPath(pathname)
  ) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: { code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change the default password before continuing.' } },
        { status: 403 },
      );
    }
    return NextResponse.redirect(new URL('/login/change-password', request.url));
  }

  if (!isProtected(pathname)) {
    return NextResponse.next();
  }

  if (!session) {
    // For API routes, return 401 JSON
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
        { status: 401 },
      );
    }

    // For page routes, redirect to login
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all paths except:
     * - _next/static, _next/image, favicon.ico
     * - Public API routes
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
