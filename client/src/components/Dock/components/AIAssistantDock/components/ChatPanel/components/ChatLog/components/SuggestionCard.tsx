/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ReactNode} from 'react';
import Button from '@mui/material/Button';
import {ChatAttachment} from '../../../../../constants';
import {AttachmentChips} from '../../AttachmentChips/AttachmentChips';


type SuggestionCardProps = {
    /** The command and its input, as the card names them. */
    what: ReactNode;
    /** The input alone: one that already asks a question gets no second question mark. */
    text: string;
    /** The files the command passes on with @attached-files. */
    files: ChatAttachment[] | undefined;
    busy: boolean;
    onRun: () => void;
    onSkip: () => void;
    onPreviewFile: (file: ChatAttachment) => void;
};

/** A command the AI Buddy suggests, with the files it would pass on, while it waits for Run or Skip. */
export function SuggestionCard ({what, text, files, busy, onRun, onSkip, onPreviewFile}: SuggestionCardProps) {
    return (
        <div className="chat-log-suggestion">
            <p>Run {what}{text.endsWith('?') ? '' : '?'}</p>
            {files?.length ? <AttachmentChips attachments={files} onPreview={onPreviewFile} /> : null}
            <div className="chat-log-suggestion-actions">
                <Button size="small" variant="contained" disabled={busy} onClick={onRun}>Run</Button>
                <Button size="small" disabled={busy} onClick={onSkip}>Skip</Button>
            </div>
        </div>
    );
}
