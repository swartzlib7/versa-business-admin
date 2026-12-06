import { NextResponse } from "next/server";
import { getSessionFromRequest, isAuthenticated, isAdmin } from "@/lib/auth";
import {
  getSiteSettingsFixture,
  upsertSiteSettingsFixture,
  flushSiteSettings,
} from "@/lib/fixtures/site-settings";
import { DEFAULT_CYCLE_STEPS, type CycleStep } from "@/lib/public/site-types";
import { loadCycleSteps, normalizePublicContent } from "@/lib/public/site-content";

async function payload() {
  const settings = getSiteSettingsFixture();
  const base = normalizePublicContent(settings);
  const cycle_steps = await loadCycleSteps(settings);
  return { ...base, cycle_steps, cycle_enabled: cycle_steps.length > 0 || base.cycle_enabled };
}

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
      { status: 401 },
    );
  }
  return NextResponse.json({ data: await payload() });
}

export async function PUT(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
      { status: 401 },
    );
  }
  if (!isAdmin(session)) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Admin session required." } },
      { status: 403 },
    );
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Request body must be JSON." } },
      { status: 400 },
    );
  }
  let cycle_steps: CycleStep[] | undefined;
  if (Array.isArray(body.cycle_steps)) {
    cycle_steps = body.cycle_steps.slice(0, DEFAULT_CYCLE_STEPS.length).map((raw, index) => {
      const row = (raw ?? {}) as Record<string, unknown>;
      const title = String(row.title ?? "").slice(0, 40);
      const desc = String(row.desc ?? "").slice(0, 120);
      const numberRaw = String(row.number ?? "").trim().slice(0, 8);
      const number = numberRaw || String(index + 1).padStart(2, "0");
      const numberEnabled = row.numberEnabled === true;
      const titleEnabled = row.titleEnabled === true;
      const descEnabled = row.descEnabled === true;
      return {
        number,
        numberEnabled,
        title,
        titleEnabled,
        desc,
        descEnabled,
        enabled: numberEnabled || titleEnabled || descEnabled,
      };
    });
    while (cycle_steps.length < DEFAULT_CYCLE_STEPS.length) {
      const i = cycle_steps.length;
      cycle_steps.push({
        number: String(i + 1).padStart(2, "0"),
        numberEnabled: false,
        title: "",
        titleEnabled: false,
        desc: "",
        descEnabled: false,
        enabled: false,
      });
    }
  }
  upsertSiteSettingsFixture({
    hero_headline: body.hero_headline != null ? String(body.hero_headline) : undefined,
    hero_subhead: body.hero_subhead != null ? String(body.hero_subhead) : undefined,
    cycle_enabled: typeof body.cycle_enabled === "boolean" ? body.cycle_enabled : undefined,
    cycle_steps,
    contact_email: body.contact_email != null ? String(body.contact_email) : undefined,
    contact_phone: body.contact_phone != null ? String(body.contact_phone) : undefined,
    contact_address: body.contact_address != null ? String(body.contact_address) : undefined,
    footer_copyright:
      body.footer_copyright != null ? String(body.footer_copyright).trim().slice(0, 120) : undefined,
  });
  await flushSiteSettings();
  return NextResponse.json({ data: await payload() });
}
