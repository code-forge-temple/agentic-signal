/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {DnsLookup, publicAddress, resolveHostAddresses} from "./localAddress.ts";
import {errorMessage} from "../../../../shared/utils.ts";
import {isLocalIp, isPlainlyLocalHost} from "../../../../shared/localAddress.ts";

// Hand-rolled, like keyedLock.test.ts: the server has no test dependencies.
function assertEquals<T> (actual: T, expected: T, label = ""): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);

    if (a !== b) throw new Error(`${label}: expected ${b}, got ${a}`);
}

const LOCAL_IPS = [
    "127.0.0.1", "127.255.255.254", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.10", "169.254.169.254",
    "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fd12:3456::1", "fc00::1", "fe80::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:192.168.0.1", "0:0:0:0:0:0:0:1",
    // NAT64 carrying 192.168.1.1, NAT64's local-use prefix, the old site-local, multicast.
    "64:ff9b::c0a8:101", "64:ff9b::192.168.1.1", "64:ff9b:1::a", "fec0::1", "ff02::1",
];

const PUBLIC_IPS = [
    "8.8.8.8", "130.14.29.110", "172.32.0.1", "172.15.255.255", "100.128.0.1", "2001:4860:4860::8888", "fc::1", "::ffff:8.8.8.8",
    // NAT64 carrying 8.8.8.8; "ff::1" is 00ff::1, not multicast.
    "64:ff9b::808:808", "ff::1",
];

Deno.test("isLocalIp: this machine, private networks, link-local and reserved ranges are local", () => {
    for (const ip of LOCAL_IPS) assertEquals(isLocalIp(ip), true, ip);
});

Deno.test("isLocalIp: public addresses, and text that isn't an IP address, are not", () => {
    for (const ip of [...PUBLIC_IPS, "example.com", "256.1.1.1", ""]) assertEquals(isLocalIp(ip), false, ip);
});

Deno.test("isPlainlyLocalHost: local IPs, localhost, dotless names and network endings, IPv6 with or without brackets", () => {
    for (const host of ["localhost", "app.localhost", "nas", "printer.local", "nas.lan", "db.internal", "pi.home.arpa", "192.168.1.10", "[::1]", "::1"]) {
        assertEquals(isPlainlyLocalHost(host), true, host);
    }
});

Deno.test("isPlainlyLocalHost: public IPs and ordinary names are not, though DNS may still find them local", () => {
    for (const host of ["api.fda.gov", "8.8.8.8", "[2001:4860:4860::8888]", "nas.example.com", "localhost.example.com"]) {
        assertEquals(isPlainlyLocalHost(host), false, host);
    }
});

const resolving = (answers: Record<string, string[]>) => (host: string) => Promise.resolve(answers[host] ?? []);

Deno.test("publicAddress: judges an IP address as it is, without asking DNS", async () => {
    const neverCalled = () => Promise.reject(new Error("DNS asked"));

    assertEquals(await publicAddress(new URL("http://127.0.0.1:8080/x"), neverCalled), null);
    assertEquals(await publicAddress(new URL("http://[::1]:11434/"), neverCalled), null);
    assertEquals(await publicAddress(new URL("https://8.8.8.8/"), neverCalled), "8.8.8.8");
    assertEquals(await publicAddress(new URL("http://[2001:4860:4860::8888]/"), neverCalled), "2001:4860:4860::8888");
    // The URL parser turns a decimal IPv4 address into dotted form first.
    assertEquals(await publicAddress(new URL("http://2130706433/"), neverCalled), null);
});

Deno.test("publicAddress: localhost names are local", async () => {
    assertEquals(await publicAddress(new URL("http://localhost:11434/"), resolving({})), null);
    assertEquals(await publicAddress(new URL("http://app.localhost/"), resolving({})), null);
});

Deno.test("publicAddress: a name is local when any address it resolves to is, or when DNS doesn't know it", async () => {
    const dns = resolving({"api.fda.gov": ["23.1.2.3"], "localtest.me": ["127.0.0.1"], "mixed.example": ["23.1.2.3", "10.0.0.5"]});

    assertEquals(await publicAddress(new URL("http://localtest.me/"), dns), null);
    assertEquals(await publicAddress(new URL("http://mixed.example/"), dns), null);
    assertEquals(await publicAddress(new URL("http://nas.lan/"), dns), null);
});

Deno.test("publicAddress: a public name is called at the first address DNS gave", async () => {
    const dns = resolving({"api.fda.gov": ["23.1.2.3", "23.1.2.4", "2600:1f18::1"]});

    assertEquals(await publicAddress(new URL("https://api.fda.gov/drug"), dns), "23.1.2.3");
});

// Answers per record type: a list of addresses, "none" (DNS: no such record) or "fail" (the lookup itself failed).
const dnsAnswering = (answers: Record<"A" | "AAAA", string[] | "none" | "fail">): DnsLookup => (_host, type) => {
    const answer = answers[type];

    if (answer === "none") return Promise.reject(new Deno.errors.NotFound("no records found"));

    if (answer === "fail") return Promise.reject(new Error("io error: connection refused"));

    return Promise.resolve(answer);
};

Deno.test("resolveHostAddresses: gives the addresses found, and none for a name DNS says doesn't exist", async () => {
    assertEquals(await resolveHostAddresses("api.fda.gov", dnsAnswering({A: ["40.39.81.222"], AAAA: "none"})), ["40.39.81.222"]);
    assertEquals(await resolveHostAddresses("nas.lan", dnsAnswering({A: "none", AAAA: "none"})), []);
});

Deno.test("resolveHostAddresses: gives IPv4 addresses first, so a public name is called at one of those", async () => {
    assertEquals(await resolveHostAddresses("api.fda.gov", dnsAnswering({A: ["40.39.81.222"], AAAA: ["2600:1f18::1"]})), ["40.39.81.222", "2600:1f18::1"]);
});

Deno.test("resolveHostAddresses: a lookup that failed throws, rather than pass for a name that doesn't exist", async () => {
    try {
        await resolveHostAddresses("api.open-meteo.com", dnsAnswering({A: "fail", AAAA: "fail"}));
    } catch (error) {
        assertEquals(errorMessage(error), "Couldn't look up api.open-meteo.com to check whether it's a local address: io error: connection refused");

        return;
    }

    throw new Error("expected a throw");
});

Deno.test("resolveHostAddresses: one answer is enough when the other lookup failed", async () => {
    assertEquals(await resolveHostAddresses("api.fda.gov", dnsAnswering({A: ["40.39.81.222"], AAAA: "fail"})), ["40.39.81.222"]);
});
