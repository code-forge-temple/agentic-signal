/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {CodeEditor} from '../../../../CodeEditor';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import {Attachment} from 'iconoir-react';
import './FilesInput.scss';
import {useRef, useState} from 'react';
import {useSnackbar} from 'notistack';
import {FileData, MarkdownAndFilesDataSource} from '../../types/workflow';
import {readEachFile, unreadFilesMessage} from '../../../../../utils/files';
import {fileDataFromBytes} from '../../utils';
import {useDebouncedReport, useWheelScrollsTabs} from './hooks';
import {tabAfterRemoval} from './utils';
import {FilePreview, FileTabLabel} from './parts';
import {useReadOnlyLayer} from '../../../../../context/WorkflowLayerContext';


type FilesInputProps = {
    value?: MarkdownAndFilesDataSource["value"];
    onChange: (value: MarkdownAndFilesDataSource["value"]) => void;
};

export const FilesInput = ({value, onChange}: FilesInputProps) => {
    const {enqueueSnackbar} = useSnackbar();
    const [userInput, setUserInput] = useState(value?.text || '');
    const [tab, setTab] = useState(0);
    const tabsRef = useRef<HTMLDivElement>(null);
    const [attachedFiles, setAttachedFiles] = useState<FileData[]>(value?.files || []);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const readOnly = useReadOnlyLayer();

    useDebouncedReport(userInput, attachedFiles, onChange);
    useWheelScrollsTabs(tabsRef);

    const toggleIsToolsPayload = (idx: number) => {
        setAttachedFiles(prev =>
            prev.map((f, i) => i === idx ? {...f, isToolsPayload: !f.isToolsPayload} : f)
        );
    };

    const removeFile = (idx: number) => {
        setTab(tabAfterRemoval(tab, idx));
        setAttachedFiles(prev => prev.filter((_, i) => i !== idx));
    };

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        // Copied before the input is emptied, which empties its file list too.
        const files = Array.from(event.target.files ?? []);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }

        // Every file as bytes, so base64 is always there whatever the tools-only toggle says; the stored form
        // comes from the converter Workflow Input uses for files sent from outside. Added in the order picked.
        const {read, failed} = await readEachFile(files);

        setAttachedFiles((prevFiles) => [...prevFiles, ...read.map(fileDataFromBytes)]);

        if (failed.length > 0) enqueueSnackbar(unreadFilesMessage(failed), {variant: 'error'});
    };

    return (
        <Box className="files-input-container">
            <Box sx={{display: 'flex', alignItems: 'center', mb: 1}}>
                <div ref={tabsRef} style={{overflow: 'auto', flex: 1}}>
                    <Tabs
                        value={tab}
                        onChange={(_e, v) => setTab(v)}
                        sx={{minHeight: 32, height: '100%'}}
                        variant="scrollable"
                        scrollButtons="auto"
                    >
                        <Tab label="User Input" />
                        {attachedFiles.map((file, idx) => (
                            <Tab
                                key={file.name + idx}
                                label={<FileTabLabel file={file} onToggleToolsPayload={() => toggleIsToolsPayload(idx)} onRemove={readOnly ? undefined : () => removeFile(idx)} />}
                            />
                        ))}
                    </Tabs>
                </div>
                <IconButton sx={{ml: 1}} size="small" disabled={readOnly} onClick={()=> {
                    fileInputRef.current?.click();
                }}>
                    <Attachment />
                </IconButton>
                <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    style={{display: "none"}}
                    onChange={(event) => void handleFileChange(event)}
                />
            </Box>
            {/* Tab 0: User Input, Tabs 1+: Attached Files */}
            {tab === 0 ? (
                <CodeEditor
                    mode={"markdown"}
                    value={userInput}
                    onChange={setUserInput}
                    showLineNumbers={true}
                />
            ) : (
                attachedFiles[tab - 1] && <FilePreview file={attachedFiles[tab - 1]} />
            )}
        </Box>
    );

};