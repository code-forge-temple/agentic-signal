/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {parse as parseCsv} from "jsr:@std/csv@^1";
import {XMLParser} from "npm:fast-xml-parser@^5";
import {errorMessage} from "../../../../shared/utils.ts";
import {ApiReplyType} from "../types.ts";


// Attributes kept (PubMed's <ArticleId IdType="doi">), as "@_IdType". Values stay text, as in CSV: "00123" keeps its zeros.
// The <?xml ...?> declaration and other processing instructions say nothing about the data: left out.
const xmlParser = new XMLParser({ignoreAttributes: false, parseTagValue: false, ignoreDeclaration: true, ignorePiTags: true});

// Tab-separated when the header row has a tab (UniProt and NCBI tables), comma-separated otherwise.
const csvSeparatorOf = (text: string) => (text.split(/\r?\n/, 1)[0].includes("\t") ? "\t" : ",");

// An empty reply (204 No Content, or a webhook's empty 200) is no data, not a broken one: null, or no rows.
const PARSERS: Record<ApiReplyType, (text: string) => unknown> = {
    json: text => (text.trim() ? JSON.parse(text) : null),
    text: text => text,
    // One object per row, keyed by the header row.
    csv: text => (text.trim() ? parseCsv(text, {skipFirstRow: true, separator: csvSeparatorOf(text)}) : []),
    xml: text => (text.trim() ? xmlParser.parse(text, true) : null),
};

const SHOWN_START_CHARS = 80;

/** The reply as `dataType` reads it. Throws, quoting the reply's start, when it isn't that. */
export function parseReply (text: string, dataType: ApiReplyType): unknown {
    try {
        return PARSERS[dataType](text);
    } catch (error) {
        const start = text.slice(0, SHOWN_START_CHARS).replace(/\s+/g, " ").trim();

        throw new Error(`The reply isn't ${dataType.toUpperCase()} (${errorMessage(error)}). It starts: ${start}`);
    }
}
