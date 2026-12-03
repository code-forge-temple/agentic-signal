/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeAll, describe, expect, it} from 'vitest';
import {MarkdownRenderer} from './MarkdownRenderer';

// The highlighter loads lazily: loaded once here, so each test waits for React alone.
beforeAll(async () => {
    await import('react-syntax-highlighter');
    await import('react-syntax-highlighter/dist/esm/styles/prism');
}, 30000);

// vitest runs without `globals`, so testing-library's automatic cleanup is never registered.
afterEach(() => {
    cleanup();
});

const BLOCK = 'Here it is:\n\n```json\n{"nodes": [], "edges": []}\n```\n';

/** The coloured block: a new block shows as plain text first, then gets its coloured tokens. */
async function highlightedBlock (container: HTMLElement): Promise<HTMLElement> {
    await waitFor(() => expect(container.querySelector('pre .token')).not.toBeNull(), {timeout: 5000});

    return container.querySelector('pre')!;
}

describe('MarkdownRenderer', () => {
    it('keeps a highlighted code block mounted when only its suffix callback changes', async () => {
        const {container, rerender} = render(<MarkdownRenderer content={BLOCK} disableLoadingDelay codeBlockSuffix={() => <span>first</span>} />);
        const block = await highlightedBlock(container);

        rerender(<MarkdownRenderer content={BLOCK} disableLoadingDelay codeBlockSuffix={() => <span>second</span>} />);

        expect(screen.queryByText('second')).not.toBeNull();
        expect(container.querySelector('pre')).toBe(block);
    });

    it('keeps a highlighted code block mounted when only its renderer callback changes', async () => {
        const {container, rerender} = render(<MarkdownRenderer content={BLOCK} disableLoadingDelay codeBlockRenderer={() => undefined} />);
        const block = await highlightedBlock(container);

        rerender(<MarkdownRenderer content={BLOCK} disableLoadingDelay codeBlockRenderer={() => undefined} />);

        expect(container.querySelector('pre')).toBe(block);
    });

    it('leaves a block longer than 20,000 characters uncoloured', async () => {
        const long = `\`\`\`json
${JSON.stringify(Array.from({length: 2000}, (_, id) => ({id, name: `item ${id}`})))}
\`\`\`
`;
        const {container} = render(<MarkdownRenderer content={long} disableLoadingDelay />);

        await waitFor(() => expect(container.querySelector('pre')).not.toBeNull());

        expect(container.querySelector('pre')!.textContent).toContain('"item 1999"');
        expect(container.querySelector('pre .token')).toBeNull();
    });

    it('draws a block with the newest renderer', async () => {
        const {container, rerender} = render(<MarkdownRenderer content={BLOCK} disableLoadingDelay codeBlockRenderer={() => undefined} />);

        await highlightedBlock(container);
        rerender(<MarkdownRenderer content={BLOCK} disableLoadingDelay codeBlockRenderer={() => <p>drawn instead</p>} />);

        expect(screen.queryByText('drawn instead')).not.toBeNull();
        expect(container.querySelector('pre')).toBeNull();
    });

    it('draws LaTeX math with KaTeX when asked, and leaves prices as text', async () => {
        const {container} = render(<MarkdownRenderer content="From $5 to $10, as $x^2$ grows." disableLoadingDelay math />);

        await waitFor(() => expect(container.querySelector('.katex')).not.toBeNull(), {timeout: 5000});
        expect(container.querySelectorAll('.katex')).toHaveLength(1);
        expect(container.textContent).toContain('From $5 to $10, as');
    });

    it('keeps link addresses whole with math on', async () => {
        const content = '[Mercury](https://en.wikipedia.org/wiki/Mercury_\\(planet\\)) and https://example.com/?price=$5, as $x^2$ grows';
        const {container} = render(<MarkdownRenderer content={content} disableLoadingDelay math />);

        await waitFor(() => expect(container.querySelector('.katex')).not.toBeNull(), {timeout: 5000});
        const addresses = [...container.querySelectorAll('a')].map(link => link.getAttribute('href'));

        expect(addresses).toEqual(['https://en.wikipedia.org/wiki/Mercury_(planet)', 'https://example.com/?price=$5']);
    });

    it('puts a table in a box of its own, which scrolls sideways when the table is wider', () => {
        const {container} = render(<MarkdownRenderer content={'| Trial | Phase |\n|---|---|\n| A study | NA |'} disableLoadingDelay />);

        expect(container.querySelector('.markdown-table > table td')?.textContent).toBe('A study');
    });

    it('leaves dollar signs as text without math', () => {
        const {container} = render(<MarkdownRenderer content="as $x^2$ grows" disableLoadingDelay />);

        expect(container.querySelector('.katex')).toBeNull();
        expect(container.textContent).toContain('as $x^2$ grows');
    });
});
