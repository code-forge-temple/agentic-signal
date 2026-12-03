/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Switch from "@mui/material/Switch";
import {CodeEditor} from "../../../CodeEditor";
import {FieldsetGroup} from "../../../FieldsetGroup";
import {DebouncedTextField} from "../../../DebouncedTextField";
import {useDebouncedState} from "../../../../hooks/useDebouncedState";
import {API_REQUEST_NODE_INPUT_JSON_SCHEMA} from "../types/input.types";
import {API_REPLY_TYPES, API_REQUEST_METHODS} from "@shared/types.gen";
import {ApiRequestNodeData} from "../types/workflow";
import {adoptedRequest, asEditorText, LocalSwitchTarget, RequestConfig} from "../utils/request";
import {HeadersEditor} from "./HeadersEditor";
import {LocalAddressSwitch} from "./LocalAddressSwitch";


type ApiRequestSettingsProps = {
    data: ApiRequestNodeData;
    /** What the fields show: the upstream request while it comes from there, the node's own otherwise. */
    shown: RequestConfig;
    localSwitch: LocalSwitchTarget;
    onChange: (config: Partial<ApiRequestNodeData>) => void;
};

type ChoiceProps<T extends string> = {
    label: string;
    value: T | undefined;
    options: readonly T[];
    disabled: boolean;
    onChange: (value: T) => void;
};

// Upstream can leave a value out or send one that isn't an option ("blob", "post"): it shows as none chosen.
function Choice<T extends string> ({label, value, options, disabled, onChange}: ChoiceProps<T>) {
    const labelId = `api-request-${label.toLowerCase().replace(/\W+/g, "-")}`;
    const chosen = value !== undefined && options.includes(value) ? value : "";

    return (
        <FormControl fullWidth size="small" sx={{mb: 2, mt: 1}}>
            <InputLabel id={labelId}>{label}</InputLabel>
            <Select labelId={labelId} label={label} value={chosen} disabled={disabled} onChange={event => onChange(event.target.value as T)}>
                <MenuItem value="" disabled>Select…</MenuItem>
                {options.map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
            </Select>
        </FormControl>
    );
}

function BodyEditor ({body, disabled, onChange}: { body: string; disabled: boolean; onChange: (body: string) => void }) {
    const [text, setText] = useDebouncedState({callback: onChange, initialValue: body});

    return (
        <FieldsetGroup title="Body">
            <CodeEditor mode="text" value={text} onChange={setText} disabled={disabled} minHeight="200px" placeholder='{"query": "..."}' />
        </FieldsetGroup>
    );
}

// The node's own setting, also while the request comes from upstream: it says how the reply is read, not what's sent.
function NotFoundSwitch ({checked, onChange}: { checked: boolean; onChange: (checked: boolean) => void }) {
    return (
        <>
            <FormControlLabel
                sx={{m: 0}}
                control={<Switch checked={checked} onChange={event => onChange(event.target.checked)} />}
                label="A 404 (not found) is an empty reply"
                labelPlacement="start"
            />
            <FormHelperText sx={{mb: 1}}>
                Passes on an empty reply instead of failing (null; no rows for csv, empty text for text), for APIs that answer a search with no match this way.
            </FormHelperText>
        </>
    );
}

export function ApiRequestSettings ({data, shown, localSwitch, onChange}: ApiRequestSettingsProps) {
    const fromUpstream = data.dataProvidedByUpstream;
    // The editors read their value once. While the request comes from upstream they only show it, so each new one
    // remounts them; the node's own values change only by typing there, which must keep the editor (and its cursor).
    const editorKey = fromUpstream ? `upstream-${JSON.stringify([shown.headers, shown.body])}` : "own";
    // The values shown become the node's own (those that are valid), so switching keeps the request it shows.
    const switchSource = (checked: boolean) => onChange({...adoptedRequest(shown, data), dataProvidedByUpstream: checked});

    return (
        <>
            <FieldsetGroup title={`Expected Input Format ${fromUpstream ? "*" : "(when Provided by Upstream)"}`} height="100%" collapsible defaultCollapsed>
                <CodeEditor mode="json" value={API_REQUEST_NODE_INPUT_JSON_SCHEMA} readOnly disabled={!fromUpstream} showLineNumbers />
            </FieldsetGroup>
            <FormControlLabel
                sx={{m: 0, mb: 2}}
                control={<Switch checked={fromUpstream} onChange={event => switchSource(event.target.checked)} />}
                label="Provided by Upstream"
                labelPlacement="start"
            />
            <FieldsetGroup title="Request">
                <DebouncedTextField label="URL *" variant="outlined" fullWidth value={shown.url ?? ""} onChange={url => onChange({url})} sx={{mb: 2}} disabled={fromUpstream} />
                <LocalAddressSwitch {...localSwitch} />
                <Choice label="Method *" value={shown.method} options={API_REQUEST_METHODS} disabled={fromUpstream} onChange={method => onChange({method})} />
                <Choice label="Data Type *" value={shown.dataType} options={API_REPLY_TYPES} disabled={fromUpstream} onChange={dataType => onChange({dataType})} />
                <NotFoundSwitch checked={data.notFoundIsEmpty ?? false} onChange={notFoundIsEmpty => onChange({notFoundIsEmpty})} />
            </FieldsetGroup>
            <HeadersEditor key={`headers-${editorKey}`} headers={shown.headers} disabled={fromUpstream} onChange={headers => onChange({headers})} />
            {shown.method === "POST" && <BodyEditor key={`body-${editorKey}`} body={asEditorText(shown.body)} disabled={fromUpstream} onChange={body => onChange({body})} />}
        </>
    );
}
