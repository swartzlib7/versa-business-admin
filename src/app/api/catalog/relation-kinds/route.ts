import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated } from '@/lib/auth';
import { listRelationKinds } from '@/lib/relations/kinds';

/**
 * GET /api/catalog/relation-kinds (1.0.35): the kinds of bridging record this release ships. Each
 * says which two record types it joins (`target_type` may be "organization"), what the list is
 * called from each end, and the fields a bridge of that kind carries.
 */
export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } }, { status: 401 });
  }
  return NextResponse.json({ data: listRelationKinds() });
}
