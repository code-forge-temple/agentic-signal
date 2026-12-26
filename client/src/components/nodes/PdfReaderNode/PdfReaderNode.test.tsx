/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {act, cleanup, render} from '@testing-library/react';
import type {ComponentProps} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {NodeEnvelope} from '../../../types/workflow';
import {PdfReaderNode} from './PdfReaderNode';


const pages = vi.hoisted(() => ({withPdfPages: vi.fn()}));

vi.mock('./pdfPages', () => pages);
vi.mock('../MonitoredNode', () => ({MonitoredNode: () => null}));
vi.mock('../BaseNode/utils', () => ({runTask: (task: () => Promise<void>) => task()}));

afterEach(cleanup);

const onResultUpdate = vi.fn();
const node = (input: NodeEnvelope | undefined) => {
    const data = {title: 'PDF Reader', output: 'automatic', toSanitize: [], input, onResultUpdate, onConfigChange: vi.fn(), onFeedbackSend: vi.fn()};

    return <PdfReaderNode {...{id: 'pdf', data} as unknown as ComponentProps<typeof PdfReaderNode>} />;
};
const passedOn = () => onResultUpdate.mock.calls.filter(([, result]) => result !== undefined).map(([, result]) => result.payload);

describe('the PDF Reader node', () => {
    it('passes on nothing of a PDF taken away or replaced while it was read', async () => {
        const finish: Record<string, () => void> = {};

        pages.withPdfPages.mockImplementation((input: NodeEnvelope) => new Promise((resolve) => {
            finish[String(input.payload)] = () => resolve({payload: `pages of ${input.payload}`});
        }));

        const {rerender} = render(node({payload: 'first'}));

        rerender(node(undefined));
        await act(async () => finish.first());
        expect(passedOn()).toEqual([]);

        rerender(node({payload: 'second'}));
        rerender(node({payload: 'third'}));
        await act(async () => { finish.third(); finish.second(); });
        expect(passedOn()).toEqual(['pages of third']);
    });
});
