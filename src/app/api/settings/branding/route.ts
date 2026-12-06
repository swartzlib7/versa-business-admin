import { NextResponse } from 'next/server';
import { getSessionFromRequest, isAuthenticated, isAdmin } from '@/lib/auth';
import {
  getSiteSettingsDb,
  upsertSiteSettingsDb,
} from '@/lib/db/settings-store';
import {
  getBrandLogoOverlay,
  getSiteSettingsFixture,
  upsertBrandLogoFile,
  upsertSiteSettingsFixture,
  flushSiteSettings,
} from '@/lib/fixtures/site-settings';
import { parseLogoSurfaces, parseSkyEffects, clampSkyZoom } from '@/lib/brand-display';
import { isPostgresDataSource } from '@/lib/db/data-source';
import { clearBrandMusic, presentBrandMusic } from '@/lib/public/brand-music-store';
import { isSeedBrandLogoUrl, resolveBrandLogoUrl, SEED_BRAND_LOGO_HREF } from '@/lib/public/brand-seed';

// #252 Settings functionality slice (Stephen round-2 item 10): branding
// persistence singleton. GET is authenticated; writes are admin-only
// (S3 - matches element-config PUT gating precedent). DATA_SOURCE=fixture
// routes to the in-memory fixture singleton (S5).

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function isPostgres(): boolean {
  return isPostgresDataSource();
}

function presentLogo(fromSettings: string | null | undefined): string {
  if (fromSettings === "") return "";
  if (typeof fromSettings === "string" && fromSettings) return resolveBrandLogoUrl(fromSettings);
  return getBrandLogoOverlay();
}

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }
  const settings = isPostgres()
    ? await getSiteSettingsDb()
    : getSiteSettingsFixture();
  const fromSettings =
    'brand_logo_url' in settings
      ? (settings as { brand_logo_url?: string | null }).brand_logo_url
      : undefined;
  const brand_logo_url = presentLogo(fromSettings);
  const fixture = getSiteSettingsFixture();
  const music = presentBrandMusic(fixture);
  return NextResponse.json({
    data: {
      ...settings,
      brand_logo_url,
      brand_logo_is_seed: isSeedBrandLogoUrl(brand_logo_url),
      brand_music_url: music.brand_music_url,
      brand_music_loop: fixture.brand_music_loop !== false,
      brand_music_autoplay: fixture.brand_music_autoplay !== false,
      brand_music_name: music.brand_music_name,
      brand_music_is_seed: music.brand_music_is_seed,
      brand_name_in_menu: fixture.brand_name_in_menu !== false,
    },
  });
}

export async function PUT(request: Request) {
  const session = getSessionFromRequest(request);
  if (!isAuthenticated(session)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
      { status: 401 },
    );
  }
  if (!isAdmin(session)) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: 'Admin session required.' } },
      { status: 403 },
    );
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } },
      { status: 400 },
    );
  }
  const brandName =
    body.brand_name != null ? String(body.brand_name).trim() : undefined;
  const brandColor =
    body.brand_color != null ? String(body.brand_color).trim() : undefined;
  let brandLogoUrl: string | null | undefined;
  if (body.brand_logo_url === "") {
    brandLogoUrl = "";
  } else if (body.brand_logo_url === null || body.brand_logo_url === SEED_BRAND_LOGO_HREF) {
    brandLogoUrl = null;
  } else if (body.brand_logo_url != null) {
    const raw = String(body.brand_logo_url);
    const ok =
      raw.startsWith("data:image/") ||
      raw.startsWith("https://") ||
      raw.startsWith("http://");
    if (!ok || raw.length > 700000) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_BRAND_LOGO",
            message: "Logo must be an image upload (under ~500 KB) or an image URL.",
          },
        },
        { status: 400 },
      );
    }
    brandLogoUrl = raw;
  }
  if (brandName != null && brandName.length === 0) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_BRAND_NAME',
          message: 'brand_name must be a non-empty string.',
        },
      },
      { status: 400 },
    );
  }
  // Logo display controls (Stephen 2026-09-05): translucency + glow, 0..1.
  const clamp01 = (v: unknown): number | undefined => {
    if (v == null) return undefined;
    const n = Number(v);
    if (!Number.isFinite(n)) return undefined;
    return Math.max(0, Math.min(1, n));
  };
  const clampScale = (v: unknown): number | undefined => {
    if (v == null) return undefined;
    const n = Number(v);
    if (!Number.isFinite(n)) return undefined;
    return Math.max(0.75, Math.min(1.25, n));
  };
  const brandLogoOpacity = clamp01(body.brand_logo_opacity);
  const brandLogoGlow = clamp01(body.brand_logo_glow);
  const brandLogoGlowSpread = clamp01(body.brand_logo_glow_spread);
  const brandLogoScaleMenu = clampScale(body.brand_logo_scale_menu);
  const brandLogoScaleHome = clampScale(body.brand_logo_scale_home);
  const brandLogoScaleFooter = clampScale(body.brand_logo_scale_footer);
  const constellationDensity = clamp01(body.constellation_density);
  const constellationZoom =
    body.constellation_zoom != null ? clampSkyZoom(body.constellation_zoom) : undefined;
  const constellationEffects = parseSkyEffects(body.constellation_effects);
  if (body.constellation_effects != null && constellationEffects == null) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_SKY_EFFECTS',
          message: 'constellation_effects must be an object with meteors, satellites, asteroids, comets, and aurora.',
        },
      },
      { status: 400 },
    );
  }
  let brandLogoGlowColor: string | undefined;
  if (body.brand_logo_glow_color != null) {
    const raw = String(body.brand_logo_glow_color).trim();
    if (!HEX_COLOR_RE.test(raw)) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_GLOW_COLOR',
            message: 'brand_logo_glow_color must be a hex color like #ffffff.',
          },
        },
        { status: 400 },
      );
    }
    brandLogoGlowColor = raw;
  }
  // Constellation variant (Stephen 2026-09-05): classic | realistic.
  const constellationVariant =
    body.constellation_variant === 'realistic' || body.constellation_variant === 'classic'
      ? (body.constellation_variant as 'realistic' | 'classic')
      : undefined;
  const brandLogoSurfaces = parseLogoSurfaces(body.brand_logo_surfaces);
  if (body.brand_logo_surfaces != null && brandLogoSurfaces == null) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_LOGO_SURFACES',
          message: 'brand_logo_surfaces must be an object with menu, home, and footer styles.',
        },
      },
      { status: 400 },
    );
  }
  let brandMusicLoop: boolean | undefined;
  if (typeof body.brand_music_loop === "boolean") {
    brandMusicLoop = body.brand_music_loop;
  }
  let brandMusicAutoplay: boolean | undefined;
  if (typeof body.brand_music_autoplay === "boolean") {
    brandMusicAutoplay = body.brand_music_autoplay;
  }
  let brandNameInMenu: boolean | undefined;
  if (typeof body.brand_name_in_menu === "boolean") {
    brandNameInMenu = body.brand_name_in_menu;
  }
  let clearMusic = false;
  if (body.brand_music_url === null || body.brand_music_url === "") {
    clearMusic = true;
  }
  if (brandColor != null && !HEX_COLOR_RE.test(brandColor)) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_BRAND_COLOR',
          message: 'brand_color must be a hex color like #6366f1.',
        },
      },
      { status: 400 },
    );
  }
  try {
    const settings = isPostgres()
      ? await upsertSiteSettingsDb({
          brand_name: brandName,
          brand_color: brandColor,
          brand_logo_opacity: brandLogoOpacity,
          brand_logo_glow: brandLogoGlow,
          brand_logo_glow_color: brandLogoGlowColor,
          brand_logo_glow_spread: brandLogoGlowSpread,
          brand_logo_scale_menu: brandLogoScaleMenu,
          brand_logo_scale_home: brandLogoScaleHome,
          brand_logo_scale_footer: brandLogoScaleFooter,
          constellation_variant: constellationVariant,
          constellation_density: constellationDensity,
          constellation_zoom: constellationZoom,
          constellation_effects: constellationEffects,
          brand_logo_surfaces: brandLogoSurfaces,
        })
      : upsertSiteSettingsFixture({
          brand_name: brandName,
          brand_color: brandColor,
          brand_logo_url: brandLogoUrl,
          brand_logo_opacity: brandLogoOpacity,
          brand_logo_glow: brandLogoGlow,
          brand_logo_glow_color: brandLogoGlowColor,
          brand_logo_glow_spread: brandLogoGlowSpread,
          brand_logo_scale_menu: brandLogoScaleMenu,
          brand_logo_scale_home: brandLogoScaleHome,
          brand_logo_scale_footer: brandLogoScaleFooter,
          constellation_variant: constellationVariant,
          constellation_density: constellationDensity,
          constellation_zoom: constellationZoom,
          constellation_effects: constellationEffects,
          brand_logo_surfaces: brandLogoSurfaces,
        });
    if (isPostgres() && brandLogoUrl !== undefined) {
      upsertBrandLogoFile(brandLogoUrl);
    }
    if (clearMusic) {
      clearBrandMusic();
    }
    if (
      clearMusic ||
      brandMusicLoop !== undefined ||
      brandMusicAutoplay !== undefined ||
      brandNameInMenu !== undefined
    ) {
      upsertSiteSettingsFixture({
        brand_music_url: clearMusic ? null : undefined,
        brand_music_name: clearMusic ? null : undefined,
        brand_music_loop: brandMusicLoop,
        brand_music_autoplay: brandMusicAutoplay,
        brand_name_in_menu: brandNameInMenu,
      });
    }
    await flushSiteSettings();
    const fromSettings =
      "brand_logo_url" in settings
        ? (settings as { brand_logo_url?: string | null }).brand_logo_url
        : undefined;
    const brand_logo_url =
      brandLogoUrl !== undefined ? resolveBrandLogoUrl(brandLogoUrl) : presentLogo(fromSettings);
    const fixture = getSiteSettingsFixture();
    const music = presentBrandMusic(fixture);
    return NextResponse.json({
      data: {
        ...settings,
        brand_logo_url,
        brand_logo_is_seed: isSeedBrandLogoUrl(brand_logo_url),
        brand_music_url: music.brand_music_url,
        brand_music_loop: fixture.brand_music_loop !== false,
        brand_music_autoplay: fixture.brand_music_autoplay !== false,
        brand_music_name: music.brand_music_name,
        brand_music_is_seed: music.brand_music_is_seed,
        brand_name_in_menu: fixture.brand_name_in_menu !== false,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: { code: 'UPSERT_FAILED', message } },
      { status: 500 },
    );
  }
}
