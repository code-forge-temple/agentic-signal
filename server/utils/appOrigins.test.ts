/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {APP_ORIGINS, isAllowedSocketOrigin} from "./appOrigins.ts";

// Hand-rolled, like keyedLock.test.ts: the server has no test dependencies.
function assertEquals<T> (actual: T, expected: T, label: string): void {
    if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
}

const BACKEND = "127.0.0.1:8000";

Deno.test("isAllowedSocketOrigin: the app, wherever it runs, and a client outside a browser may connect", () => {
    for (const origin of [...APP_ORIGINS, null]) assertEquals(isAllowedSocketOrigin(origin, BACKEND), true, String(origin));
});

Deno.test("isAllowedSocketOrigin: so may a page connecting to the address it came from, through the dev server", () => {
    for (const host of ["192.168.1.20:8080", "localhost:3000", "Jetson.local:8080", "[::1]:8080"]) {
        assertEquals(isAllowedSocketOrigin(`http://${host.toLowerCase()}`, host), true, host);
    }
});

Deno.test("isAllowedSocketOrigin: any other web page may not", () => {
    for (const origin of ["https://evil.example", "http://localhost:3000", "http://localhost:8080.evil.example", "null"]) {
        assertEquals(isAllowedSocketOrigin(origin, BACKEND), false, origin);
    }

    assertEquals(isAllowedSocketOrigin("http://192.168.1.20:8080", "192.168.1.20:8000"), false, "another port");
    assertEquals(isAllowedSocketOrigin("https://evil.example", null), false, "no Host");
    assertEquals(isAllowedSocketOrigin("null", "null"), false, "an opaque origin");
});
