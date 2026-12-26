/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import type {PDFPageProxy} from "pdfjs-dist";
import {formValues, PageAnnotation, typedText} from "./annotations";


type TextContent = Awaited<ReturnType<PDFPageProxy["getTextContent"]>>;

// A gap wider than this many times the text's height is one between columns: a justified line's spaces are narrower.
const COLUMN_GAP = 1.2;
// The same for a gap between words. pdf.js puts a blank item there, but not where the PDF goes back to draw an earlier column.
const WORD_GAP = 0.15;

type TextItem = Extract<TextContent["items"][number], {str: string}>;

/**
 * The gap between two items of a line, along the line, in the page's units. From their places: pdf.js puts a blank item
 * between them, but its width isn't always in the same units.
 */
function gapBetween (first: TextItem, second: TextItem): number {
    const [a, b, , , x, y] = first.transform as number[];
    const [, , , , nextX, nextY] = second.transform as number[];
    const distance = ((nextX - x) * a + (nextY - y) * b) / (Math.hypot(a, b) || 1);

    // Right-to-left text goes the other way.
    return Math.max(distance - first.width, -distance - second.width);
}

/** Whether the second item is raised, such as a footnote's number or an exponent: smaller, and above the line. */
function isRaised (first: TextItem, second: TextItem): boolean {
    const [a, b, , , x, y] = first.transform as number[];
    const [, , , , nextX, nextY] = second.transform as number[];
    const rise = ((nextY - y) * a - (nextX - x) * b) / (Math.hypot(a, b) || 1);

    return second.height < first.height * 0.85 && rise > first.height * 0.15;
}

function separatorBetween (first: TextItem, second: TextItem, hasBlank: boolean): string {
    const gap = gapBetween(first, second);

    if (gap > first.height * COLUMN_GAP) return " | ";

    // "10.9^1": without the sign, 10.9 with footnote 1 would read as 10.91.
    return (hasBlank || gap > first.height * WORD_GAP ? " " : "") + (isRaised(first, second) ? "^" : "");
}

const isText = (item: TextContent["items"][number]): item is TextItem => "str" in item;

/**
 * A page's text in the order the PDF holds it, line by line, with " | " between a table's columns, so a value stays next
 * to its name.
 */
export function layOutText (items: TextContent["items"]): string {
    let text = "";
    let last: TextItem | undefined;
    let hasBlank = false;

    for (const item of items.filter(isText)) {
        if (item.str.trim()) {
            text += (last ? separatorBetween(last, item, hasBlank) : "") + item.str;
            last = item;
            hasBlank = false;
        } else if (item.str) {
            hasBlank = true;
        }

        if (item.hasEOL) {
            text += "\n";
            last = undefined;
        }
    }

    return text.split("\n").map(line => line.replace(/ {2,}/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// The share of characters that aren't letters or signs from which a page's text is no text.
const MAX_ODD_SHARE = 0.1;

/**
 * Whether the text can be read. Some PDFs' fonts don't say which letters they hold: pdf.js then gives control and private-use
 * characters, mixed with wrong letters, though the page looks normal. One such character on its own is a bullet or a tick.
 */
export function isReadable (text: string): boolean {
    const characters = text.replace(/(^|\s)[\p{Cc}\p{Co}\uFFFD](?=\s|$)/gu, "$1").replace(/\s/g, "");
    const odd = characters.match(/[\p{Cc}\p{Co}\uFFFD]/gu)?.length ?? 0;

    return odd <= characters.length * MAX_ODD_SHARE;
}

const NO_OWN_TEXT = "[The page's own text couldn't be read: it may be a scan.]";

/** The page's text, then what was filled in and typed onto it. Empty when there's none of these. */
export async function pageText (page: PDFPageProxy, annotations: PageAnnotation[]): Promise<string> {
    const {items} = await page.getTextContent();
    const text = layOutText(items);
    const values = formValues(annotations);
    const typed = typedText(annotations);
    const added = [values && `Filled in the form:\n${values}`, typed && `Typed onto the page:\n${typed}`].filter(Boolean);
    const own = isReadable(text) ? text : "";

    return [own || (added.length > 0 && NO_OWN_TEXT), ...added].filter(Boolean).join("\n\n");
}
