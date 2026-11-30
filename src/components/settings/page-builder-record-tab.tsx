"use client";

import { ZoneConfigView, type ZoneConfig, type ZoneTab } from "@/components/zones/zone-config-view";
import { theme } from "@/lib/theme";

const envAccent = theme.scene.environmentalColor ?? "#f97316";

function soft(hex: string, alpha = "22") {
  if (hex.startsWith("#") && hex.length === 7) return hex + alpha;
  return hex;
}

export type ElementsSubKind = "pairings" | "render-drivers";

const TABS: Record<
  ElementsSubKind,
  {
    api: string;
    label: string;
    summary: string;
    parentKind: "environment" | "faculty";
    parentApiName: string;
    structure: "list" | "header_lines";
  }
> = {
  pairings: {
    api: "driver_pairing",
    label: "Elements",
    summary: "Which records a driver shows: one record, a filter, or all. One Element per driver and selection. How it is displayed is set on each Cell that places it. Select a row to preview it. An Element that is not Active paints nothing, and one a Cell still places cannot be deleted.",
    parentKind: "environment",
    parentApiName: "custom",
    structure: "list",
  },
  "render-drivers": {
    api: "render_driver",
    label: "Rendering Drivers",
    summary: "How records of one type are painted. One driver per record type; its Render outputs are in its code. Click a row to edit its name and status. Code key and Record type are owned by the code.",
    parentKind: "environment",
    parentApiName: "custom",
    structure: "list",
  },
};

export function PageBuilderRecordTab({
  kind,
}: {
  kind: ElementsSubKind;
}) {
  const spec = TABS[kind];
  const tab: ZoneTab = {
    // Do not use a hub sphere id (knowledge/locations/…). That loaded the
    // Environment 3D twin on every Elements sub-tab.
    id: spec.api,
    label: spec.label,
    summary: spec.summary,
    presentation: "listing",
    structure: spec.structure,
    fields: [
      { label: "Name", placeholder: "Name" },
      { label: "Status", placeholder: "Status" },
    ],
    relations: [],
    recordTypeApiName: spec.api,
    objectApiName: spec.api,
    parentKind: spec.parentKind,
    parentApiName: spec.parentApiName,
  };
  const config: ZoneConfig = {
    id: "environment",
    title: spec.label,
    subtitle: spec.summary,
    accent: envAccent,
    accentSoft: soft(envAccent),
    tabs: [tab],
  };
  return (
    <ZoneConfigView
      config={config}
      chrome="embed"
      showTwin={kind === "pairings"}
    />
  );
}
