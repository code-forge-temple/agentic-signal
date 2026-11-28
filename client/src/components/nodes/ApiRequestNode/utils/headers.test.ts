/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {describe, expect, it} from "vitest";
import {headersText, parseHeadersText, unsavedHeadersWarning} from "./headers";


describe("unsavedHeadersWarning", () => {
    it("warns when the editor closes on headers that aren't valid yet, so were never saved", () => {
        expect(unsavedHeadersWarning('{"Authorization": "Bearer {{TOKEN}}",}', false)).toMatch(/^The headers weren't saved/);
    });

    it("stays quiet for valid or empty headers, and for headers only shown from upstream", () => {
        expect(unsavedHeadersWarning('{"Accept": "application/json"}', false)).toBeUndefined();
        expect(unsavedHeadersWarning("", false)).toBeUndefined();
        expect(unsavedHeadersWarning('"from upstream"', true)).toBeUndefined();
    });
});


describe("headersText", () => {
    it("shows headers as pretty JSON, and none as nothing", () => {
        expect(headersText({Accept: "application/json"})).toBe('{\n    "Accept": "application/json"\n}');
        expect(headersText({})).toBe("");
    });

    it("shows whatever upstream sent instead of headers as it is, so the settings still open", () => {
        expect(headersText("Accept: json")).toBe('"Accept: json"');
        expect(headersText(5)).toBe("5");
    });
});


describe("parseHeadersText", () => {
    it("takes empty text as no headers", () => {
        expect(parseHeadersText("  \n")).toEqual({headers: {}});
    });

    it("reads a JSON object of text values", () => {
        expect(parseHeadersText('{"Accept": "application/json", "X-Api-Key": "{{MY_KEY}}"}'))
            .toEqual({headers: {"Accept": "application/json", "X-Api-Key": "{{MY_KEY}}"}});
    });

    it("says what's wrong with anything else", () => {
        expect(parseHeadersText('{"Accept": ')).toEqual({problem: "Headers aren't valid JSON yet."});
        expect(parseHeadersText('{"Retries": 3}')).toEqual({problem: 'Headers must be a JSON object of text values, like {"Accept": "application/json"}.'});
        expect(parseHeadersText('["Accept"]')).toEqual({problem: 'Headers must be a JSON object of text values, like {"Accept": "application/json"}.'});
    });
});
