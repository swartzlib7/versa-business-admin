"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { Separator } from "@/components/ui/separator";
import { useBrand } from "@/components/shell/brand-provider";
import { PageHeader } from "@/components/ui/page-header";
import { SubTabBar } from "@/components/ui/sub-tab-bar";
import { BooleanSwitch } from "@/components/ui/boolean-switch";
import { DemoSampleSwitch } from "@/components/settings/sample-data-panel";
import { ApiDocsPanel } from "@/components/settings/api-docs-panel";
import { PanelShell } from "@/components/settings/settings-chrome";
import { EmailDeliveryPanel } from "@/components/settings/email-delivery-panel";
import { AppearancePanel } from "@/components/settings/appearance-panel";
import { Button } from "@/components/ui/button";
import { isTimeZone } from "@/lib/statistics/time-zone";
import { TimeZoneSelect } from "@/components/statistics/time-zone-select";
import { DataRetentionPanel } from "@/components/settings/data-retention-panel";
import { MailLogPanel, RequestLogPanel } from "@/components/settings/log-panels";

type SettingsTab = "modes" | "appearance" | "email" | "api" | "retention";

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "modes", label: "Modes" },
  { id: "appearance", label: "Appearance" },
  { id: "email", label: "E-Mail Delivery" },
  { id: "api", label: "API" },
  { id: "retention", label: "Data retention" },
];

/** 1.0.40: Data retention's sub-sections (the limits and sizes, then the two logs). */
const RETENTION_SUBS = [
  { id: "configuration", label: "Configuration" },
  { id: "mail", label: "Mail log" },
  { id: "requests", label: "Request log" },
];

const MOVED_TO_PAGE_BUILDER: Record<string, string> = {
  branding: "/page-builder?tab=branding",
  menu: "/page-builder?tab=menu",
  "page-builder": "/page-builder?tab=canvas",
  public: "/page-builder?tab=canvas",
  cycle: "/page-builder?tab=canvas",
  sky: "/page-builder?tab=sky",
};

function SystemPanel() {
  const brand = useBrand();
  const [demoMode, setDemoMode] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [publicLogin, setPublicLogin] = useState(true);
  const [timeZone, setTimeZone] = useState("");
  const [zoneDraft, setZoneDraft] = useState("");
  const [installAddress, setInstallAddress] = useState("");
  const [addressDraft, setAddressDraft] = useState("");
  // 1.0.49: what answered when VBA called the address (POST /api/settings/install-address/check).
  const [addressCheck, setAddressCheck] = useState<{ address: string; result: string; detail: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/settings/system")
      .then((r) => r.json())
      .then((json) => {
        if (json?.data) {
          setDemoMode(json.data.demo_mode !== false);
          setMaintenanceMode(json.data.maintenance_mode === true);
          setPublicLogin(json.data.public_login_enabled !== false);
          setTimeZone(String(json.data.time_zone ?? ""));
          setZoneDraft(String(json.data.time_zone ?? ""));
          setInstallAddress(String(json.data.install_address ?? ""));
          setAddressDraft(String(json.data.install_address ?? ""));
        }
      })
      .catch(() => setError("Could not load system modes."))
      .finally(() => setLoaded(true));
  }, []);

  /** VBA calls the address and says what answered. Never stops a save: it only tells. */
  const checkAddress = async (address: string) => {
    setChecking(true);
    setAddressCheck(null);
    try {
      const res = await fetch("/api/settings/install-address/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data) setAddressCheck(json.data);
      else setAddressCheck({ address, result: "refused", detail: json?.error?.message ?? "The address could not be checked." });
    } catch {
      setAddressCheck({ address, result: "refused", detail: "The address could not be checked: network error." });
    } finally {
      setChecking(false);
    }
  };

  const persist = async (next: {
    demo_mode?: boolean;
    maintenance_mode?: boolean;
    public_login_enabled?: boolean;
    time_zone?: string;
    install_address?: string;
  }) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/system", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        setError(payload?.error?.message ?? "Save failed.");
        return;
      }
      const json = await res.json();
      setDemoMode(json.data.demo_mode !== false);
      setMaintenanceMode(json.data.maintenance_mode === true);
      setPublicLogin(json.data.public_login_enabled !== false);
      setTimeZone(String(json.data.time_zone ?? ""));
      setZoneDraft(String(json.data.time_zone ?? ""));
      setInstallAddress(String(json.data.install_address ?? ""));
      setAddressDraft(String(json.data.install_address ?? ""));
      // A newly saved address is tried at once, so a wrong one is seen now and not in a mail.
      if (next.install_address !== undefined) {
        if (json.data.install_address) void checkAddress(String(json.data.install_address));
        else setAddressCheck(null);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PanelShell summary="Control what visitors see on the public site." badge="Site">
      <div className="space-y-6">
        <DemoSampleSwitch
          demoOn={demoMode}
          persistDemo={async (on) => {
            await persist({ demo_mode: on });
          }}
        />
        <Separator />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-lg space-y-1">
            <p className="text-sm font-medium">Maintenance mode</p>
            <p className="text-sm text-muted-foreground">
              Replaces the public homepage with a paused notice. Operators can
              still sign in and turn this off.
            </p>
          </div>
          <BooleanSwitch
            checked={maintenanceMode}
            onChange={(next) => {
              setMaintenanceMode(next);
              void persist({ maintenance_mode: next });
            }}
            label={maintenanceMode ? "On" : "Off"}
            labelSide="start"
          />
        </div>
        <Separator />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-lg space-y-1">
            <p className="text-sm font-medium">Public sign-in</p>
            <p className="text-sm text-muted-foreground">
              Show Sign In on the visitor homepage. Turn off to hide it from
              the public site. Operators can still open the login page directly
              if they know the address.
            </p>
          </div>
          <BooleanSwitch
            checked={publicLogin}
            onChange={(next) => {
              setPublicLogin(next);
              void persist({ public_login_enabled: next });
            }}
            label={publicLogin ? "Visible" : "Hidden"}
            labelSide="start"
          />
        </div>
        <Separator />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-lg space-y-1">
            <p className="text-sm font-medium">Time zone</p>
            <p className="text-sm text-muted-foreground">
              The zone of this business, for example America/New_York. A new statistic takes it as
              its Time zone, and reads its Start datetime and steps there. Changing it here does not
              move existing statistics: each keeps its own Time zone, which you change on the statistic.
            </p>
          </div>
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!isTimeZone(zoneDraft.trim())) {
                setError("Pick a zone from the list.");
                return;
              }
              void persist({ time_zone: zoneDraft.trim() });
            }}
          >
            <TimeZoneSelect
              ariaLabel="Install time zone"
              className="h-8 w-60 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              value={zoneDraft}
              onChange={setZoneDraft}
            />
            <Button type="submit" size="sm" disabled={saving || zoneDraft.trim() === timeZone}>
              Save
            </Button>
          </form>
        </div>
        <Separator />
        <div className="flex flex-wrap items-start justify-between gap-4" data-install-address-block>
          <div className="max-w-lg space-y-1">
            <p className="text-sm font-medium">Address of this install</p>
            <p className="text-sm text-muted-foreground">
              Where people open this install, for example https://admin.example.com. Every link in
              mail starts with it: a welcome, a password reset, an e-mail confirmation, and mail VBA
              sends by itself (a backup that failed). VBA cannot know the address, so it is empty
              until it is set. While it is empty, a link in mail a person asked for starts with the
              address their request came to, and mail VBA sends by itself names the screen in words.
              Check has VBA call the address and say what answered.
            </p>
            {checking ? (
              <p className="text-sm text-muted-foreground" data-install-address-check="checking">Calling the address…</p>
            ) : addressCheck ? (
              <p
                className={addressCheck.result === "this_install" ? "text-sm text-emerald-700 dark:text-emerald-400" : "text-sm text-amber-700 dark:text-amber-400"}
                data-install-address-check={addressCheck.result}
                role="status"
              >
                {addressCheck.address}: {addressCheck.detail}
              </p>
            ) : null}
          </div>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void persist({ install_address: addressDraft.trim() });
            }}
          >
            <input
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              aria-label="Address of this install"
              data-install-address
              placeholder="https://"
              className="h-8 w-72 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              value={addressDraft}
              onChange={(e) => setAddressDraft(e.target.value)}
            />
            <Button type="button" size="sm" variant="outline" onClick={() => setAddressDraft(window.location.origin)} data-install-address-here>
              Use this address
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={checking || addressDraft.trim() === ""}
              onClick={() => void checkAddress(addressDraft.trim())}
              data-install-address-check-button
            >
              Check
            </Button>
            <Button type="submit" size="sm" disabled={saving || addressDraft.trim() === installAddress} data-install-address-save>
              Save
            </Button>
          </form>
        </div>
        {!loaded || saving ? (
          <p className="text-xs text-muted-foreground">{saving ? "Saving…" : "Loading…"}</p>
        ) : null}
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Hard-refresh the public homepage after a change. Brand color for this
          instance is {brand.brand_color}.
        </p>
      </div>
    </PanelShell>
  );
}

/** The section the address names (`?tab=`), "modes" when it names none. No side effects: read at every render. */
function tabInAddress(): SettingsTab {
  const q = new URLSearchParams(window.location.search).get("tab");
  return q && TABS.some((t) => t.id === q) ? (q as SettingsTab) : "modes";
}

/** An old address of a section that moved to another page: go there. */
function leaveForMovedSection() {
  const params = new URLSearchParams(window.location.search);
  const q = params.get("tab");
  if (q === "records") window.location.replace("/records-editor");
  else if (q === "users") window.location.replace("/users");
  else if (q && MOVED_TO_PAGE_BUILDER[q]) {
    const sub = params.get("sub");
    const dest = MOVED_TO_PAGE_BUILDER[q];
    window.location.replace(sub ? `${dest}${dest.includes("?") ? "&" : "?"}sub=${sub}` : dest);
  }
}

function writeSettingsSearch(tab: SettingsTab) {
  const url = new URL(window.location.href);
  url.searchParams.set("tab", tab);
  url.searchParams.delete("sub");
  const next = `${url.pathname}${url.search}`;
  if (next !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(null, "", next);
  }
}

const neverChanges = () => () => undefined;

export default function SettingsPage() {
  // 1.0.40: the server cannot see `?tab=`, so it paints Modes; the browser then shows the section the
  // address names. Read this way (not as the state's first value) the first paint matches the
  // server's, which a reload on another section did not.
  const fromAddress = useSyncExternalStore<SettingsTab>(neverChanges, tabInAddress, () => "modes");
  const [picked, setPicked] = useState<SettingsTab | null>(null);
  const tab = picked ?? fromAddress;
  const [retentionSub, setRetentionSub] = useState("configuration");
  const brand = useBrand();

  useEffect(() => {
    leaveForMovedSection();
  }, []);
  const pick = (next: SettingsTab) => {
    setPicked(next);
    writeSettingsSearch(next);
  };

  return (
    <AppShell>
      <div className="space-y-3">
        <PageHeader
          title="Settings"
          subtitle="System modes, appearance, e-mail delivery, API, and data retention. Site chrome lives under Page Builder."
          accent={brand.brand_color}
          tabs={TABS}
          tabsValue={tab}
          onTabChange={(id) => pick(id as SettingsTab)}
          tabsAriaLabel="Settings sections"
        />

        {tab === "modes" && (
          <div role="tabpanel" className="space-y-3">
            <SubTabBar
              items={[{ id: "configuration", label: "Configuration" }]}
              activeId="configuration"
              accent={brand.brand_color}
              onSelect={() => undefined}
              ariaLabel="Modes sub-sections"
            />
            <SystemPanel />
          </div>
        )}

        {tab === "appearance" && (
          <div role="tabpanel" className="space-y-3">
            <SubTabBar
              items={[{ id: "configuration", label: "Configuration" }]}
              activeId="configuration"
              accent={brand.brand_color}
              onSelect={() => undefined}
              ariaLabel="Appearance sub-sections"
            />
            <AppearancePanel />
          </div>
        )}

        {tab === "email" && (
          <div role="tabpanel" className="space-y-3">
            <SubTabBar
              items={[{ id: "configuration", label: "Configuration" }]}
              activeId="configuration"
              accent={brand.brand_color}
              onSelect={() => undefined}
              ariaLabel="E-Mail Delivery sub-sections"
            />
            <EmailDeliveryPanel />
          </div>
        )}

        {tab === "api" && (
          <div role="tabpanel" className="space-y-3">
            <SubTabBar
              items={[{ id: "configuration", label: "Configuration" }]}
              activeId="configuration"
              accent={brand.brand_color}
              onSelect={() => undefined}
              ariaLabel="API sub-sections"
            />
            <PanelShell
              summary="HTTP API for this version. Agents and operators use the same catalog. Open JSON index for the machine-readable map."
              badge="API"
            >
              <ApiDocsPanel />
            </PanelShell>
          </div>
        )}

        {tab === "retention" && (
          <div className="space-y-3">
            <SubTabBar
              items={RETENTION_SUBS}
              activeId={retentionSub}
              accent={brand.brand_color}
              onSelect={setRetentionSub}
              ariaLabel="Data retention sub-sections"
            />
            {retentionSub === "configuration" && <DataRetentionPanel />}
            {retentionSub === "mail" && <MailLogPanel />}
            {retentionSub === "requests" && <RequestLogPanel />}
          </div>
        )}
      </div>
    </AppShell>
  );
}
