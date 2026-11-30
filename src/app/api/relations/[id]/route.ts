import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAdmin, isAuthenticated } from '@/lib/auth';
import { getBridge, removeBridge, updateBridge } from '@/lib/relations/store';

/**
 * One bridging record (1.0.35, state_zone_erd.md "The model as confirmed").
 *   GET    /api/relations/<id>                         the bridge
 *   PATCH  /api/relations/<id>  { "data": { ... } }    change the bridge's own fields (its kind's
 *                                                      fields: GET /api/catalog/relation-kinds).
 *                                                      A field left out keeps its value.
 *   DELETE /api/relations/<id>                         remove the bridge; the two records stay
 * A bridge's two ends and its kind never change: remove it and add another
 * (POST /api/records/<record id>/relations).
 */
type Ctx = { params: Promise<{ id: string }> };

function denied(request: Request, write: boolean): NextResponse | null {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  if (write && !isAdmin(session)) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Admin session required.' } }, { status: 403 });
  }
  return null;
}

export async function GET(request: Request, context: Ctx) {
  const no = denied(request, false);
  if (no) return no;
  const { id } = await context.params;
  const bridge = await getBridge(id);
  if (!bridge) return NextResponse.json({ error: { code: 'NOT_FOUND', message: `Bridge '${id}' not found.` } }, { status: 404 });
  return NextResponse.json({ data: bridge });
}

export async function PATCH(request: Request, context: Ctx) {
  const no = denied(request, true);
  if (no) return no;
  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } }, { status: 400 });
  }
  const extra = Object.keys(body).filter((key) => key !== 'data');
  if (extra.length || body.data === undefined) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Send { "data": { ... } } with the bridge\'s own fields. Its two ends and its kind cannot be changed: remove the bridge and add another.' } },
      { status: 400 },
    );
  }
  const result = await updateBridge(id, body.data);
  if (!result.ok) return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.status });
  return NextResponse.json({ data: result.bridge });
}

export async function DELETE(request: Request, context: Ctx) {
  const no = denied(request, true);
  if (no) return no;
  const { id } = await context.params;
  const result = await removeBridge(id);
  if (!result.ok) return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.status });
  return NextResponse.json({ data: result.bridge });
}
