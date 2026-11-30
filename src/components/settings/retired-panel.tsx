"use client";

/**
 * Records Editor → Retired (1.0.36, state_upgradability.md §11): everything that is hidden on this
 * install and why, from GET /api/catalog/retired. Read only: a release retires and removes, an
 * admin checks here what is still held before and after an upgrade.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import type { LifecycleReport } from "@/lib/catalog/lifecycle";

const th = "px-4 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground";
const td = "px-4 py-2 align-top";

function Section({ id, title, lead, count, children }: { id: string; title: string; lead: string; count: number; children: ReactNode }) {
  return (
    <Card data-retired-section={id}>
      <CardContent className="space-y-3 p-0 pb-2">
        <div className="space-y-1 px-4 pt-4">
          <p className="text-sm font-semibold">
            {title} <span className="font-normal text-muted-foreground">· {count}</span>
          </p>
          <p className="text-sm text-muted-foreground">{lead}</p>
        </div>
        {count ? <div className="overflow-x-auto">{children}</div> : <p className="px-4 pb-2 text-sm text-muted-foreground">None.</p>}
      </CardContent>
    </Card>
  );
}

const what = (kind: string) => (kind === "record_type" ? "Record type" : kind === "value_set" ? "Picklist" : kind === "value" ? "Picklist value" : "Field");

export function RetiredPanel() {
  const [report, setReport] = useState<LifecycleReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/catalog/retired", { credentials: "include", signal: controller.signal })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as { data?: LifecycleReport; error?: { message?: string } } | null;
        if (!res.ok || !json?.data) setError(json?.error?.message ?? `The list did not load (${res.status}).`);
        else setReport(json.data);
      })
      .catch((err) => {
        if ((err as Error)?.name !== "AbortError") setError("The list did not load.");
      });
    return () => controller.abort();
  }, []);

  if (error) return <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>;
  if (!report) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div role="tabpanel" className="space-y-3" data-retired-panel>
      <Section
        id="retired"
        title="Retired, waiting to be removed"
        count={report.retired.length}
        lead="Hidden because something replaced it. One that nothing uses any more is removed by a later release, and a save may no longer set it. One that VBA still reads or writes stays until that part of VBA is changed."
      >
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className={th}>Where</th>
              <th className={th}>What</th>
              <th className={th}>Retired in</th>
              <th className={th}>Use now</th>
              <th className={th}>Still used by</th>
              <th className={th + " text-right"}>Records holding a value</th>
            </tr>
          </thead>
          <tbody>
            {report.retired.map((row) => (
              <tr key={`${row.kind}:${row.object}:${row.api_name}`} className="border-b border-border/60" data-retired-row={`${row.object}.${row.api_name}`}>
                <td className={td}>
                  {row.object_label}
                  <span className="block font-mono text-xs text-muted-foreground">{row.object}</span>
                </td>
                <td className={td}>
                  <span className="font-medium">{row.label}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{row.api_name}</span>
                </td>
                <td className={td}>{row.retired_in}</td>
                <td className={td + " max-w-xs text-muted-foreground"}>{row.use}</td>
                <td className={td + " max-w-xs text-muted-foreground"} data-retired-used>
                  {row.unused ? (
                    <span className="text-foreground">Nothing. Ready to remove.</span>
                  ) : (
                    [row.read_by ? `Read: ${row.read_by}.` : "", row.written_by ? `Written: ${row.written_by}.` : ""].filter(Boolean).join(" ")
                  )}
                </td>
                <td className={td + " text-right tabular-nums"} data-retired-holding>
                  {row.holding === null ? "—" : row.holding}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section
        id="internal"
        title="Kept off the screens on purpose"
        count={report.internal.length}
        lead="Working fields that VBA fills in itself. They are not leftovers and are not removed."
      >
        <table className="w-full min-w-[700px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className={th}>Where</th>
              <th className={th}>Field</th>
              <th className={th}>Why it is hidden</th>
            </tr>
          </thead>
          <tbody>
            {report.internal.map((row) => (
              <tr key={`${row.object}:${row.api_name}`} className="border-b border-border/60">
                <td className={td}>{row.object_label}</td>
                <td className={td}>
                  <span className="font-medium">{row.label}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{row.api_name}</span>
                </td>
                <td className={td + " text-muted-foreground"}>{row.why}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section
        id="hidden_here"
        title="Hidden on this install"
        count={report.hidden_here.length}
        lead="Fields someone hid here in Records Editor. Show one again from the Field tab. A release does not remove them."
      >
        <table className="w-full min-w-[700px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className={th}>Where</th>
              <th className={th}>Field</th>
              <th className={th}>Comes with VBA</th>
            </tr>
          </thead>
          <tbody>
            {report.hidden_here.map((row) => (
              <tr key={`${row.object}:${row.api_name}`} className="border-b border-border/60">
                <td className={td}>{row.object_label}</td>
                <td className={td}>
                  <span className="font-medium">{row.label}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{row.api_name}</span>
                </td>
                <td className={td + " text-muted-foreground"}>{row.shipped ? "Yes" : "No, made on this install"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section
        id="removed"
        title="Removed by a release"
        count={report.removed.length}
        lead="Gone for good. On the first start of the release that removed them, the values records still held were saved to a file in .data/removed and taken out of the records."
      >
        <table className="w-full min-w-[800px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className={th}>Where</th>
              <th className={th}>What</th>
              <th className={th}>Removed in</th>
              <th className={th}>Why, and what to use</th>
            </tr>
          </thead>
          <tbody>
            {report.removed.map((row) => (
              <tr key={`${row.kind}:${row.object}:${row.api_name}`} className="border-b border-border/60" data-removed-row={`${row.object}.${row.api_name}`}>
                <td className={td}>{row.object_label}</td>
                <td className={td}>
                  <span className="font-medium">{row.label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {what(row.kind)} · <span className="font-mono">{row.api_name}</span>
                  </span>
                </td>
                <td className={td}>{row.removed_in}</td>
                <td className={td + " max-w-md text-muted-foreground"}>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section
        id="steps"
        title="Upgrade steps"
        count={report.steps.length}
        lead={
          "Work a release does once on an install, on its first start. " +
          (report.oldest_upgrade_from
            ? `Installs older than ${report.oldest_upgrade_from} must upgrade to it first; steps from before it are deleted from VBA.`
            : "The oldest version an install may upgrade from is not set yet, so no step has been deleted from VBA.")
        }
      >
        <table className="w-full min-w-[700px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className={th}>Added in</th>
              <th className={th}>What it does</th>
              <th className={th}>On this install</th>
            </tr>
          </thead>
          <tbody>
            {report.steps.map((row) => (
              <tr key={row.key} className="border-b border-border/60" data-step-row={row.key}>
                <td className={td}>{row.since}</td>
                <td className={td}>
                  {row.what}
                  <span className="block font-mono text-xs text-muted-foreground">{row.key}</span>
                </td>
                <td className={td} data-step-done>
                  {row.done ? "Done" : "Not run yet"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
