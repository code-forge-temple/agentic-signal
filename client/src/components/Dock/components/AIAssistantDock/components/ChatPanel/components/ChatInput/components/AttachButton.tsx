/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useRef} from 'react';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import {Attachment} from 'iconoir-react';


/** The paperclip: picks files to attach, several at once, of any type. */
export const AttachButton = ({onFiles}: {onFiles: (files: File[]) => void}) => {
    const inputRef = useRef<HTMLInputElement>(null);

    return (
        <>
            <Tooltip title="Attach files (or paste or drop them here)" placement="top" arrow>
                <IconButton className="attach-btn" aria-label="Attach files" onClick={() => inputRef.current?.click()}>
                    <Attachment />
                </IconButton>
            </Tooltip>
            <input
                ref={inputRef}
                type="file"
                multiple
                hidden
                data-testid="chat-attach-input"
                onChange={(event) => {
                    // Copied before the input is emptied, which empties its file list too; emptied so the same
                    // file can be picked again.
                    const files = Array.from(event.target.files ?? []);

                    event.target.value = '';
                    onFiles(files);
                }}
            />
        </>
    );
};
