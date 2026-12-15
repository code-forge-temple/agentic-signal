/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import FormControl from "@mui/material/FormControl";
import FormHelperText from "@mui/material/FormHelperText";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import {SxProps, Theme} from "@mui/material/styles";
import {modelOptions} from "../../hooks/useFetchModels";


const DEFAULT_MISSING_HELP = "Choose another model, or pull it in Settings → Ollama.";

type ModelSelectProps = {
    id: string;
    label: string;
    value: string;
    models: string[];
    isFetchingModels: boolean;
    /** Ollama doesn't have `value`: it stays selected, in red, with what to do below it. */
    missing: boolean;
    /** What to do about a missing model, after "<model> isn't installed on your Ollama." */
    missingHelp?: string;
    /** A line below the field while the model isn't missing, such as why the list is empty. */
    help?: string;
    disabled?: boolean;
    /** Text after an option's name, such as " (locked by collection)". */
    optionSuffix?: (model: string) => string;
    onChange: (model: string) => void;
    sx?: SxProps<Theme>;
};

/** A mandatory choice of one of Ollama's models. A model Ollama doesn't have is kept, so the user sees which it was. */
export function ModelSelect ({
    id,
    label,
    value,
    models,
    isFetchingModels,
    missing,
    missingHelp = DEFAULT_MISSING_HELP,
    help,
    disabled = false,
    optionSuffix,
    onChange,
    sx,
}: ModelSelectProps) {
    const labelId = `${id}-label`;
    const helperText = missing ? `${value} isn't installed on your Ollama. ${missingHelp}` : help;

    return (
        <FormControl fullWidth size="small" required error={missing} sx={sx}>
            <InputLabel id={labelId}>{label}</InputLabel>
            <Select
                labelId={labelId}
                label={label}
                value={value || ""}
                onChange={event => onChange(event.target.value)}
                disabled={isFetchingModels || disabled}
            >
                <MenuItem value="" disabled>
                    {isFetchingModels ? "Loading models..." : "Select a model..."}
                </MenuItem>
                {modelOptions(value, models).map(model => (
                    <MenuItem key={model} value={model}>
                        {`${model}${missing && model === value ? " (not installed)" : ""}${optionSuffix?.(model) ?? ""}`}
                    </MenuItem>
                ))}
            </Select>
            {helperText && <FormHelperText>{helperText}</FormHelperText>}
        </FormControl>
    );
}
