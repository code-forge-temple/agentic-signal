/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {BaseDialog} from "../../../BaseDialog";
import {CodeEditor} from "../../../CodeEditor";
import {FieldsetGroup} from "../../../FieldsetGroup";
import {CHART_INPUT_JSON_SCHEMA} from "../types/input.types";
import {LineChart, LineData} from "../../../LineChart";
import "ace-builds/src-noconflict/mode-json";


type DialogProps = {open: boolean; onClose: () => void; title: string};

/** The Chart node's settings: only the input format it expects. */
export function ChartSettings ({open, onClose, title}: DialogProps) {
    return (
        <BaseDialog open={open} onClose={onClose} title={title}>
            <FieldsetGroup title="Expected Input Format *" height={"100%"} collapsible defaultCollapsed>
                <CodeEditor mode="json" value={CHART_INPUT_JSON_SCHEMA} readOnly={true} showLineNumbers={true} />
            </FieldsetGroup>
        </BaseDialog>
    );
}

/** The chart itself, or "No data". */
export function ChartOutput ({open, onClose, title, lineData}: DialogProps & {lineData: LineData | undefined}) {
    return (
        <BaseDialog open={open} onClose={onClose} title={title}>
            {lineData ? (
                <LineChart lineData={lineData} />
            ) : (
                <div style={{color: "#888", fontSize: 12}}>No data</div>
            )}
        </BaseDialog>
    );
}
