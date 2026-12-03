/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {createSchema, createYoga} from "npm:graphql-yoga";
import {denyFraming} from "./denyFraming.ts";
import {jsonPostsOnly} from "./jsonPostsOnly.ts";

// Hand-rolled, like keyedLock.test.ts: the server has no test dependencies.
function assertEquals<T> (actual: T, expected: T, label: string): void {
    if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
}

const yoga = createYoga({schema: createSchema({typeDefs: "type Query {a: String}"}), plugins: [jsonPostsOnly, denyFraming], graphiql: true, logging: false});

function assertNotFramable (response: Response, label: string): void {
    assertEquals(response.headers.get("X-Frame-Options"), "DENY", label);
    assertEquals(response.headers.get("Content-Security-Policy"), "frame-ancestors 'none'", label);
}

Deno.test("denyFraming: GraphiQL's page can't be framed by another site", async () => {
    const page = await yoga.fetch("http://localhost:8000/graphql?query=mutation{a}", {headers: {Accept: "text/html"}});

    assertEquals(page.headers.get("Content-Type")?.startsWith("text/html"), true, "the page");
    assertNotFramable(page, "GraphiQL");
    await page.body?.cancel();
});

Deno.test("denyFraming: nor can an operation's reply", async () => {
    const reply = await yoga.fetch("http://localhost:8000/graphql", {method: "POST", headers: {"Content-Type": "application/json"}, body: '{"query": "{a}"}'});

    assertEquals(reply.status, 200, "the reply");
    assertNotFramable(reply, "JSON reply");
    await reply.body?.cancel();
});
