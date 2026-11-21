/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import AceEditor from "react-ace";
import "ace-builds/src-noconflict/mode-json";
import "ace-builds/src-noconflict/mode-javascript";
import "ace-builds/src-noconflict/mode-markdown";
import "ace-builds/src-noconflict/mode-html";
import "ace-builds/src-noconflict/mode-text";
import "ace-builds/src-noconflict/mode-css";
import "ace-builds/src-noconflict/mode-scss";
import "ace-builds/src-noconflict/mode-typescript";
import "ace-builds/src-noconflict/mode-xml";
import "ace-builds/src-noconflict/mode-csv";
import "ace-builds/src-noconflict/mode-yaml";
import "ace-builds/src-noconflict/mode-ini";
import "ace-builds/src-noconflict/mode-sh";
import "ace-builds/src-noconflict/mode-sql";
import "ace-builds/src-noconflict/mode-python";
import "ace-builds/src-noconflict/mode-java";
import "ace-builds/src-noconflict/mode-c_cpp";
import "ace-builds/src-noconflict/mode-batchfile";
import "ace-builds/src-noconflict/theme-terminal";
import {AceEditorMode} from "./types";
import {withDefaults} from "../../utils";
import {useReadOnlyLayer} from "../../context/WorkflowLayerContext";
import {usePageTooltip} from "./usePageTooltip";
import './CodeEditor.scss';


type CodeEditorProps = {
    value?: string;
    onChange?: (value: string) => void;
    placeholder?: string;
    readOnly?: boolean;
    disabled?: boolean;
    mode?: AceEditorMode;
    height?: string;
    width?: string;
    minHeight?: string;
    showLineNumbers?: boolean;
};

const CODE_EDITOR_DEFAULTS = {
    value: "",
    placeholder: "",
    readOnly: false,
    disabled: false,
    mode: "json",
    height: "100%",
    width: "100%",
    minHeight: "400px",
    showLineNumbers: false,
} satisfies Required<Omit<CodeEditorProps, "onChange">>;

export function CodeEditor (props: CodeEditorProps) {
    const {value, onChange, placeholder, readOnly, disabled, mode, height, width, minHeight, showLineNumbers} = withDefaults(props, CODE_EDITOR_DEFAULTS);
    // Ace isn't an MUI field, so the read-only dialog theme doesn't reach it.
    const layerReadOnly = useReadOnlyLayer();
    const putTooltipOnPage = usePageTooltip();

    return (
        <div className={`code-editor-container${disabled ? " disabled" : ""}`}>
            <AceEditor
                placeholder={placeholder}
                mode={mode}
                theme="terminal"
                fontSize={14}
                lineHeight={19}
                showPrintMargin={true}
                showGutter={true}
                highlightActiveLine={true}
                value={value}
                onChange={onChange}
                onLoad={putTooltipOnPage}
                readOnly={readOnly || disabled || layerReadOnly}
                width={width}
                height={height}
                style={{minHeight}}
                setOptions={{
                    enableBasicAutocompletion: false,
                    enableLiveAutocompletion: false,
                    enableSnippets: false,
                    enableMobileMenu: true,
                    showLineNumbers,
                    tabSize: 4,
                    useWorker: false,
                }}
            />
        </div>
    );
}