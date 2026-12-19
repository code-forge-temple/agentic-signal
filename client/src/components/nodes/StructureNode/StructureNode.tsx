/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {type NodeProps} from "@xyflow/react";
import {useState} from "react";
import {MonitoredNode} from "../MonitoredNode";
import {runTask} from "../BaseNode/utils";
import {useRunOnInputChange} from "../../../hooks/useRunOnTriggerChange";
import {AppNode} from "../workflow.gen";
import {assertIsEnhancedNodeData} from "../../../types/workflow";
import {StructureData} from "../../StructureViewer";
import {Icon} from "./constants";
import {assertIsStructureNodeData} from "./types/workflow";
import {readStructureInput} from "./structureInput";
import {StructureOutput, StructureSettings} from "./components/StructureDialogs";


export function StructureNode ({data, id}: NodeProps<AppNode>) {
    assertIsEnhancedNodeData(data);
    assertIsStructureNodeData(data);

    const [structure, setStructure] = useState<StructureData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [openOutput, setOpenOutput] = useState(false);
    const [openSettings, setOpenSettings] = useState(false);
    const [isRunning, setIsRunning] = useState(false);
    const {input, title, onFeedbackSend} = data;

    // Input the viewer can't show goes back upstream as feedback. Valid input is only kept: the output dialog downloads it.
    useRunOnInputChange({
        clearError: () => setError(null),
        clearOutput: () => {},
        runCallback: () => runTask(async () => {
            const read = readStructureInput(input?.payload);

            if ("structure" in read) {
                setStructure(read.structure);

                return;
            }

            setError(read.error);
            setStructure(null);
            onFeedbackSend(id, read.feedback);
        }, setIsRunning),
    }, input);

    return (
        <>
            <MonitoredNode
                id={id}
                nodeIcon={Icon}
                ports={{input: true}}
                running={isRunning}
                title={title}
                output={{callback: () => setOpenOutput(true), highlight: structure !== null}}
                error={error}
                settings={() => setOpenSettings(true)}
            />
            <StructureSettings open={openSettings} onClose={() => setOpenSettings(false)} title={title} />
            <StructureOutput open={openOutput} onClose={() => setOpenOutput(false)} title={title} structure={structure} />
        </>
    );
}
