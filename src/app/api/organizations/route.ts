// #248 Slice D (rev E section 4.3, 2026-08-31): organizations CRUD.
// The Executive organizations list and the Collaboration zone rendering (C6)
// read through this route; writes are admin-only (tenant identity is
// relational, not user-editable content).
import { checkAttachmentFields } from '@/lib/records/record-files';
import { checkOrganizationBody } from '@/lib/records/known-fields';
import { NextResponse } from 'next/server';
import { adapter } from '@/lib/data';
import { getSessionFromRequest, isAuthenticated, isAdmin } from '@/lib/auth';
import type { CreateOrganizationInput } from '@/lib/data/types';
import { isOrgList, ORG_LISTS, type OrgList } from '@/lib/organizations/lists';

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }
  if (!adapter.listOrganizations) {
    return NextResponse.json(
      { error: { code: 'NOT_IMPLEMENTED', message: 'Organizations list is not available.' } },
      { status: 501 },
    );
  }

  // 1.0.53: `list` keeps the organizations ticked for one Collaboration list.
  const { searchParams } = new URL(request.url);
  if (searchParams.has('org_type')) {
    return NextResponse.json(
      { error: { code: 'RETIRED_FIELD', message: `The org_type filter is retired (1.0.53): an organization is in any of four lists now. Send list=${ORG_LISTS.map((l) => l.key).join(', list=')} for the organizations ticked for that list.` } },
      { status: 400 },
    );
  }
  const list = (searchParams.get('list') ?? '').trim();
  if (list && !isOrgList(list)) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: `list "${list}" is not one of the four lists: ${ORG_LISTS.map((l) => l.key).join(', ')}.` } },
      { status: 400 },
    );
  }
  const data = await adapter.listOrganizations(list ? (list as OrgList) : undefined);
  return NextResponse.json({ data, count: data.length });
}

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }
  if (!isAdmin(session)) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: 'Admin role required to create organizations.' } },
      { status: 403 },
    );
  }
  if (!adapter.createOrganization) {
    return NextResponse.json(
      { error: { code: 'NOT_IMPLEMENTED', message: 'Organization create is not available.' } },
      { status: 501 },
    );
  }

  let body: CreateOrganizationInput;
  try {
    body = (await request.json()) as CreateOrganizationInput;
  } catch {
    return NextResponse.json(
      { error: { code: 'BAD_REQUEST', message: 'Invalid JSON body.' } },
      { status: 400 },
    );
  }

  try {
    // 1.0.24: only fields organizations have, inside "data".
    const known = checkOrganizationBody(body as unknown as Record<string, unknown>, null);
    if (!known.ok) {
      return NextResponse.json({ error: { code: known.code, message: known.message } }, { status: 400 });
    }
    if (known.data) body.data = known.data;
    // 1.0.23: an Attachments field holds only files stored here, at most 10.
    if (body.data && typeof body.data === 'object') {
      const checked = checkAttachmentFields('organization', body.data, null);
      if (!checked.ok) {
        return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: checked.message } }, { status: 400 });
      }
    }
    const org = await adapter.createOrganization(body);
    return NextResponse.json({ data: org }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.startsWith('VALIDATION:')) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: msg.replace(/^VALIDATION:\s*/, '') } },
        { status: 400 },
      );
    }
    console.error('POST /api/organizations', e);
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'Failed to create organization.' } },
      { status: 500 },
    );
  }
}
