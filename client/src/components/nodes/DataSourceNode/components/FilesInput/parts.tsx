/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import Box from '@mui/material/Box';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import {Lock, Xmark} from 'iconoir-react';
import {useMemo} from 'react';
import {CodeEditor, getEditorMode} from '../../../../CodeEditor';
import {MarkdownRenderer} from '../../../../MarkdownRenderer';
import {csvToMarkdownTable} from '../../../../../utils';
import {extractFromMarkdown, EXTRACTION_TYPE, fileExtension, FileKind} from '@shared/utils';
import {FileData} from '../../types/workflow';
import {fileText, storedFileKind} from '../../utils';

/**
 * A kept file's kind, worked out again only when the file changes: the image check reads all of an image's data, and
 * the tabs are drawn again on each key typed in the User Input tab.
 */
const useStoredFileKind = ({name, content}: FileData): FileKind => useMemo(() => storedFileKind({name, content}), [name, content]);


type FileTabLabelProps = {
    file: FileData;
    onToggleToolsPayload: () => void;
    /** Without it, the tab has no cross. */
    onRemove?: () => void;
};

/**
 * An attached file's tab: whether it goes to the tools only (always for a binary file, locked), its name, and a cross
 * that removes it.
 */
export function FileTabLabel ({file, onToggleToolsPayload, onRemove}: FileTabLabelProps) {
    const isBinary = useStoredFileKind(file) === "binary";
    const isToolsPayload = file.isToolsPayload ?? isBinary;

    return (
        <Box sx={{display: 'flex', alignItems: 'center'}}>
            <Tooltip
                title={
                    isToolsPayload
                        ? "Passed to tools only (bypasses LLM context)"
                        : "Included in LLM context"
                }
            >
                {/* span wrapper required for Tooltip to work on a disabled Switch */}
                <span style={{display: 'inline-flex'}}>
                    <Switch
                        size="small"
                        checked={isToolsPayload}
                        disabled={isBinary}
                        onChange={onToggleToolsPayload}
                        onClick={e => e.stopPropagation()}
                        sx={{mr: 0.5}}
                    />
                </span>
            </Tooltip>
            {isBinary && (
                <Lock style={{fontSize: 12, marginRight: 4, opacity: 0.5}} />
            )}
            <span style={{marginRight: 4}}>{file.name}</span>
            {onRemove && (
                <Xmark
                    style={{fontSize: 16, cursor: 'pointer'}}
                    onClick={e => {
                        e.stopPropagation();
                        onRemove();
                    }}
                />
            )}
        </Box>
    );
}

/** An attached file shown: an image, a CSV as a table, Markdown rendered, other text read-only, a binary file not at all. */
export function FilePreview ({file}: {file: FileData}) {
    const ext = fileExtension(file.name);
    const kind = useStoredFileKind(file);

    if (kind === "binary") {
        return (
            <Box sx={{flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2, color: 'text.secondary', fontStyle: 'italic'}}>
                No preview available
            </Box>
        );
    }

    if (kind === "image") {
        return (
            <img
                src={extractFromMarkdown(file.content, EXTRACTION_TYPE.IMAGE)[0]}
                alt={file.name}
            />
        );
    }

    // Plain content, with no code block, is text an earlier version kept as it was.
    const text = fileText(file.content) ?? file.content;
    const rendered = ext === "csv" ? csvToMarkdownTable(text) : ext === "md" ? text : null;

    if (rendered) return <MarkdownRenderer content={rendered} disableLoadingDelay />;

    return (
        <CodeEditor
            mode={getEditorMode(file.name)}
            value={text}
            showLineNumbers={true}
            readOnly={true}
        />
    );
}
