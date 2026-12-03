/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback, useState} from "react";
import {errorMessage} from "@shared/utils";
import {runTask} from "../../BaseNode/utils";
import {useTimerTrigger} from "../../../../hooks/useTimerTrigger";
import {useRunOnInputChange as useAutoRunOnInputChange} from "../../../../hooks/useRunOnTriggerChange";
import {useLatestValue} from "../../../../hooks/useLatestValue";
import {EnhancedNodeData, NodeEnvelope} from "../../../../types/workflow";
import {ApiRequestNodeData} from "../types/workflow";
import {fetchApiReply, LocalAddress, localAddressBlockedMessage, requestConfigOf} from "../utils/request";


type UseApiRequestRunOptions = {
    id: string;
    data: ApiRequestNodeData & { input?: NodeEnvelope; onResultUpdate: EnhancedNodeData["onResultUpdate"] };
    openSettings: boolean;
};

/**
 * Runs the request: by hand, on a timer, and on each new upstream input while the request comes from upstream and the
 * settings are closed. Also gives the URL of the request last sent, as written, and the local address it was stopped at
 * or went through, for the settings' local-address switch.
 */
export function useApiRequestRun ({id, data, openSettings}: UseApiRequestRunOptions) {
    const [isRunning, setIsRunning] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sentUrl, setSentUrl] = useState<string>();
    const [local, setLocal] = useState<LocalAddress>();
    const {input, onResultUpdate} = data;
    const dataRef = useLatestValue(data);
    const openSettingsRef = useLatestValue(openSettings);

    const send = useCallback(async () => {
        const config = requestConfigOf(dataRef.current, dataRef.current.input?.payload);
        const toolsPayload = dataRef.current.input?.toolsPayload;

        setSentUrl(typeof config.url === "string" ? config.url : undefined);
        setLocal(undefined);

        try {
            const reply = await fetchApiReply(config, {notFoundIsEmpty: dataRef.current.notFoundIsEmpty});

            if ("blocked" in reply) {
                setLocal(reply.blocked);

                throw new Error(localAddressBlockedMessage(reply.blocked.shown));
            }

            setLocal(reply.local);
            onResultUpdate(id, {payload: reply.payload, ...(toolsPayload !== undefined ? {toolsPayload} : {})});
        } catch (error) {
            setError(`Request failed: ${errorMessage(error)}`);
            onResultUpdate(id);
        }
    }, [dataRef, id, onResultUpdate]);

    useAutoRunOnInputChange({
        clearError: () => setError(null),
        clearOutput: () => onResultUpdate(id),
        runCallback: async () => {
            if (dataRef.current.dataProvidedByUpstream && !openSettingsRef.current) await runTask(send, setIsRunning);
        },
    }, input);

    const run = useCallback(() => {
        setError(null);
        onResultUpdate(id);
        void runTask(send, setIsRunning);
    }, [id, onResultUpdate, send]);

    useTimerTrigger(input?.timerTrigger, run);

    return {isRunning, error, sentUrl, local, run};
}
