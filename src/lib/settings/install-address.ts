/**
 * The address people open this install at (1.0.43, state_data_retention.md §3 "Backups",
 * decision R8). Mail VBA sends by itself has no request to read the address from (a backup
 * that failed at night), so its link comes from this setting. Mail sent while a request is
 * served (a welcome, a password reset) keeps reading the request (public/request-origin.ts).
 *
 * Empty until an administrator sets it (Settings → Modes): VBA cannot know it. Such mail then
 * names the screen in words.
 */
import { getSiteSettingsFixture } from "@/lib/fixtures/site-settings";

/**
 * What a typed address is stored as: scheme and host (and port), nothing after it. "" clears
 * the setting. Returns why it cannot be, when it cannot.
 */
export function readInstallAddress(raw: unknown): { value: string } | { problem: string } {
  if (typeof raw !== "string") return { problem: 'install_address is text: an address such as https://admin.example.com, or "" for none.' };
  const typed = raw.trim();
  if (!typed) return { value: "" };
  let url: URL;
  try {
    url = new URL(typed);
  } catch {
    return { problem: `"${typed}" is not an address. Write it as it shows in the browser, starting with https:// or http://.` };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { problem: "The address starts with https:// or http://." };
  if (url.username || url.password) return { problem: "The address must not hold a user name or a password." };
  if (url.pathname.replace(/\/+$/, "") || url.search || url.hash) {
    return { problem: `Give the address up to the host (and port) only, for example ${url.origin}: VBA adds the page itself.` };
  }
  return { value: url.origin };
}

/** The stored address, "" when none is set. No trailing slash. */
export function installAddress(): string {
  const stored = getSiteSettingsFixture().install_address;
  if (typeof stored !== "string") return "";
  const read = readInstallAddress(stored);
  return "value" in read ? read.value : "";
}
