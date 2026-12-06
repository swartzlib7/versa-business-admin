import { NextResponse } from "next/server";
import { getSessionFromRequest, isAuthenticated, isAdmin } from "@/lib/auth";
import {
  getSiteSettingsFixture,
  upsertSiteSettingsFixture,
  flushSiteSettings,
} from "@/lib/fixtures/site-settings";
import {
  LOCKED_OPERATOR_HREFS,
  defaultNavHrefs,
  defaultPublicNavHrefs,
  publicFlagsFromEnabled,
  resolveOperatorMenu,
  resolvePublicMenu,
  sanitizeMenuEnabled,
  sanitizeMenuOrder,
  withToggledHref,
  DEFAULT_PUBLIC_NAV_ITEMS,
  orderNavItems,
} from "@/lib/nav";
import { keepFirstCustomCanvas, normalizePageBuilder } from "@/lib/public/page-builder";
import {
  normalizeEmailDelivery,
  publicEmailDelivery,
  type EmailDeliverySettings,
} from "@/lib/settings/email-delivery";
import { isUiTheme, normalizeUiTheme } from "@/lib/ui-themes";
import { installAddress, readInstallAddress } from "@/lib/settings/install-address";
import { installTimeZone } from "@/lib/settings/install-time-zone";
import { isTimeZone } from "@/lib/statistics/time-zone";

function modesFromStore() {
  const settings = getSiteSettingsFixture();
  const operatorMenu = resolveOperatorMenu({
    enabled: settings.menu_enabled,
    order: settings.menu_order,
  });
  const menu_enabled = operatorMenu.enabled;
  const publicMenu = resolvePublicMenu({
    enabled: settings.public_menu_enabled,
    order: settings.public_menu_order,
  });
  const flags = publicFlagsFromEnabled(publicMenu.enabled);
  return {
    demo_mode: settings.demo_mode !== false,
    maintenance_mode: settings.maintenance_mode === true,
    sky_enabled: settings.sky_enabled !== false,
    menu_order: operatorMenu.order,
    menu_enabled,
    public_menu_order: publicMenu.order,
    public_menu_enabled: publicMenu.enabled,
    public_login_enabled: settings.public_login_enabled !== false,
    glossary_in_menu: flags.glossary_in_menu,
    org_board_enabled: flags.org_board_enabled,
    page_builder: normalizePageBuilder(settings.page_builder),
    email_delivery: publicEmailDelivery(normalizeEmailDelivery(settings.email_delivery)),
    public_default_theme: normalizeUiTheme(settings.public_default_theme),
    time_zone: installTimeZone(),
    install_address: installAddress(),
  };
}

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
      { status: 401 },
    );
  }
  const { mailIsActive } = await import("@/lib/mail/system-mail");
  return NextResponse.json({ data: { ...modesFromStore(), email_active: await mailIsActive() } });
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
  const current = modesFromStore();
  const patch: {
    demo_mode?: boolean;
    maintenance_mode?: boolean;
    sky_enabled?: boolean;
    menu_order?: string[];
    menu_enabled?: string[];
    public_menu_order?: string[];
    public_menu_enabled?: string[];
    public_login_enabled?: boolean;
    glossary_in_menu?: boolean;
    org_board_enabled?: boolean;
    page_builder?: ReturnType<typeof normalizePageBuilder>;
    email_delivery?: EmailDeliverySettings;
    public_default_theme?: ReturnType<typeof normalizeUiTheme>;
    time_zone?: string;
    install_address?: string;
  } = {};
  // 1.0.21: the install time zone. New statistics take it; existing ones keep their own.
  if (body.time_zone !== undefined) {
    const zone = typeof body.time_zone === "string" ? body.time_zone.trim() : "";
    if (!isTimeZone(zone)) {
      return NextResponse.json(
        { error: { code: "INVALID_TIME_ZONE", message: "time_zone must be a zone name such as America/New_York or UTC." } },
        { status: 400 },
      );
    }
    patch.time_zone = zone;
  }
  // 1.0.43: the address people open this install at; mail VBA sends by itself links there.
  if (body.install_address !== undefined) {
    const read = readInstallAddress(body.install_address);
    if ("problem" in read) {
      return NextResponse.json({ error: { code: "INVALID_INSTALL_ADDRESS", message: read.problem } }, { status: 400 });
    }
    patch.install_address = read.value;
  }
  if (typeof body.demo_mode === "boolean") patch.demo_mode = body.demo_mode;
  if (typeof body.maintenance_mode === "boolean") {
    patch.maintenance_mode = body.maintenance_mode;
  }
  if (typeof body.sky_enabled === "boolean") {
    patch.sky_enabled = body.sky_enabled;
  }
  if (typeof body.public_login_enabled === "boolean") {
    patch.public_login_enabled = body.public_login_enabled;
  }
  if (body.demo_mode != null && typeof body.demo_mode !== "boolean") {
    return NextResponse.json(
      { error: { code: "INVALID_DEMO_MODE", message: "demo_mode must be a boolean." } },
      { status: 400 },
    );
  }
  if (body.maintenance_mode != null && typeof body.maintenance_mode !== "boolean") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_MAINTENANCE_MODE",
          message: "maintenance_mode must be a boolean.",
        },
      },
      { status: 400 },
    );
  }
  if (body.public_login_enabled != null && typeof body.public_login_enabled !== "boolean") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_PUBLIC_LOGIN",
          message: "public_login_enabled must be a boolean.",
        },
      },
      { status: 400 },
    );
  }
  if (body.menu_order !== undefined) {
    const order = sanitizeMenuOrder(body.menu_order);
    if (!order) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_MENU_ORDER",
            message: "menu_order must be an array of known menu hrefs.",
          },
        },
        { status: 400 },
      );
    }
    patch.menu_order = order;
  }
  if (body.menu_enabled !== undefined) {
    if (!Array.isArray(body.menu_enabled)) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_MENU_ENABLED",
            message: "menu_enabled must be an array of known menu hrefs.",
          },
        },
        { status: 400 },
      );
    }
    patch.menu_enabled = sanitizeMenuEnabled(
      body.menu_enabled,
      defaultNavHrefs(),
      LOCKED_OPERATOR_HREFS,
    );
  }
  if (body.public_menu_order !== undefined) {
    const order = sanitizeMenuOrder(body.public_menu_order, defaultPublicNavHrefs());
    if (!order) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_PUBLIC_MENU_ORDER",
            message: "public_menu_order must be an array of known public menu hrefs.",
          },
        },
        { status: 400 },
      );
    }
    patch.public_menu_order = orderNavItems(
      DEFAULT_PUBLIC_NAV_ITEMS,
      order,
    ).map((item) => item.href);
  }
  let publicEnabled = current.public_menu_enabled;
  if (body.public_menu_enabled !== undefined) {
    if (!Array.isArray(body.public_menu_enabled)) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_PUBLIC_MENU_ENABLED",
            message: "public_menu_enabled must be an array of known public menu hrefs.",
          },
        },
        { status: 400 },
      );
    }
    publicEnabled = sanitizeMenuEnabled(body.public_menu_enabled, defaultPublicNavHrefs());
  }
  if (typeof body.glossary_in_menu === "boolean") {
    publicEnabled = withToggledHref(publicEnabled, "/terms", body.glossary_in_menu);
  }
  if (typeof body.org_board_enabled === "boolean") {
    publicEnabled = withToggledHref(publicEnabled, "/board", body.org_board_enabled);
  }
  if (
    body.public_menu_enabled !== undefined ||
    typeof body.glossary_in_menu === "boolean" ||
    typeof body.org_board_enabled === "boolean"
  ) {
    patch.public_menu_enabled = publicEnabled;
    if (patch.public_menu_order === undefined) {
      patch.public_menu_order = orderNavItems(
        DEFAULT_PUBLIC_NAV_ITEMS,
        current.public_menu_order,
      ).map((item) => item.href);
    }
    const flags = publicFlagsFromEnabled(publicEnabled);
    patch.glossary_in_menu = flags.glossary_in_menu;
    patch.org_board_enabled = flags.org_board_enabled;
  }
  if (body.page_builder !== undefined) {
    const previous = normalizePageBuilder(getSiteSettingsFixture().page_builder);
    patch.page_builder = keepFirstCustomCanvas(previous, normalizePageBuilder(body.page_builder));
  }
  if (typeof body.public_default_theme === "string") {
    if (!isUiTheme(body.public_default_theme)) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_THEME",
            message: "public_default_theme must be one of the site themes.",
          },
        },
        { status: 400 },
      );
    }
    patch.public_default_theme = body.public_default_theme;
  }
  if (body.email_delivery && typeof body.email_delivery === "object") {
    const incoming = body.email_delivery as Record<string, unknown>;
    const currentMail = normalizeEmailDelivery(getSiteSettingsFixture().email_delivery);
    patch.email_delivery = normalizeEmailDelivery({
      ...currentMail,
      ...incoming,
    });
  }
  upsertSiteSettingsFixture(patch);
  // The answer says saved, so the database holds it before the answer goes (1.0.53).
  await flushSiteSettings();
  return NextResponse.json({ data: modesFromStore() });
}
