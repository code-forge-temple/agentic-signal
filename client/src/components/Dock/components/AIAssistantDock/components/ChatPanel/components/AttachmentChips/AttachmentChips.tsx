/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {memo} from 'react';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import {XmarkCircleSolid} from 'iconoir-react';
import {ChatAttachment} from '../../../../constants';
import './AttachmentChips.scss';


type AttachmentChipsProps = {
    attachments: ChatAttachment[];
    onPreview: (file: ChatAttachment) => void;
    /** Without it, the chips have no ×. */
    onRemove?: (index: number) => void;
};

/** The title sits on the name rather than the chip, so it doesn't show over the ×'s tooltip. */
export const AttachmentChips = memo(({attachments, onPreview, onRemove}: AttachmentChipsProps) => (
    <div className="attachment-chips">
        {attachments.map((file, index) => (
            <Chip
                key={`${index}:${file.name}`}
                className="attachment-chip"
                size="small"
                variant="outlined"
                label={<span title={`${file.name}: click to open`}>{file.name}</span>}
                onClick={() => onPreview(file)}
                onDelete={onRemove ? () => onRemove(index) : undefined}
                deleteIcon={onRemove ? (
                    <Tooltip title="Remove file" placement="top" arrow>
                        <XmarkCircleSolid width="1em" height="1em" aria-label={`Remove ${file.name}`} />
                    </Tooltip>
                ) : undefined}
            />
        ))}
    </div>
));
