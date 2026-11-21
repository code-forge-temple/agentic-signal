/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeAll, describe, expect, it, vi} from 'vitest';
import {ComponentProps} from 'react';
import {ChatInput} from './ChatInput';
import {ChatAttachment, ChatInputAttachments} from '../../../../constants';


const IMAGE: ChatAttachment = {name: 'chart.png', base64: 'iVBORw0KGgo=', mimeType: 'image/png'};
const NOTES: ChatAttachment = {name: 'notes.md', base64: btoa('# hi'), mimeType: 'text/markdown'};

// jsdom has no canvas, which the suggestion menu measures the text with to sit at the caret, and no ResizeObserver,
// which tells it its own size.
beforeAll(() => {
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
    window.ResizeObserver = class {
        observe () { /* nothing to observe in jsdom */ }

        unobserve () { /* nothing to observe in jsdom */ }

        disconnect () { /* nothing to observe in jsdom */ }
    };
});

const suggested = () => Array.from(document.querySelectorAll('.chat-input-suggestion-value')).map(item => item.textContent);

afterEach(() => {
    cleanup();
});

const attachments = (overrides: Partial<ChatInputAttachments> = {}): ChatInputAttachments => ({
    files: [],
    onAdd: vi.fn(),
    onRemove: vi.fn(),
    onPreview: vi.fn(),
    ...overrides,
});

const renderInput = (files: Partial<ChatInputAttachments> = {}) => {
    const props: ComponentProps<typeof ChatInput> = {
        onSend: vi.fn(() => true),
        commands: [],
        disabled: false,
        contextGauge: {usedTokens: 0, contextLimit: 8192, limitSource: 'assumedDefault', hasModel: true},
        attachments: attachments(files),
    };

    render(<ChatInput {...props} />);

    return props.attachments;
};

const field = () => screen.getByPlaceholderText('Type a message…');

describe('ChatInput attachments', () => {
    it('shows no files bar while nothing is attached', () => {
        renderInput();

        expect(document.querySelector('.chat-input-attachments')).toBeNull();
    });

    it('shows the attached files, and removes one with its ×', () => {
        const files = renderInput({files: [IMAGE, NOTES]});

        expect(screen.getByText('chart.png')).toBeTruthy();
        expect(screen.getByText('notes.md')).toBeTruthy();
        expect(screen.queryByText(/@attached-files/)).toBeNull();

        fireEvent.click(screen.getByLabelText('Remove notes.md'));

        expect(files.onRemove).toHaveBeenCalledWith(1);
    });

    it('shows names only, no thumbnails, and says what the × does when hovered', async () => {
        renderInput({files: [IMAGE, NOTES]});

        expect(document.querySelector('.attachment-chip img')).toBeNull();

        fireEvent.mouseOver(screen.getByLabelText('Remove chart.png'));

        expect(await screen.findByRole('tooltip')).toHaveProperty('textContent', 'Remove file');
    });

    it('opens a file when its chip is clicked, whatever its type', () => {
        const files = renderInput({files: [IMAGE, NOTES]});

        fireEvent.click(screen.getByText('chart.png'));
        fireEvent.click(screen.getByText('notes.md'));

        expect(files.onPreview).toHaveBeenNthCalledWith(1, IMAGE);
        expect(files.onPreview).toHaveBeenNthCalledWith(2, NOTES);
    });

    it('shows the warning about the model', () => {
        renderInput({files: [IMAGE], warning: 'm can\'t read images: a message sends it only their names.'});

        expect(screen.getByText('⚠ m can\'t read images: a message sends it only their names.')).toBeTruthy();
    });

    it('attaches the files picked with the paperclip', () => {
        const files = renderInput();
        const picked = new File(['x'], 'a.png', {type: 'image/png'});

        fireEvent.change(screen.getByTestId('chat-attach-input'), {target: {files: [picked]}});

        expect(files.onAdd).toHaveBeenCalledWith([picked]);
    });

    it('attaches pasted files, but pastes text when the clipboard has some', () => {
        const files = renderInput();
        const screenshot = new File(['x'], 'image.png', {type: 'image/png'});

        fireEvent.paste(field(), {clipboardData: {files: [screenshot], types: ['Files']}});

        expect(files.onAdd).toHaveBeenCalledWith([screenshot]);

        fireEvent.paste(field(), {clipboardData: {files: [screenshot], types: ['text/plain', 'Files']}});

        expect(files.onAdd).toHaveBeenCalledTimes(1);
    });

    it('offers @attached-files in the @ menu only while files are attached', () => {
        renderInput();
        fireEvent.change(field(), {target: {value: '@', selectionStart: 1}});

        expect(suggested()).toEqual(['@prepare-workflow', '@current-workflow']);

        cleanup();
        renderInput({files: [NOTES]});
        fireEvent.change(field(), {target: {value: '@', selectionStart: 1}});

        expect(suggested()).toEqual(['@prepare-workflow', '@current-workflow', '@attached-files']);
    });
});
