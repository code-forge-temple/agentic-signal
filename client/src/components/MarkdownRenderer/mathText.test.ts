/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import {unified} from 'unified';
import {describe, expect, it} from 'vitest';
import {markdownWithMath} from './mathText';


type MarkdownNode = {type: string; value?: string; children?: MarkdownNode[]};

const MATH_PARSER = unified().use(remarkParse).use(remarkMath);
const READ_NODES = new Set(['math', 'inlineMath', 'inlineCode', 'text']);

// What the renderer's math parser makes of the prepared text: each formula, code span and text, in order.
function readAs (markdown: string): string[] {
    const parts = (node: MarkdownNode): string[] => (READ_NODES.has(node.type)
        ? [`${node.type}: ${node.value?.replace(/\s+/g, ' ').trim()}`]
        : (node.children ?? []).flatMap(parts));

    return parts(MATH_PARSER.parse(markdownWithMath(markdown)) as MarkdownNode);
}

describe('markdownWithMath', () => {
    it.each([
        ['costs $5 and $10 today', 'costs \\$5 and \\$10 today'],
        ['from $5-$10', 'from \\$5-\\$10'],
        ['between $1,000 and $2,000.', 'between \\$1,000 and \\$2,000.'],
        ['US$5 and US$10', 'US\\$5 and US\\$10'],
    ])('escapes the dollar signs of prices, so they show as they are (%j)', (markdown, expected) => {
        expect(markdownWithMath(markdown)).toBe(expected);
    });

    it.each([
        'the $\\text{UPR}^{\\text{mt}}$ response',
        '$2^n$ grows, and so does $x$',
        'display $$E = mc^2$$ inline',
        '$$\nE = mc^2\n$$',
        'already escaped: \\$5',
    ])('leaves math and escaped dollar signs as they are (%j)', (markdown) => {
        expect(markdownWithMath(markdown)).toBe(markdown);
    });

    it('turns \\( … \\) and \\[ … \\] into dollar signs', () => {
        expect(markdownWithMath('so \\( x^2 \\) is\n\\[\nE = mc^2\n\\]')).toBe('so $x^2$ is\n$$\nE = mc^2\n$$');
    });

    it.each([
        ['$$ is the PID in bash.\n\nNext paragraph.', '\\$\\$ is the PID in bash.\n\nNext paragraph.'],
        ['He paid $$5 for it, and $$10 later', 'He paid \\$\\$5 for it, and \\$\\$10 later'],
        ['$$\nE = mc^2\n\n$$', '\\$\\$\nE = mc^2\n\n\\$\\$'],
        ['empty $$ $$ here', 'empty \\$\\$ \\$\\$ here'],
        ['$$a$$5 and $$b$$', '\\$\\$a\\$\\$5 and $$b$$'],
    ])('escapes a $$ without a closing one in its paragraph, which would make the rest math (%j)', (markdown, expected) => {
        expect(markdownWithMath(markdown)).toBe(expected);
    });

    it('leaves an empty \\( \\) as it is, which as $$ would open math to the end', () => {
        expect(markdownWithMath('the set \\( \\)\n\\( \\) and \\(x\\)')).toBe('the set \\( \\)\n\\( \\) and $x$');
    });

    it("doesn't pair a price with the dollar sign \\( … \\) becomes", () => {
        expect(markdownWithMath('costs $5,\\(n\\) each')).toBe('costs \\$5,$n$ each');
        expect(markdownWithMath('price $5\\[x\\]')).toBe('price \\$5$$x$$');
    });

    it('pairs dollar signs within one paragraph only', () => {
        expect(markdownWithMath('costs $5\n\nand x$')).toBe('costs \\$5\n\nand x\\$');
    });

    it('leaves code spans and fenced code as they are, and reads the text after them', () => {
        const fenced = '```bash\necho $5 and $10 \\(x\\)\n```\n';
        const tildes = '~~~\n$5 and $6\n~~~~\n';

        expect(markdownWithMath(`run \`echo $5 $6\` for $7\n${fenced}${tildes}then $8`)).toBe(`run \`echo $5 $6\` for \\$7\n${fenced}${tildes}then \\$8`);
    });

    it('keeps an unclosed fence as code to the end', () => {
        expect(markdownWithMath('```\n$5 and $6')).toBe('```\n$5 and $6');
    });

    it('reads an escaped backslash before a bracket as text, not as \\[ (LaTeX line spacing)', () => {
        expect(markdownWithMath('$$a \\\\[4pt] b$$ and \\[x\\]')).toBe('$$a \\\\[4pt] b$$ and $$x$$');
        expect(markdownWithMath('\\[ a \\\\[4pt] b \\]')).toBe('$$ a \\\\[4pt] b $$');
    });

    it.each([
        '[Mercury](https://en.wikipedia.org/wiki/Mercury_\\(planet\\))',
        '[a page](https://example.com/a_(b) "Under $5")',
        '<https://example.com/?price=$5>',
        'see https://example.com/?price=$5&max=$10 there',
        'see www.example.com/?price=$5 there',
    ])('leaves link addresses as they are (%j)', (markdown) => {
        expect(markdownWithMath(markdown)).toBe(markdown);
    });

    it("doesn't let a stray backtick pair with one in a later paragraph", () => {
        expect(markdownWithMath('It`s cheap.\n\nFrom $5 to $10.\n\nRun `ls`.')).toBe('It`s cheap.\n\nFrom \\$5 to \\$10.\n\nRun `ls`.');
    });

    it('leaves a fenced block in a blockquote as it is', () => {
        const quoted = '> ```bash\n> echo $HOME $PATH\n> ```\n';

        expect(markdownWithMath(`${quoted}costs $5`)).toBe(`${quoted}costs \\$5`);
    });

    it.each([
        'Shell:\n\n    export A=$B and $C\n',
        '1. Run:\n\n        echo $HOME $PATH\n',
        '<span title="$5 and $6">x</span>',
    ])('leaves indented code, also in a list, and HTML as they are (%j)', (markdown) => {
        expect(markdownWithMath(markdown)).toBe(markdown);
    });

    it.each([
        'as shown in \\[1\\]',
        'see \\[2, 3\\] and \\[4–6\\]',
        'a claim \\[citation needed\\]',
        'it was \\[sic\\] cheap',
        'as reported \\[Smith 2020\\]',
    ])('leaves escaped brackets around numbers or words as text (%j)', (markdown) => {
        expect(markdownWithMath(markdown)).toBe(markdown);
    });

    it('still reads one-letter names, a LaTeX sign or an operator in \\[ … \\] as math', () => {
        expect(markdownWithMath('\\[x\\], \\[a - b\\], \\[E = mc^2\\] and \\[ab + cd\\]')).toBe('$$x$$, $$a - b$$, $$E = mc^2$$ and $$ab + cd$$');
    });

    describe('a display formula over several lines', () => {
        it('gets each $$ on a line of its own, in the quote it is in', () => {
            expect(markdownWithMath('> $$ x +\n> 2 $$')).toBe('> $$\n>  x +\n> 2 \n> $$');
        });

        it.each([
            ['The sum:\n\\[ x = 1 +\n 2 \\]\n\nAfter.', ['text: The sum:', 'math: x = 1 + 2', 'text: After.']],
            ['$$ x = 1 +\n2 $$ so', ['math: x = 1 + 2', 'text: so']],
            ['text $$x +\n$$ more', ['text: text', 'math: x +', 'text: more']],
            ['> $$ x +\n> 2 $$\n\nAfter.', ['math: x + 2', 'text: After.']],
            ['- $$ x +\n  2 $$\n\nAfter.', ['math: x + 2', 'text: After.']],
            ['see `a` $$x +\n2$$ `b` too', ['text: see', 'inlineCode: a', 'math: x + 2', 'inlineCode: b', 'text: too']],
            ['\\[\nE = mc^2\n\\]\n\nAfter.', ['math: E = mc^2', 'text: After.']],
        ])('is read as one formula, with the text around it kept (%j)', (markdown, read) => {
            expect(readAs(markdown)).toEqual(read);
        });
    });
});
