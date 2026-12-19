import { lookup as resolveHost } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

export const USER_AGENT = "LocalIPTV/0.1";

const MAX_REDIRECTS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

interface BlockedRange {
  family: "ipv4" | "ipv6";
  address: string;
  prefix: number;
}

const BLOCKED_RANGES: readonly BlockedRange[] = [
  { family: "ipv4", address: "0.0.0.0", prefix: 8 },
  { family: "ipv4", address: "10.0.0.0", prefix: 8 },
  { family: "ipv4", address: "100.64.0.0", prefix: 10 },
  { family: "ipv4", address: "127.0.0.0", prefix: 8 },
  { family: "ipv4", address: "169.254.0.0", prefix: 16 },
  { family: "ipv4", address: "172.16.0.0", prefix: 12 },
  { family: "ipv4", address: "192.0.0.0", prefix: 24 },
  { family: "ipv4", address: "192.168.0.0", prefix: 16 },
  { family: "ipv4", address: "198.18.0.0", prefix: 15 },
  { family: "ipv4", address: "224.0.0.0", prefix: 4 },
  { family: "ipv4", address: "240.0.0.0", prefix: 4 },
  { family: "ipv6", address: "::", prefix: 128 },
  { family: "ipv6", address: "::1", prefix: 128 },
  { family: "ipv6", address: "64:ff9b::", prefix: 96 },
  { family: "ipv6", address: "fc00::", prefix: 7 },
  { family: "ipv6", address: "fe80::", prefix: 10 },
  { family: "ipv6", address: "ff00::", prefix: 8 },
  { family: "ipv6", address: "2001:db8::", prefix: 32 },
];

const blockList = new BlockList();
for (const range of BLOCKED_RANGES) {
  blockList.addSubnet(range.address, range.prefix, range.family);
}

const MAPPED_IPV4_PATTERN = /^\[?::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]?$/;

/**
 * Converts an IPv4-mapped IPv6 address (for example ::ffff:10.0.0.1) to dotted IPv4 form.
 * Returns null when the address is not IPv4-mapped.
 */
function unmapIpv4(address: string): string | null {
  const normalized = new URL(`http://[${address}]`).hostname.toLowerCase();
  const match = MAPPED_IPV4_PATTERN.exec(normalized);
  if (match === null) {
    return null;
  }
  const high = Number.parseInt(match[1] ?? "", 16);
  const low = Number.parseInt(match[2] ?? "", 16);
  return [high >> 8, high & 0xff, low >> 8, low & 0xff].join(".");
}

/** True for loopback, private, link-local, metadata, multicast and reserved addresses. Non-IP input is blocked. */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    return blockList.check(address, "ipv4");
  }
  if (family === 6) {
    const embeddedIpv4 = unmapIpv4(address);
    if (embeddedIpv4 !== null) {
      return blockList.check(embeddedIpv4, "ipv4");
    }
    return blockList.check(address, "ipv6");
  }
  return true;
}

// Connections go through this dispatcher. Each DNS result is checked at connect time,
// and the connection uses the checked address. This closes the window for DNS rebinding.
const dispatcher = new Agent({
  connect: {
    lookup: (hostname, options, callback) => {
      resolveHost(hostname, { all: true, verbatim: true })
        .then((addresses) => {
          const first = addresses[0];
          if (first === undefined || addresses.some((entry) => isBlockedAddress(entry.address))) {
            callback(new UnsafeUrlError(`Host ${hostname} resolves to a blocked address`), "", 0);
            return;
          }
          if (options.all === true) {
            callback(null, addresses);
            return;
          }
          callback(null, first.address, first.family);
        })
        .catch((error: unknown) => {
          callback(error instanceof Error ? error : new Error(String(error)), "", 0);
        });
    },
  },
});

/** Parses a URL and rejects non-http(s) schemes, embedded credentials and blocked literal IPs. */
export function parseSafeHttpUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UnsafeUrlError("The URL is not valid");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeUrlError("Only http and https URLs are allowed");
  }
  if (url.username !== "" || url.password !== "") {
    throw new UnsafeUrlError("URLs with embedded credentials are not allowed");
  }

  const host = url.hostname.replace(/^\[(.*)\]$/, "$1");
  if (isIP(host) !== 0 && isBlockedAddress(host)) {
    throw new UnsafeUrlError("Requests to private or local addresses are not allowed");
  }

  return url;
}

export type SafeResponse = Awaited<ReturnType<typeof undiciFetch>>;

/**
 * Fetches an http(s) URL with the SSRF guard applied to the initial URL and every redirect.
 * Redirects are followed manually, up to MAX_REDIRECTS hops.
 */
export async function safeFetch(rawUrl: string, signal: AbortSignal): Promise<SafeResponse> {
  let target = parseSafeHttpUrl(rawUrl);

  for (let redirects = 0; ; redirects += 1) {
    const response = await undiciFetch(target, {
      dispatcher,
      redirect: "manual",
      signal,
      headers: { "user-agent": USER_AGENT, accept: "*/*" },
    });

    const location = response.headers.get("location");
    if (!REDIRECT_STATUSES.has(response.status) || location === null) {
      return response;
    }

    await response.body?.cancel();
    if (redirects >= MAX_REDIRECTS) {
      throw new UnsafeUrlError("Too many redirects");
    }
    target = parseSafeHttpUrl(new URL(location, target).toString());
  }
}
