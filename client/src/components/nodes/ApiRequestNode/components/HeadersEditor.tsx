/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useEffect, useState} from "react";
import FormHelperText from "@mui/material/FormHelperText";
import {useSnackbar} from "notistack";
import {CodeEditor} from "../../../CodeEditor";
import {FieldsetGroup} from "../../../FieldsetGroup";
import {useDebouncedState} from "../../../../hooks/useDebouncedState";
import {useLatestValue} from "../../../../hooks/useLatestValue";
import {RequestHeaders} from "../types/workflow";
import {headersText, parseHeadersText, unsavedHeadersWarning} from "../utils/headers";


type HeadersEditorProps = {
    headers: RequestHeaders;
    disabled: boolean;
    onChange: (headers: RequestHeaders) => void;
};

/** Headers as a JSON object: saved once they read as one, with a note while they don't, and a message if closed so. */
export function HeadersEditor ({headers, disabled, onChange}: HeadersEditorProps) {
    const [problem, setProblem] = useState<string>();
    const [text, setText] = useDebouncedState({
        callback: (value: string) => {
            const parsed = parseHeadersText(value);

            setProblem("problem" in parsed ? parsed.problem : undefined);

            if ("headers" in parsed) onChange(parsed.headers);
        },
        initialValue: headersText(headers),
    });
    const {enqueueSnackbar} = useSnackbar();
    const textRef = useLatestValue(text);

    useEffect(() => () => {
        const warning = unsavedHeadersWarning(textRef.current, disabled);

        if (warning) enqueueSnackbar(warning, {variant: "warning"});
    }, [disabled, enqueueSnackbar, textRef]);

    return (
        <FieldsetGroup title="Headers">
            <CodeEditor
                mode="json"
                value={text}
                onChange={setText}
                disabled={disabled}
                minHeight="200px"
                placeholder={'{"Accept": "application/json", "X-Api-Key": "{{MY_KEY}}"}'}
            />
            {problem && <FormHelperText error>{problem}</FormHelperText>}
        </FieldsetGroup>
    );
}
