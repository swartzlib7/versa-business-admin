import { business } from "@/lib/fixtures/business";
import type { FixtureSiteSettings } from "@/lib/fixtures/site-settings";
import {
  DEFAULT_CYCLE_STEPS,
  type CycleStep,
} from "@/lib/public/site-types";

export {
  DEFAULT_CYCLE_STEPS,
  type CycleStep,
};

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function clampSteps(input: unknown): CycleStep[] {
  const src = Array.isArray(input) ? input : DEFAULT_CYCLE_STEPS;
  return src.slice(0, 10).map((raw, i) => {
    const row = (raw ?? {}) as Partial<CycleStep> & Record<string, unknown>;
    const fallback = DEFAULT_CYCLE_STEPS[i] ?? {
      number: String(i + 1).padStart(2, "0"),
      numberEnabled: false,
      title: "",
      titleEnabled: false,
      desc: "",
      descEnabled: false,
      enabled: false,
    };
    const title = typeof row.title === "string" ? row.title : fallback.title;
    const desc = typeof row.desc === "string" ? row.desc : fallback.desc;
    const enabled = asBool(row.enabled, Boolean(title.trim()));
    const number =
      typeof row.number === "string" && row.number.trim()
        ? row.number.trim().slice(0, 8)
        : fallback.number;
    return {
      number,
      numberEnabled: asBool(row.numberEnabled, enabled),
      title,
      titleEnabled: asBool(row.titleEnabled, enabled),
      desc,
      descEnabled: asBool(row.descEnabled, enabled),
      enabled,
    };
  });
}

export function normalizePublicContent(settings: FixtureSiteSettings): {
  hero_headline: string;
  hero_subhead: string;
  cycle_enabled: boolean;
  cycle_steps: CycleStep[];
  contact_email: string;
  contact_phone: string;
  contact_address: string;
  footer_copyright: string;
} {
  const steps = clampSteps(settings.cycle_steps);
  return {
    hero_headline:
      typeof settings.hero_headline === "string" && settings.hero_headline.trim()
        ? settings.hero_headline.trim()
        : business.slogan,
    hero_subhead:
      typeof settings.hero_subhead === "string" && settings.hero_subhead.trim()
        ? settings.hero_subhead.trim()
        : business.tagline,
    cycle_enabled: settings.cycle_enabled !== false,
    cycle_steps: steps.length ? steps : DEFAULT_CYCLE_STEPS,
    contact_email:
      typeof settings.contact_email === "string" && settings.contact_email.trim()
        ? settings.contact_email.trim()
        : business.contactEmail,
    contact_phone:
      typeof settings.contact_phone === "string" && settings.contact_phone.trim()
        ? settings.contact_phone.trim()
        : business.contactPhone,
    contact_address:
      typeof settings.contact_address === "string" && settings.contact_address.trim()
        ? settings.contact_address.trim()
        : business.address,
    footer_copyright:
      typeof settings.footer_copyright === "string" ? settings.footer_copyright.trim() : "",
  };
}

export function enabledCycleSteps(settings: FixtureSiteSettings): CycleStep[] {
  const pub = normalizePublicContent(settings);
  if (!pub.cycle_enabled) return [];
  return pub.cycle_steps.filter((s) => {
    const showNumber = s.numberEnabled && s.number.trim();
    const showTitle = s.titleEnabled && s.title.trim();
    const showDesc = s.descEnabled && s.desc.trim();
    return Boolean(showNumber || showTitle || showDesc);
  });
}

/** Homepage Cycle Strip is the six branded steps, not a record type. */
export async function loadCycleSteps(settings: FixtureSiteSettings): Promise<CycleStep[]> {
  return enabledCycleSteps(settings);
}
