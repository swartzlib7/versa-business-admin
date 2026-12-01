"use client";

/**
 * What is wrong now that an administrator should know (1.0.42, lib/alerts/admin-alerts.ts): one
 * line each at the top of every page, with the screen where it is put right. Asked for when the
 * page opens, once a minute, when the window is looked at again, and when a screen says what it
 * shows may have changed. Nobody but an administrator is sent any line.
 */
import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import type { AdminAlert } from "@/lib/alerts/admin-alerts";

/** A screen sends this on `window` after it changed, or read, something an alert is about. */
export const ALERTS_CHANGED = "vba-alerts-changed";

async function fetchAlerts(): Promise<AdminAlert[] | null> {
  try {
    const res = await fetch("/api/alerts", { credentials: "include" });
    if (!res.ok) return res.status === 401 ? [] : null;
    const json = (await res.json()) as { data?: AdminAlert[] };
    return json.data ?? [];
  } catch {
    return null;
  }
}

export function AdminAlerts() {
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);

  useEffect(() => {
    let live = true;
    // A request that did not get through leaves the lines as they are.
    const ask = () => void fetchAlerts().then((got) => (live && got ? setAlerts(got) : undefined));
    const seen = () => (document.visibilityState === "visible" ? ask() : undefined);
    ask();
    const timer = setInterval(ask, 60_000);
    document.addEventListener("visibilitychange", seen);
    window.addEventListener(ALERTS_CHANGED, ask);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener(ALERTS_CHANGED, ask);
    };
  }, []);

  if (!alerts.length) return null;
  return (
    <div role="alert" className="border-b border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm lg:px-6" data-admin-alerts={alerts.length}>
      {alerts.map((alert) => (
        <p key={alert.key} className="flex gap-3 [overflow-wrap:anywhere]" data-admin-alert={alert.key}>
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <span>
            {alert.text}{" "}
            {/* A plain link: Settings reads its section from the address when the page loads. */}
            <a href={alert.href} className="font-medium underline underline-offset-2">
              {alert.link}
            </a>
          </span>
        </p>
      ))}
    </div>
  );
}
