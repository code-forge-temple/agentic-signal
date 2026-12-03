/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {forAllowedHosts, isAllowedHost} from "./allowedHosts.ts";

// Hand-rolled, like keyedLock.test.ts: the server has no test dependencies.
function assertEquals<T> (actual: T, expected: T, label: string): void {
    if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
}

Deno.test("isAllowedHost: this computer, the desktop app and the app from another computer or Docker, by address", () => {
    for (const host of ["localhost:8000", "LocalHost:8000", "127.0.0.1:8000", "tauri.localhost", "[::1]:8000", "192.168.1.20:8080", "localhost:3000", "10.0.0.5", null]) {
        assertEquals(isAllowedHost(host), true, String(host));
    }
});

Deno.test("isAllowedHost: a domain pointed at this computer is refused, however it's written", () => {
    for (const host of ["attacker.example:8000", "localhost.attacker.example", "127.0.0.1.attacker.example", "jetson.local:8080", "", "bad host"]) {
        assertEquals(isAllowedHost(host), false, host);
    }
});

Deno.test("forAllowedHosts: passes an allowed request on, and answers any other with a 403 without calling the handler", async () => {
    let calls = 0;
    const guarded = forAllowedHosts(() => {
        calls++;

        return Promise.resolve(new Response("ok"));
    });
    const request = (host: string) => new Request("http://127.0.0.1:8000/graphql", {headers: {Host: host}});

    assertEquals((await guarded(request("localhost:8000"))).status, 200, "localhost");
    assertEquals((await guarded(request("attacker.example:8000"))).status, 403, "a rebound domain");
    assertEquals(calls, 1, "handler calls");
});
