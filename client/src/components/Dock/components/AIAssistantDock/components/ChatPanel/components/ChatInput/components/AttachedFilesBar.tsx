/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {ChatInputAttachments} from '../../../../../constants';
import {AttachmentChips} from '../../AttachmentChips/AttachmentChips';


export const AttachedFilesBar = ({files, onRemove, onPreview, warning}: Omit<ChatInputAttachments, 'onAdd'>) => (
    <div className="chat-input-attachments">
        <AttachmentChips attachments={files} onPreview={onPreview} onRemove={onRemove} />
        {warning && <p className="chat-input-attachments-warning">⚠ {warning}</p>}
    </div>
);
