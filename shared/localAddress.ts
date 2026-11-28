/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// Used by the backend, which decides what is local, and by the app, which shows the local-address switch where an
// address is plainly local.

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function ipv4Number (ip: string): number | undefined {
    const parts = IPV4.exec(ip)?.slice(1).map(Number);

    if (!parts || parts.some(part => part > 255)) return undefined;

    return parts.reduce((number, part) => number * 256 + part, 0);
}

/** IPv4 ranges off the public internet: this machine, private networks, link-local, carrier NAT, multicast, reserved. */
const LOCAL_IPV4_RANGES = ([
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.168.0.0", 16],
    ["224.0.0.0", 3],
] as const).map(([base, bits]) => ({size: 2 ** (32 - bits), base: ipv4Number(base)!}));

const isLocalIpv4 = (ip: number) => LOCAL_IPV4_RANGES.some(({size, base}) => Math.floor(ip / size) === Math.floor(base / size));

// As a URL writes it: lower case, zeros left out, an IPv4 tail in hex. Undefined when it isn't an IPv6 address.
function canonicalIpv6 (ip: string): string | undefined {
    try {
        return new URL(`http://[${ip}]/`).hostname.slice(1, -1);
    } catch {
        return undefined;
    }
}

// An IPv4 address carried in IPv6 (::ffff:7f00:1 is 127.0.0.1), or in the NAT64 prefix 64:ff9b::/96, which a NAT64
// gateway turns back into that IPv4 address: judged as the IPv4 address it carries.
const EMBEDDED_IPV4 = /^(?:::(?:ffff:)?|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/;

// Unspecified and loopback, unique local (fc00::/7), link-local and the old site-local (fe80::/9), multicast (ff00::/8),
// and NAT64's local-use prefix (64:ff9b:1::/48).
const LOCAL_IPV6 = [/^::1?$/, /^f[cd][0-9a-f]{2}:/, /^fe[89a-f][0-9a-f]:/, /^ff[0-9a-f]{2}:/, /^64:ff9b:1:/];

function isLocalIpv6 (ip: string): boolean {
    const embedded = EMBEDDED_IPV4.exec(ip);

    if (embedded) return isLocalIpv4(parseInt(embedded[1], 16) * 65536 + parseInt(embedded[2], 16));

    return LOCAL_IPV6.some(range => range.test(ip));
}

/** Whether `host` (a URL's hostname, IPv6 with or without brackets) is an IP address rather than a name. */
export const isIpAddress = (host: string) => ipv4Number(host) !== undefined || host.includes(":");

/** Whether `address` is an IP address (v4 or v6) off the public internet. False for anything that isn't an IP address. */
export function isLocalIp (address: string): boolean {
    const ipv4 = ipv4Number(address);

    if (ipv4 !== undefined) return isLocalIpv4(ipv4);

    const ipv6 = canonicalIpv6(address.replace(/^\[|\]$/g, ""));

    return ipv6 !== undefined && isLocalIpv6(ipv6);
}

// localhost, a name without a dot, and the endings networks give their own names.
const LOCAL_NAME = /(^|\.)(localhost|local|lan|internal|home\.arpa)$|^[^.]+$/i;

/**
 * Whether `host` is plainly local: a local IP address, or a name only this computer or its network knows. A name such
 * as nas.example.com can lead to a local address too: only a DNS lookup tells, which the backend does.
 */
export function isPlainlyLocalHost (host: string): boolean {
    const bare = host.replace(/^\[|\]$/g, "");

    return isIpAddress(bare) ? isLocalIp(bare) : LOCAL_NAME.test(bare);
}
