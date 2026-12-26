/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {type NodeProps} from "@xyflow/react";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import {useEffect, useRef, useState} from "react";
import {errorMessage} from "@shared/utils";
import {PDF_OUTPUTS, PdfOutput} from "../../../services/pdf/types";
import {MonitoredNode} from "../MonitoredNode";
import {runTask} from "../BaseNode/utils";
import {useRunOnInputChange} from "../../../hooks/useRunOnTriggerChange";
import {BaseDialog} from "../../BaseDialog";
import {AppNode} from "../workflow.gen";
import {assertIsEnhancedNodeData, NodeEnvelope} from "../../../types/workflow";
import {Icon} from "./constants";
import {assertIsPdfReaderNodeData} from "./types/workflow";
import {withPdfPages} from "./pdfPages";


const OUTPUTS: Record<PdfOutput, {label: string; help: string}> = {
    automatic: {label: "Automatic", help: "The text of each page, and a picture of pages that are scans, have large images, or were filled in or marked."},
    text: {label: "Text", help: "The text of each page. Works with every model, but a scanned page has no text."},
    images: {label: "Images", help: "A picture of each page, for models that read images."},
};

export function PdfReaderNode ({data, id}: NodeProps<AppNode>) {
    assertIsEnhancedNodeData(data);
    assertIsPdfReaderNodeData(data);

    const [error, setError] = useState<string | null>(null);
    const [isRunning, setIsRunning] = useState(false);
    const [openSettings, setOpenSettings] = useState(false);
    const readingRef = useRef<AbortController>(undefined);
    const {title, output, input, onResultUpdate, onConfigChange} = data;

    const read = async (newInput: NodeEnvelope, {signal}: AbortController) => {
        try {
            const result = await withPdfPages(newInput, output, signal);

            if (!signal.aborted) onResultUpdate(id, result);
        } catch (err) {
            if (!signal.aborted) setError(errorMessage(err));
        }
    };

    useRunOnInputChange({
        clearError: () => setError(null),
        clearOutput: () => onResultUpdate(id),
        runCallback: () => {
            const reading = new AbortController();

            readingRef.current = reading;

            return runTask(() => read(input ?? {}, reading), setIsRunning);
        },
    }, input);

    // A long PDF still being read must not pass on its pages once its input is taken away, or after the new input's.
    useEffect(() => () => readingRef.current?.abort(), [input]);

    return (
        <>
            <MonitoredNode
                id={id}
                nodeIcon={Icon}
                ports={{input: true, output: true}}
                running={isRunning}
                title={title}
                settings={() => setOpenSettings(true)}
                error={error}
            />

            <BaseDialog open={openSettings} onClose={() => setOpenSettings(false)} title={title}>
                <TextField
                    select
                    fullWidth
                    label="Output"
                    value={output}
                    onChange={event => onConfigChange(id, {output: event.target.value})}
                    helperText={OUTPUTS[output].help}
                    sx={{mt: 1}}
                >
                    {PDF_OUTPUTS.map(option => <MenuItem key={option} value={option}>{OUTPUTS[option].label}</MenuItem>)}
                </TextField>
            </BaseDialog>
        </>
    );
}
