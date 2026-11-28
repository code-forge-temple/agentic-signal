/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {parseReply} from "./replyParsing.ts";
import {errorMessage} from "../../../../shared/utils.ts";

// Hand-rolled, like keyedLock.test.ts: the server has no test dependencies.
function assertEquals<T> (actual: T, expected: T): void {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);

    if (a !== b) throw new Error(`Expected ${b}, got ${a}`);
}

function assertThrows (fn: () => unknown, message: string): void {
    try {
        fn();
    } catch (error) {
        if (!errorMessage(error).includes(message)) throw new Error(`Expected "${message}", got "${errorMessage(error)}"`);

        return;
    }

    throw new Error(`Expected a throw containing "${message}"`);
}

Deno.test("parseReply: JSON is parsed, text passed as it is", () => {
    assertEquals(parseReply('{"a": [1, 2]}', "json"), {a: [1, 2]});
    assertEquals(parseReply("  plain\ntext ", "text"), "  plain\ntext ");
});

Deno.test("parseReply: CSV becomes one object per row, keyed by the header row, quoted commas kept", () => {
    assertEquals(parseReply('name,note\naspirin,"pain, fever"\r\nibuprofen,pain\n', "csv"), [
        {name: "aspirin", note: "pain, fever"},
        {name: "ibuprofen", note: "pain"},
    ]);
});

Deno.test("parseReply: tab-separated tables (UniProt, NCBI) are read by their tabs", () => {
    assertEquals(parseReply("Entry\tGene Names\nP04637\tTP53 P53\n", "csv"), [{"Entry": "P04637", "Gene Names": "TP53 P53"}]);
});

Deno.test("parseReply: an empty reply is no data: null for JSON and XML, no rows for CSV, empty text", () => {
    assertEquals(parseReply("", "json"), null);
    assertEquals(parseReply(" \n", "xml"), null);
    assertEquals(parseReply("\n", "csv"), []);
    assertEquals(parseReply("", "text"), "");
});

Deno.test("parseReply: XML becomes JSON with attributes as @_name, and values left as text", () => {
    const xml = '<Article><ArticleId IdType="doi">10.1/x</ArticleId><PMID>00123</PMID></Article>';

    assertEquals(parseReply(xml, "xml"), {Article: {ArticleId: {"#text": "10.1/x", "@_IdType": "doi"}, PMID: "00123"}});
});

Deno.test("parseReply: the XML declaration is left out", () => {
    assertEquals(parseReply('<?xml version="1.0"?>\n<r><t>hi</t></r>', "xml"), {r: {t: "hi"}});
});

Deno.test("parseReply: a reply that isn't the type asked for says so, quoting its start", () => {
    assertThrows(() => parseReply("<!DOCTYPE html><html>Not found</html>", "json"), "The reply isn't JSON (");
    assertThrows(() => parseReply("<!DOCTYPE html><html>Not found</html>", "json"), "It starts: <!DOCTYPE html><html>Not found</html>");
    assertThrows(() => parseReply("<a><b></a>", "xml"), "The reply isn't XML (");
});
