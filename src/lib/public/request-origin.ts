import { headers } from "next/headers";
import { installAddress } from "@/lib/settings/install-address";

/** The public origin of the current request, honoring a reverse proxy's forwarded host and protocol. */
export async function requestOrigin(): Promise<string> {
  const list = await headers();
  const host = (list.get("x-forwarded-host") ?? list.get("host") ?? "localhost").split(",")[0].trim();
  const forwarded = list.get("x-forwarded-proto")?.split(",")[0].trim();
  const local = /^(localhost|127\.|\[::1\])/.test(host);
  const proto = forwarded || (local ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * The address a link in mail starts with (1.0.49, OI-58): the address of this install when it is
 * set (Settings → Modes), else the address the request came to. Before 1.0.49 a welcome, a password
 * reset and an e-mail confirmation always took it from the request, so behind a proxy that passes
 * no forwarded host the link could name an address nobody can open, and a request could name any
 * host it liked for the link. With the address set, neither can happen.
 */
export async function mailLinkOrigin(): Promise<string> {
  return installAddress() || (await requestOrigin());
}
