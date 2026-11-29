import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAdmin, isAuthenticated } from '@/lib/auth';
import { runSetAction } from '@/lib/records/record-actions';

/**
 * POST /api/records/<id>/action with `{ "key": "<button key>" }` (1.0.32): press one of the record
 * type's `set` buttons (a button that sets one header field, such as Mark received: Status =
 * received). The change is saved through the pipeline like any edit, so its checks and what
 * follows a save (stock, statistics) apply. 400 UNKNOWN_ACTION; 409 ACTION_NOT_OFFERED when the
 * button's conditions don't hold for this record.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  if (!isAdmin(session)) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Admin session required.' } }, { status: 403 });
  }
  const { id } = await context.params;
  let body: { key?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: 'INVALID_JSON', message: 'Request body must be JSON: { "key": "<button key>" }.' } }, { status: 400 });
  }
  const result = await runSetAction(id, String(body.key ?? ''), session?.userId ? String(session.userId) : null);
  if (!result.ok) {
    return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.status });
  }
  return NextResponse.json({ data: result.instance });
}
