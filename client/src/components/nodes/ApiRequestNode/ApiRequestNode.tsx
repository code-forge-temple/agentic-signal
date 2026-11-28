/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {type NodeProps} from "@xyflow/react";
import {useState} from "react";
import {assertIsApiRequestNodeData} from "./types/workflow";
import {MonitoredNode} from "../MonitoredNode";
import {BaseDialog} from "../../BaseDialog";
import {TimerTriggerPort} from "../TimerNode/TimerTriggerPort";
import {Icon} from "./constants";
import {AppNode} from "../workflow.gen";
import {assertIsEnhancedNodeData} from "../../../types/workflow";
import {useApiRequestRun} from "./hooks/useApiRequestRun";
import {localSwitchTarget, requestConfigOf} from "./utils/request";
import {ApiRequestSettings} from "./components/ApiRequestSettings";


export function ApiRequestNode ({data, id}: NodeProps<AppNode>) {
    assertIsEnhancedNodeData(data);
    assertIsApiRequestNodeData(data);

    const [openSettings, setOpenSettings] = useState(false);
    const {isRunning, error, sentUrl, local, run} = useApiRequestRun({id, data, openSettings});
    const {title, url, dataType, dataProvidedByUpstream, input, onConfigChange} = data;
    const shown = requestConfigOf(data, input?.payload);
    const localSwitch = localSwitchTarget({fromUpstream: dataProvidedByUpstream, ownUrl: url, sentUrl, local});
    const hasMissingConfig = !dataProvidedByUpstream && (!url || !dataType);

    return (
        <>
            <MonitoredNode
                id={id}
                nodeIcon={Icon}
                ports={{
                    input: true,
                    output: true
                }}
                extraPorts={<TimerTriggerPort />}
                title={title}
                settings={{callback: () => setOpenSettings(true), highlight: hasMissingConfig}}
                run={run}
                running={isRunning}
                error={error}
            />

            <BaseDialog open={openSettings} onClose={() => setOpenSettings(false)} title={title}>
                <ApiRequestSettings data={data} shown={shown} localSwitch={localSwitch} onChange={config => onConfigChange(id, config)} />
            </BaseDialog>
        </>
    );
}
