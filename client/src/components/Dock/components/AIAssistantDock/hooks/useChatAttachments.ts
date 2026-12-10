/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useSnackbar} from 'notistack';
import {readEachFile, unreadFilesMessage} from '../../../../../utils/files';
import {ChatAttachment, ChatInputAttachments} from '../constants';
import {alreadyAttachedMessage, isImageAttachment, toAttachment, withAddedAttachments} from '../utils/chatAttachments';
import {modelReadsImages} from '../../../../../stores/ollamaModels';
import {useFileDrop} from './useFileDrop';


function useImageWarning (model: string, attachments: ChatAttachment[]): string | undefined {
    const hasImage = attachments.some(isImageAttachment);
    const [answer, setAnswer] = useState<{model: string; readsImages: boolean | null} | null>(null);

    useEffect(() => {
        if (!hasImage || !model) return;

        let cancelled = false;

        modelReadsImages(model)
            .then((readsImages) => {
                if (!cancelled) setAnswer({model, readsImages});
            })
            .catch(() => { /* unknown: no warning */ });

        return () => { cancelled = true; };
    }, [hasImage, model]);

    return hasImage && answer?.model === model && answer.readsImages === false
        ? `${model} can't read images: a message sends it only their names.`
        : undefined;
}

/**
 * The files attached in the chat, by the paperclip, a paste or a drop on the panel (`drop`). They stay until removed,
 * and a message sends them when its text has @attached-files. `input` is what the message box needs; `preview` is
 * the file opened, if any. `onDrop` runs before dropped files are added: the panel shows itself whole (it may be
 * minimized), so they're seen where they're attached. A file whose bytes are attached already isn't added again; a notice says so.
 */
export function useChatAttachments (model: string, onDrop?: () => void) {
    const {enqueueSnackbar} = useSnackbar();
    const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
    const [previewFile, setPreviewFile] = useState<ChatAttachment | null>(null);
    // The list as every add and remove leaves it, before React shows it: an add's check and its notice read the same one.
    const attachedRef = useRef(attachments);

    const setAttached = useCallback((files: ChatAttachment[]) => {
        attachedRef.current = files;
        setAttachments(files);
    }, []);

    const addFiles = useCallback(async (files: File[]) => {
        const {read, failed} = await readEachFile(files);
        const {files: attached, repeated} = withAddedAttachments(attachedRef.current, read.map(toAttachment));

        setAttached(attached);

        if (repeated.length > 0) enqueueSnackbar(alreadyAttachedMessage(repeated), {variant: 'info'});

        if (failed.length > 0) enqueueSnackbar(unreadFilesMessage(failed), {variant: 'error'});
    }, [enqueueSnackbar, setAttached]);

    const onAdd = useCallback((files: File[]) => void addFiles(files), [addFiles]);
    const onRemove = useCallback((index: number) => setAttached(attachedRef.current.filter((_, i) => i !== index)), [setAttached]);
    const closePreview = useCallback(() => setPreviewFile(null), []);
    const warning = useImageWarning(model, attachments);
    const addDropped = useCallback((files: File[]) => {
        onDrop?.();
        onAdd(files);
    }, [onDrop, onAdd]);
    const drop = useFileDrop(addDropped);
    const input = useMemo<ChatInputAttachments>(
        () => ({files: attachments, onAdd, onRemove, onPreview: setPreviewFile, warning}),
        [attachments, onAdd, onRemove, warning]
    );

    return {attachments, input, drop, preview: {file: previewFile, show: setPreviewFile, close: closePreview}};
}
