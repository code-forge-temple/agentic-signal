/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isTakenGraphqlRequest} from "./jsonPostsOnly.ts";

// Hand-rolled, like keyedLock.test.ts: the server has no test dependencies.
function assertEquals<T> (actual: T, expected: T, label: string): void {
    if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
}

const post = (contentType?: string) =>
    new Request("http://localhost:8000/graphql", {method: "POST", body: "x", headers: contentType ? {"Content-Type": contentType} : {}});

Deno.test("isTakenGraphqlRequest: a JSON POST is taken, with or without a charset, in any case", () => {
    for (const type of ["application/json", "application/json; charset=utf-8", "Application/JSON"]) assertEquals(isTakenGraphqlRequest(post(type)), true, type);
});

Deno.test("isTakenGraphqlRequest: the bodies a web page can POST anywhere unasked are refused", () => {
    for (const type of ["application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "text/plain", undefined]) {
        assertEquals(isTakenGraphqlRequest(post(type)), false, String(type));
    }
});

Deno.test("isTakenGraphqlRequest: a GET is taken (queries, GraphiQL, WebSocket upgrades); mutations never run from one", () => {
    assertEquals(isTakenGraphqlRequest(new Request("http://localhost:8000/graphql?query={a}")), true, "GET");
});
