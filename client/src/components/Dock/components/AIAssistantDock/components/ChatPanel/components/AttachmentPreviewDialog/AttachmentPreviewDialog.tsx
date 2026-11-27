/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useMemo, useState} from 'react';
import {FileKind} from '@shared/utils';
import {BaseDialog} from '../../../../../../../BaseDialog';
import {FilePreview} from '../../../../../../../nodes/DataSourceNode/components/FilesInput/parts';
import {fileDataFromBytes} from '../../../../../../../nodes/DataSourceNode/utils';
import {ChatAttachment} from '../../../../constants';
import {attachmentDataUrl, attachmentKind, attachmentSize, formatFileSize} from '../../../../utils/chatAttachments';
import './AttachmentPreviewDialog.scss';


/** A text file's text, as Data Source shows an attached one: Markdown rendered, a CSV as a table, other text read-only. */
function TextPreview ({file}: {file: ChatAttachment}) {
    const fileData = useMemo(() => fileDataFromBytes(file), [file]);

    return (
        <div className="attachment-preview-text">
            <FilePreview file={fileData} />
        </div>
    );
}

function FileDetails ({file}: {file: ChatAttachment}) {
    return (
        <div className="attachment-preview-details">
            <dl>
                <dt>Type</dt>
                <dd>{file.mimeType}</dd>
                <dt>Size</dt>
                <dd>{formatFileSize(attachmentSize(file))}</dd>
            </dl>
            <p>This file can&apos;t be shown here. The AI Buddy sees only its name; a command&apos;s tools get the file itself.</p>
        </div>
    );
}

/** An image full size, a text file's text, another file's details. */
function AttachmentContent ({file, kind}: {file: ChatAttachment; kind: FileKind}) {
    if (kind === "image") return <img className="image-preview" src={attachmentDataUrl(file)} alt={file.name} />;

    return kind === "text" ? <TextPreview file={file} /> : <FileDetails file={file} />;
}

/** A file opened from its chip, in a dialog named after it. */
export function AttachmentPreviewDialog ({file, onClose}: {file: ChatAttachment | null; onClose: () => void}) {
    // The file last opened, still shown while the dialog fades out after closing: without it, the dialog shrinks to an
    // empty box for that moment.
    const [shown, setShown] = useState(file);

    if (file !== null && file !== shown) setShown(file);

    const kind = useMemo(() => (shown ? attachmentKind(shown) : null), [shown]);

    return (
        <BaseDialog open={file !== null} onClose={onClose} title={shown?.name ?? ''} maxWidth="lg" fullWidth={kind === "text"}>
            {shown && kind && <AttachmentContent file={shown} kind={kind} />}
        </BaseDialog>
    );
}
