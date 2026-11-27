/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {AttachmentPreviewDialog} from './AttachmentPreviewDialog';
import {ChatAttachment} from '../../../../constants';


const encode = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

afterEach(() => {
    cleanup();
});

describe('AttachmentPreviewDialog', () => {
    it('shows nothing while no file is open', () => {
        render(<AttachmentPreviewDialog file={null} onClose={vi.fn()} />);

        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('shows an image full size, named after its file', () => {
        const image: ChatAttachment = {name: 'chart.png', base64: 'iVBORw0KGgo=', mimeType: 'image/png'};

        render(<AttachmentPreviewDialog file={image} onClose={vi.fn()} />);

        expect(screen.getByText('chart.png')).toBeTruthy();
        expect(screen.getByAltText('chart.png').getAttribute('src')).toBe('data:image/png;base64,iVBORw0KGgo=');
    });

    it('shows a Markdown file rendered', async () => {
        render(<AttachmentPreviewDialog file={{name: 'list.md', base64: encode('# Shopping\n\n- bananas'), mimeType: 'text/markdown'}} onClose={vi.fn()} />);

        expect((await screen.findByRole('heading', {name: 'Shopping'})).tagName).toBe('H1');
        expect(screen.getByText('bananas')).toBeTruthy();
    });

    it('shows a CSV file as a table', async () => {
        render(<AttachmentPreviewDialog file={{name: 'prices.csv', base64: encode('item,price\nmilk,1.20'), mimeType: 'text/csv'}} onClose={vi.fn()} />);

        expect(await screen.findByRole('table')).toBeTruthy();
        expect(screen.getByText('1.20')).toBeTruthy();
    });

    it('gives the type and size of a file it can\'t show', () => {
        const song: ChatAttachment = {name: 'song.mp3', base64: btoa('x'.repeat(3000)), mimeType: 'audio/mpeg'};

        render(<AttachmentPreviewDialog file={song} onClose={vi.fn()} />);

        expect(screen.getByText('audio/mpeg')).toBeTruthy();
        expect(screen.getByText('2.9 KB')).toBeTruthy();
        expect(screen.getByText(/can't be shown here/)).toBeTruthy();
    });

    it('keeps showing the file, and its name, while it fades out after closing', () => {
        const image: ChatAttachment = {name: 'chart.png', base64: 'iVBORw0KGgo=', mimeType: 'image/png'};
        const {rerender} = render(<AttachmentPreviewDialog file={image} onClose={vi.fn()} />);

        rerender(<AttachmentPreviewDialog file={null} onClose={vi.fn()} />);

        expect(screen.getByAltText('chart.png')).toBeTruthy();
        expect(screen.getByText('chart.png')).toBeTruthy();
    });

    it('closes with Close', () => {
        const onClose = vi.fn();

        render(<AttachmentPreviewDialog file={{name: 'a.png', base64: 'iVBORw0KGgo=', mimeType: 'image/png'}} onClose={onClose} />);
        fireEvent.click(screen.getByText('Close'));

        expect(onClose).toHaveBeenCalled();
    });
});
