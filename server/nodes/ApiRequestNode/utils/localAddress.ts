/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isIpAddress, isLocalIp} from "../../../../shared/localAddress.ts";
import {errorMessage} from "../../../../shared/utils.ts";


export type ResolveHost = (host: string) => Promise<string[]>;

/** One DNS question: a host name's IPv4 (A) or IPv6 (AAAA) addresses. Replaced in tests. */
export type DnsLookup = (host: string, type: "A" | "AAAA") => Promise<string[]>;

const denoLookup: DnsLookup = (host, type) => Deno.resolveDns(host, type);

/**
 * Every address DNS gives for `host`, IPv4 and IPv6: none when DNS says the name doesn't exist. A lookup that fails
 * (offline, no DNS server answering, a network where only a proxy resolves names) throws instead: it tells nothing
 * about the name, and taking it as "unknown, so local" would refuse every public site.
 */
export async function resolveHostAddresses (host: string, lookup: DnsLookup = denoLookup): Promise<string[]> {
    const lookups = await Promise.allSettled([lookup(host, "A"), lookup(host, "AAAA")]);
    const addresses = lookups.flatMap(result => (result.status === "fulfilled" ? result.value : []));
    const failed = lookups.find((result): result is PromiseRejectedResult => result.status === "rejected" && !(result.reason instanceof Deno.errors.NotFound));

    if (addresses.length === 0 && failed) throw new Error(`Couldn't look up ${host} to check whether it's a local address: ${errorMessage(failed.reason)}`);

    return addresses;
}

/**
 * The address to call `url` at, or null when it leads to this machine or its network. An IP address is judged as it
 * is, a name by every address DNS gives for it, and called at the first, an IPv4 one when there is one: DNS can give
 * fetch a local address when it looks the name up again (DNS rebinding). A name DNS doesn't know counts as local:
 * fetch can still reach it through the hosts file, mDNS or a network's own names.
 */
export async function publicAddress (url: URL, resolve: ResolveHost = resolveHostAddresses): Promise<string | null> {
    const host = url.hostname.replace(/^\[|\]$/g, "");

    if (isIpAddress(host)) return isLocalIp(host) ? null : host;

    if (/(^|\.)localhost$/i.test(host)) return null;

    const addresses = await resolve(host);

    return addresses.length === 0 || addresses.some(isLocalIp) ? null : addresses[0];
}
