/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {refusedStatus} from "./jsonPostsOnly.ts";

// Hand-rolled, like keyedLock.test.ts: the server has no test dependencies.
function assertEquals<T> (actual: T, expected: T, label: string): void {
    if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
}

const post = (contentType?: string) =>
    new Request("http://localhost:8000/graphql", {method: "POST", body: "x", headers: contentType ? {"Content-Type": contentType} : {}});

const get = (accept?: string) => new Request("http://localhost:8000/graphql?query={a}", {headers: accept ? {Accept: accept} : {}});

Deno.test("refusedStatus: a JSON POST is taken, with or without a charset, in any case", () => {
    for (const type of ["application/json", "application/json; charset=utf-8", "Application/JSON"]) assertEquals(refusedStatus(post(type)), null, type);
});

Deno.test("refusedStatus: the bodies a web page can POST anywhere unasked are refused with 415", () => {
    for (const type of ["application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "text/plain", undefined]) {
        assertEquals(refusedStatus(post(type)), 415, String(type));
    }
});

Deno.test("refusedStatus: a GET that would run an operation is refused with 405, as an image or a no-cors fetch sends it", () => {
    for (const accept of [undefined, "*/*", "image/avif,image/webp,*/*", "application/json", "application/graphql-response+json"]) {
        assertEquals(refusedStatus(get(accept)), 405, String(accept));
    }
});

Deno.test("refusedStatus: GraphiQL's page is taken: Yoga runs nothing for a GET asking for HTML", () => {
    assertEquals(refusedStatus(get("text/html,application/xhtml+xml,*/*;q=0.8")), null, "GraphiQL");
});

Deno.test("refusedStatus: a CORS preflight goes on to Yoga", () => {
    assertEquals(refusedStatus(new Request("http://localhost:8000/graphql", {method: "OPTIONS"})), null, "OPTIONS");
});
