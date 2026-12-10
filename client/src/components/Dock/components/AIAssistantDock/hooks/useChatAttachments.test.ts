/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {act, cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {DragEvent} from 'react';
import {useChatAttachments} from './useChatAttachments';
import {useFileDrop} from './useFileDrop';


const mocks = vi.hoisted(() => ({
    enqueueSnackbar: vi.fn(),
    modelReadsImages: vi.fn<(model: string) => Promise<boolean | null>>(),
}));

vi.mock('notistack', () => ({useSnackbar: () => ({enqueueSnackbar: mocks.enqueueSnackbar})}));
vi.mock('../../../../../stores/ollamaModels', () => ({modelReadsImages: mocks.modelReadsImages}));

const png = (name = 'image.png', ...more: number[]) => new File([new Uint8Array([137, 80, 78, 71, ...more])], name, {type: 'image/png'});

beforeEach(() => {
    mocks.enqueueSnackbar.mockReset();
    mocks.modelReadsImages.mockReset().mockResolvedValue(true);
});

afterEach(() => {
    cleanup();
});

describe('useChatAttachments', () => {
    it('attaches files, each named apart (pasted screenshots are all image.png), until removed', async () => {
        const {result} = renderHook(() => useChatAttachments('m'));

        act(() => result.current.input.onAdd([png(), png('image.png', 0)]));
        await waitFor(() => expect(result.current.attachments).toHaveLength(2));

        expect(result.current.attachments.map(file => file.name)).toEqual(['image.png', 'image-2.png']);
        expect(result.current.attachments[0]).toEqual({name: 'image.png', base64: btoa('\x89PNG'), mimeType: 'image/png'});

        act(() => result.current.input.onRemove(0));

        expect(result.current.attachments.map(file => file.name)).toEqual(['image-2.png']);
    });

    it('doesn\'t attach a file again, and says it\'s attached already', async () => {
        const {result} = renderHook(() => useChatAttachments('m'));

        act(() => result.current.input.onAdd([new File(['# hi'], 'notes.md')]));
        await waitFor(() => expect(result.current.attachments).toHaveLength(1));

        act(() => result.current.input.onAdd([new File(['# hi'], 'notes.md'), new File(['# new'], 'todo.md')]));
        await waitFor(() => expect(result.current.attachments.map(file => file.name)).toEqual(['notes.md', 'todo.md']));

        expect(mocks.enqueueSnackbar).toHaveBeenCalledExactlyOnceWith('Already attached: "notes.md".', {variant: 'info'});
    });

    it('checks an add against the one before it, even when both finish before the first is shown', async () => {
        const {result} = renderHook(() => useChatAttachments('m'));

        act(() => {
            result.current.input.onAdd([new File(['# hi'], 'notes.md')]);
            result.current.input.onAdd([new File(['# hi'], 'notes.md')]);
        });
        await waitFor(() => expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Already attached: "notes.md".', {variant: 'info'}));

        expect(result.current.attachments.map(file => file.name)).toEqual(['notes.md']);
    });

    it('attaches files of any type', async () => {
        const {result} = renderHook(() => useChatAttachments('m'));

        act(() => result.current.input.onAdd([new File(['MZ'], 'setup.exe'), new File(['ID3'], 'song.mp3', {type: 'audio/mpeg'})]));
        await waitFor(() => expect(result.current.attachments).toHaveLength(2));

        expect(result.current.attachments.map(file => [file.name, file.mimeType])).toEqual([['setup.exe', 'application/octet-stream'], ['song.mp3', 'audio/mpeg']]);
        expect(mocks.enqueueSnackbar).not.toHaveBeenCalled();
    });

    it('warns while an image is attached and the model can\'t read images', async () => {
        mocks.modelReadsImages.mockResolvedValue(false);

        const {result} = renderHook(() => useChatAttachments('gemma3n:e4b'));

        expect(result.current.input.warning).toBeUndefined();

        act(() => result.current.input.onAdd([png()]));
        await waitFor(() => expect(result.current.input.warning).toBe('gemma3n:e4b can\'t read images: a message sends it only their names.'));
        expect(mocks.modelReadsImages).toHaveBeenCalledWith('gemma3n:e4b');
    });

    it('doesn\'t ask about the model while only text files are attached', async () => {
        const {result} = renderHook(() => useChatAttachments('m'));

        act(() => result.current.input.onAdd([new File(['# hi'], 'notes.md')]));
        await waitFor(() => expect(result.current.attachments).toHaveLength(1));

        expect(mocks.modelReadsImages).not.toHaveBeenCalled();
        expect(result.current.input.warning).toBeUndefined();
    });

    it('attaches the files that could be read, and names the ones that couldn\'t', async () => {
        const locked = new File(['x'], 'locked.txt');

        locked.arrayBuffer = () => Promise.reject(new Error('busy'));

        const {result} = renderHook(() => useChatAttachments('m'));

        act(() => result.current.input.onAdd([new File(['# hi'], 'notes.md'), locked]));
        await waitFor(() => expect(result.current.attachments.map(file => file.name)).toEqual(['notes.md']));

        expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Couldn\'t read "locked.txt".', {variant: 'error'});
    });

    it('shows the panel whole before files dropped on it are added, so they\'re seen', async () => {
        const onDrop = vi.fn();
        const {result} = renderHook(() => useChatAttachments('m', onDrop));
        const event = {dataTransfer: {types: ['Files'], files: [png()]}, preventDefault: vi.fn(), stopPropagation: vi.fn()} as unknown as DragEvent;

        act(() => result.current.drop.dropHandlers.onDrop(event));

        expect(onDrop).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(result.current.attachments).toHaveLength(1));
    });

    it('shows one image full size until closed', () => {
        const {result} = renderHook(() => useChatAttachments('m'));
        const image = {name: 'a.png', base64: 'x', mimeType: 'image/png'};

        act(() => result.current.preview.show(image));

        expect(result.current.preview.file).toBe(image);

        act(() => result.current.preview.close());

        expect(result.current.preview.file).toBeNull();
    });
});

describe('useFileDrop', () => {
    const dragEvent = (types: string[], files: File[] = []) => ({
        dataTransfer: {types, files, dropEffect: 'none'},
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
    }) as unknown as DragEvent & {preventDefault: ReturnType<typeof vi.fn>};

    it('takes files dragged in, and hands them on when dropped', () => {
        const onFiles = vi.fn();
        const {result} = renderHook(() => useFileDrop(onFiles));
        const file = png();
        const over = dragEvent(['Files']);

        act(() => result.current.dropHandlers.onDragOver(over));

        expect(over.preventDefault).toHaveBeenCalled();
        expect(result.current.isOver).toBe(true);

        act(() => result.current.dropHandlers.onDrop(dragEvent(['Files'], [file])));

        expect(onFiles).toHaveBeenCalledWith([file]);
        expect(result.current.isOver).toBe(false);
    });

    it('leaves anything else dragged over it alone', () => {
        const onFiles = vi.fn();
        const {result} = renderHook(() => useFileDrop(onFiles));
        const over = dragEvent(['text/plain']);

        act(() => result.current.dropHandlers.onDragOver(over));
        act(() => result.current.dropHandlers.onDrop(dragEvent(['text/plain'])));

        expect(over.preventDefault).not.toHaveBeenCalled();
        expect(result.current.isOver).toBe(false);
        expect(onFiles).not.toHaveBeenCalled();
    });
});
