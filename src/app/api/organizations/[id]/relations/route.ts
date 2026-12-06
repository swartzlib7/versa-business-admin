import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAdmin, isAuthenticated } from '@/lib/auth';
import { addBridgeToOrganization, relatedGroupsOfOrganization } from '@/lib/relations/store';

// 1.0.51 (state_zone_erd.md statement 10): the bridges of an organization, for the Related box on
// its form. `groups`: one per kind of bridge that joins a record type to an organization
// (src/lib/relations/kinds.ts; today its Locations, kind location_organization), empty ones
// included, each with its heading, the bridge's own fields (Primary address) and its rows.
// POST adds one bridge from the organization's end:
//   { "kind": "location_organization", "record_id": "<the Location>", "data": { "primary": true } }
// A bridge's own fields are changed, and a bridge removed, at /api/relations/<bridge id>.

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  const { id } = await context.params;
  const related = await relatedGroupsOfOrganization(id);
  if (!related) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Organization ' + id + ' was not found.' } }, { status: 404 });
  }
  return NextResponse.json({ data: { groups: related.groups } });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  if (!isAdmin(session)) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Admin session required.' } }, { status: 403 });
  }
  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } }, { status: 400 });
  }
  const result = await addBridgeToOrganization(id, body);
  if (!result.ok) {
    return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.status });
  }
  return NextResponse.json({ data: result.bridge }, { status: 201 });
}
