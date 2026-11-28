/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RequestHeaders, RequestHeadersSchema} from "../types/workflow";
import {isRecord} from "../../../../utils";


/** Headers as the editor shows them: pretty JSON, or nothing for none. Whatever upstream sent shows as it is. */
export const headersText = (headers: unknown): string =>
    (isRecord(headers) && Object.keys(headers).length === 0 ? "" : JSON.stringify(headers, null, 4) ?? "");

/**
 * What to tell the user when the headers editor closes on text that isn't valid headers: it was never saved, and the
 * note saying so goes with the dialog. Nothing when the text is valid, or when the editor only showed upstream's.
 */
export function unsavedHeadersWarning (text: string, disabled: boolean): string | undefined {
    if (disabled || "headers" in parseHeadersText(text)) return undefined;

    return "The headers weren't saved: they aren't a JSON object of text values yet. The node keeps the ones it had.";
}

/** The headers typed, or what's wrong with them. Empty text is no headers. */
export function parseHeadersText (text: string): { headers: RequestHeaders } | { problem: string } {
    if (!text.trim()) return {headers: {}};

    try {
        const parsed = RequestHeadersSchema.safeParse(JSON.parse(text));

        return parsed.success ? {headers: parsed.data} : {problem: 'Headers must be a JSON object of text values, like {"Accept": "application/json"}.'};
    } catch {
        return {problem: "Headers aren't valid JSON yet."};
    }
}
