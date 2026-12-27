/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import Box from "@mui/material/Box";
import FormControlLabel from "@mui/material/FormControlLabel";
import Slider from "@mui/material/Slider";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import type {SxProps} from "@mui/material/styles";
import {useState, type ReactNode} from "react";
import {CONTEXT_WINDOW_MIN, CONTEXT_WINDOW_STEP, contextWindowMax, isCloudModel} from "../../services/llm/contextWindow";


type ContextWindowSettingProps = {
    model: string;
    enabled: boolean;
    value: number;
    /** The model's largest window; null or undefined when it isn't known. */
    modelMax: number | null | undefined;
    onChange: (change: {enabled: boolean} | {value: number}) => void;
    /** The slider can't be moved, though the setting may be on. */
    readOnly?: boolean;
    disabled?: boolean;
    labelSx?: SxProps;
    /** What's said below the slider. */
    children: ReactNode;
};

const CAPTION_SX = {ml: 1.5, mb: 2, color: "rgba(255, 255, 255, 0.6)"};

/** The context window's switch and slider, in the AI Buddy's model settings and in the AI node's. */
export function ContextWindowSetting ({model, enabled, value, modelMax, onChange, readOnly = false, disabled = false, labelSx, children}: ContextWindowSettingProps) {
    // Kept as the slider moves down: a maximum that followed the value would change the scale under the pointer.
    const [highest, setHighest] = useState(value);

    if (value > highest) setHighest(value);

    // Left out for a cloud model rather than shown disabled: the setting has no effect there at all, so even a greyed-out
    // control would imply it could be turned on.
    if (isCloudModel(model)) {
        return (
            <Typography variant="caption" sx={CAPTION_SX}>
                {modelMax
                    ? `Context window: fixed at this cloud model's maximum of ${modelMax.toLocaleString()} tokens.`
                    : "Context window: fixed at this cloud model's maximum."}
                {" Cloud models run on Ollama's servers, not this machine — they always allocate the full window, and Ollama silently ignores any size set here."}
            </Typography>
        );
    }

    const max = contextWindowMax(modelMax, highest);
    // MUI renders the thumb off the track and warns when value > max.
    const shown = Math.min(value, max);

    return (
        <>
            <Box sx={{display: "flex", alignItems: "center", gap: 2, mb: 0.5, ml: 1.5}}>
                <FormControlLabel
                    disabled={disabled}
                    control={<Switch size="small" checked={enabled} onChange={event => onChange({enabled: event.target.checked})} />}
                    label={<Typography variant="body2">Context Window</Typography>}
                    sx={labelSx}
                />
                <Slider
                    size="small"
                    aria-label="Context window in tokens"
                    disabled={!enabled || readOnly || disabled}
                    min={CONTEXT_WINDOW_MIN}
                    max={max}
                    step={CONTEXT_WINDOW_STEP}
                    value={shown}
                    onChange={(_, size) => onChange({value: size as number})}
                    valueLabelDisplay="auto"
                    sx={{flex: 1}}
                />
                <Typography variant="body2" sx={{minWidth: 52, textAlign: "right"}}>
                    {shown.toLocaleString()}
                </Typography>
            </Box>
            <Typography variant="caption" sx={CAPTION_SX}>{children}</Typography>
        </>
    );
}
