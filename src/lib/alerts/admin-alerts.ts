/**
 * What the app tells every administrator at the top of each page (1.0.42): a thing that is wrong
 * now and that nobody would otherwise see until they open the screen it is on. Worked out when
 * asked, from what the install holds; nothing is stored, so there is no list that grows. A line
 * goes when its cause does. GET /api/alerts; shown by components/shell/admin-alerts.tsx.
 *
 * A new alert is one more source in `adminAlerts`.
 */

export type AdminAlert = {
  /** Names the alert (stable, for the screen and for tests). */
  key: string;
  /** One or two sentences: what is wrong. */
  text: string;
  /** The screen where it is put right, and the words of the link to it. */
  href: string;
  link: string;
};

export async function adminAlerts(): Promise<AdminAlert[]> {
  const { backupAlerts } = await import("@/lib/retention/backup-alert");
  // 1.0.49 (OI-54): an Integration that has stopped, and mail that did not go.
  const { otherAlerts } = await import("@/lib/alerts/other-alerts");
  // 1.0.50 (OI-65): a label a release brought that a field of this install already had.
  const { labelAlerts } = await import("@/lib/alerts/label-alerts");
  return [...(await backupAlerts()), ...(await otherAlerts()), ...(await labelAlerts())];
}
