/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {BaseDialog} from "../../../BaseDialog";
import {CodeEditor} from "../../../CodeEditor";
import {FieldsetGroup} from "../../../FieldsetGroup";
import {StructureData, structureKey, StructureLargeView} from "../../../StructureViewer";
import {STRUCTURE_INPUT_JSON_SCHEMA} from "../structureInput";
import "ace-builds/src-noconflict/mode-json";


type DialogProps = {open: boolean; onClose: () => void; title: string};

/** The node's settings: only the input format it expects. */
export function StructureSettings ({open, onClose, title}: DialogProps) {
    return (
        <BaseDialog open={open} onClose={onClose} title={title}>
            <FieldsetGroup title="Expected Input Format *" height={"100%"} collapsible defaultCollapsed>
                <CodeEditor mode="json" value={STRUCTURE_INPUT_JSON_SCHEMA} readOnly={true} showLineNumbers={true} />
            </FieldsetGroup>
        </BaseDialog>
    );
}

/** The structure, large, or "No data". Its file downloads when the dialog opens, the first time, as the dialog's content mounts. */
export function StructureOutput ({open, onClose, title, structure}: DialogProps & {structure: StructureData | null}) {
    return (
        <BaseDialog open={open} onClose={onClose} title={title} maxWidth="lg">
            {structure ? (
                <StructureLargeView key={structureKey(structure)} data={structure} />
            ) : (
                <div style={{color: "#888", fontSize: 12}}>No data</div>
            )}
        </BaseDialog>
    );
}
