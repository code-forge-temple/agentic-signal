/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import {unified} from "unified";

type Range = {start: number; end: number};

type MarkdownNode = {type: string; position?: {start: {offset?: number}; end: {offset?: number}}; children?: MarkdownNode[]};

// The renderer's own Markdown reading, without math: it tells where code and link addresses are, however they're
// written (fenced, indented, in a list or a quote; a link of any kind).
const PARSER = unified().use(remarkParse).use(remarkGfm);

// Code, HTML or an address: a dollar sign or a backslash in it is part of it.
const VERBATIM_NODES = new Set(["code", "inlineCode", "html", "definition", "image", "imageReference"]);

const rangeOf = (node: MarkdownNode): Range => ({start: node.position?.start.offset ?? 0, end: node.position?.end.offset ?? 0});

/** All of an <autolink> or a bare URL; of a [text](address) link, what follows its text. */
function linkAddress (link: MarkdownNode, markdown: string): Range {
    const range = rangeOf(link);
    const children = link.children ?? [];

    if (markdown[range.start] !== "[") return range;

    return {start: children.length > 0 ? rangeOf(children[children.length - 1]).end : range.start + 1, end: range.end};
}

function verbatimRanges (markdown: string): Range[] {
    const ranges: Range[] = [];

    const visit = (node: MarkdownNode) => {
        if (VERBATIM_NODES.has(node.type)) {
            ranges.push(rangeOf(node));

            return;
        }

        if (node.type === "link") ranges.push(linkAddress(node, markdown));

        node.children?.forEach(visit);
    };

    visit(PARSER.parse(markdown));

    return ranges.sort((a, b) => a.start - b.start);
}

// Pandoc's rule, which keeps prices out of math: the opening $ has text right after it, the closing one text right
// before it and no digit after it ("from $5 to $10" isn't math), and the two are in one paragraph.
function isMathPair (prose: string, open: number, close: number): boolean {
    const inner = prose.slice(open + 1, close);

    return inner !== "" && !/^\s|\s$/.test(inner) && !/\n\s*\n/.test(inner) && !/\d/.test(prose[close + 1] ?? "");
}

/** Whether two signs pair; "neither" leaves both unpaired, so the second can't open the next pair either. */
type Pairing = "pair" | "no" | "neither";

// A $$ needs a closing one in its paragraph, with something between them: the math parser reads an unclosed $$ at a
// line's start as math to the end of the reply. A $$ before a digit is a price's ("paid $$5, then $$10").
function displayPairing (prose: string, open: number, close: number): Pairing {
    const inner = prose.slice(open + 2, close);

    if (inner.trim() === "" || /\n\s*\n/.test(inner)) return "no";

    return /\d/.test(prose[close + 2] ?? "") ? "neither" : "pair";
}

/** The text before a piece of prose on its first line and after it on its last: code or a link can cut a line. */
type LineEnds = {lead: string; trail: string};

const lineBefore = (text: string, index: number, ends: LineEnds) => {
    const before = ends.lead + text.slice(0, index);

    return before.slice(before.lastIndexOf("\n") + 1);
};

const lineAfter = (text: string, index: number, ends: LineEnds) => (text.slice(index) + ends.trail).split("\n", 1)[0];

// What can come before a line's text: quote signs, a list item's marker, indentation.
const LINE_CONTAINER = /^(?:[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])(?=[ \t])))*[ \t]*/;

/**
 * The two $$ of a display formula over several lines, each on a line of its own. The math parser takes a $$ that
 * starts a line for a block's opening, and only a line holding just $$ for its end: "$$ x +\n2 $$" would hide the
 * first line and make the rest of the reply math. New lines keep the opening line's quote signs and list indent.
 */
function fencedDelimiters (text: string, open: number, close: number, ends: LineEnds): [string, string] {
    const container = lineBefore(text, open, ends).match(LINE_CONTAINER)?.[0] ?? "";
    const newLine = `\n${container.replace(/[-*+]|\d+[.)]/g, marker => " ".repeat(marker.length))}`;
    const before = (index: number) => (lineBefore(text, index, ends).replace(LINE_CONTAINER, "") ? newLine : "");
    const after = (index: number) => (lineAfter(text, index + 2, ends).trim() ? newLine : "");

    return [`${before(open)}$$${after(open)}`, `${before(close)}$$${after(close)}`];
}

// An escaped character, a $$ or a single $.
const DOLLAR_TOKEN = /\\[\s\S]|\${1,2}/g;

type Signs = {lone: number[]; pairs: Array<[number, number]>};

/** Which signs pair with the next one, as `pairing` says, and which pair with none. */
function pairUp (positions: number[], pairing: (open: number, close: number) => Pairing): Signs {
    const signs: Signs = {lone: [], pairs: []};

    for (let at = 0; at < positions.length; at++) {
        const verdict = at + 1 < positions.length ? pairing(positions[at], positions[at + 1]) : "no";

        if (verdict === "no") signs.lone.push(positions[at]);
        else if (verdict === "neither") signs.lone.push(positions[at], positions[++at]);
        else signs.pairs.push([positions[at], positions[++at]]);
    }

    return signs;
}

/** The $$ of each display pair over several lines, by position, as they're written instead. */
function fencedPairs (prose: string, pairs: Signs["pairs"], ends: LineEnds): Map<number, string> {
    return new Map(pairs.filter(([open, close]) => prose.slice(open, close).includes("\n")).flatMap(([open, close]) => {
        const [opening, closing] = fencedDelimiters(prose, open, close, ends);

        return [[open, opening], [close, closing]] as const;
    }));
}

function escapeLoneDollars (prose: string, ends: LineEnds): string {
    const tokens = [...prose.matchAll(DOLLAR_TOKEN)];
    const positionsOf = (sign: string) => tokens.filter(token => token[0] === sign).map(token => token.index);
    const inline = pairUp(positionsOf("$"), (open, close) => (isMathPair(prose, open, close) ? "pair" : "no"));
    const display = pairUp(positionsOf("$$"), (open, close) => displayPairing(prose, open, close));
    const lone = new Set([...inline.lone, ...display.lone]);
    const fenced = fencedPairs(prose, display.pairs, ends);

    return prose.replace(DOLLAR_TOKEN, (token, index: number) => (lone.has(index) ? "\\$".repeat(token.length) : fenced.get(index) ?? token));
}

// Models also write math as \( … \) and \[ … \], which Markdown reads as escaped brackets. A \\ is an escaped
// backslash, taken whole, so it can't open or close one (LaTeX's line spacing \\[4pt]).
const BACKSLASH_MATH = /\\\\|\\\[((?:\\[\s\S]|[^\\])+?)\\\]|\\\(((?:\\[\s\S]|[^\\])+?)\\\)/g;

// Brackets a model escaped so Markdown doesn't read a link, not math: \[1\], \[2, 3\], \[4–6\], \[sic\], \[Smith 2020\].
// Math has a LaTeX sign or an operator in it, or only one-letter names (\[x\], \[a - b\]).
const isBracketedText = (inner: string) => /^[\d\s,–-]+$/.test(inner) || (!/[\\^_={}+<>]/.test(inner) && /\p{L}{2}/u.test(inner));

function displayMath (prose: string, offset: number, inner: string, ends: LineEnds): string {
    if (!inner.includes("\n")) return `$$${inner}$$`;

    const [opening, closing] = fencedDelimiters(prose, offset, offset + 2 + inner.length, ends);

    return opening + inner + closing;
}

const withDollarDelimiters = (prose: string, ends: LineEnds) => prose.replace(BACKSLASH_MATH, (match, display: string | undefined, inline: string | undefined, offset: number) => {
    if (display !== undefined) return isBracketedText(display) ? match : displayMath(prose, offset, display, ends);

    // An empty one stays as it is: as $$ it would open math to the end of the reply.
    return inline?.trim() ? `$${inline.trim()}$` : match;
});

// Prices first, so a dollar sign that \( … \) becomes can't pair with a price's ("costs $5,\(n\)").
const proseWithMath = (prose: string, ends: LineEnds) => withDollarDelimiters(escapeLoneDollars(prose, ends), ends);

function lineEndsOf (markdown: string, start: number, end: number): LineEnds {
    const lineEnd = markdown.indexOf("\n", end);

    return {lead: markdown.slice(markdown.lastIndexOf("\n", start - 1) + 1, start), trail: markdown.slice(end, lineEnd === -1 ? undefined : lineEnd)};
}

// Without these there's nothing to change, and most replies skip the extra parse on each streamed chunk.
const MATH_SIGNS = /\$|\\[([]/;

/**
 * Markdown made ready for the math parser (remark-math): math written as \( … \) or \[ … \] gets dollar signs, and a
 * dollar sign that can't open or close math, such as a price's, is escaped so that it shows as it is. Code, HTML and
 * link addresses are left as they are.
 */
export function markdownWithMath (markdown: string): string {
    if (!MATH_SIGNS.test(markdown)) return markdown;

    let from = 0;
    let made = "";

    for (const range of verbatimRanges(markdown)) {
        const start = Math.max(range.start, from);

        made += proseWithMath(markdown.slice(from, start), lineEndsOf(markdown, from, start)) + markdown.slice(start, range.end);
        from = Math.max(range.end, from);
    }

    return made + proseWithMath(markdown.slice(from), lineEndsOf(markdown, from, markdown.length));
}
