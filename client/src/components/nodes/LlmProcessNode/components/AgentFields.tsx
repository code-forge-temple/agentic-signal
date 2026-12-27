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
import {ContextWindowSetting} from "../../../ContextWindowSetting";
import {ModelSelect} from "../../../ModelSelect";
import {useReadOnlyLayer} from "../../../../context/WorkflowLayerContext";
import {useModelMissing} from "../../../../hooks/useFetchModels";
import {useModelContextLength} from "../../../../hooks/useModelContextLength";
import {useCanThink} from "../../../../stores/ollamaModels";
import {AgentSettings} from "../types/workflow";


/** The models Ollama has, as Settings shows them. */
export type ModelList = {models: string[]; isFetchingModels: boolean};

type AgentFieldsProps = {
    id: string;
    /** What this agent does. */
    hint: string;
    settings: AgentSettings;
    change: (changes: Partial<AgentSettings>) => void;
    modelList: ModelList;
    disabled?: boolean;
};

const HINT_SX = {display: "block", mb: 2, ml: 0.25, color: "rgba(255, 255, 255, 0.6)"};
const ROW_SX = {display: "flex", alignItems: "center", gap: 2, ml: 1.5};
// Disabled fields leave their labels and captions as they are.
const DISABLED_SX = {"& .MuiTypography-root, & .MuiInputLabel-root": {color: "text.disabled"}};

type SettingProps = Pick<AgentFieldsProps, "settings" | "change" | "disabled">;

function ThinkingSetting ({settings, change, disabled, model}: SettingProps & {model: string}) {
    const thinks = useCanThink(model);

    return (
        <Box sx={{...ROW_SX, mb: 1}}>
            <FormControlLabel
                disabled={disabled || !thinks}
                control={<Switch size="small" checked={Boolean(settings.think) && thinks} onChange={event => change({think: event.target.checked})} />}
                label={<Typography variant="body2">Thinking</Typography>}
            />
            {!thinks && <Typography variant="caption" sx={{color: "rgba(255, 255, 255, 0.6)"}}>This model can't think.</Typography>}
        </Box>
    );
}

function TemperatureSetting ({settings, change, disabled}: SettingProps) {
    // The theme's read-only default doesn't reach a slider that says whether it's disabled.
    const readOnly = useReadOnlyLayer();

    return (
        <Box sx={{...ROW_SX, mb: 2}}>
            <FormControlLabel
                disabled={disabled}
                control={<Switch size="small" checked={Boolean(settings.temperatureEnabled)} onChange={event => change({temperatureEnabled: event.target.checked})} />}
                label={<Typography variant="body2">Temperature</Typography>}
            />
            <Slider
                size="small"
                aria-label="Temperature value"
                disabled={disabled || !settings.temperatureEnabled || readOnly}
                min={0}
                max={2}
                step={0.1}
                value={settings.temperature}
                onChange={(_, value) => change({temperature: value as number})}
                valueLabelDisplay="auto"
                sx={{flex: 1}}
            />
            <Typography variant="body2" sx={{minWidth: 28, textAlign: "right"}}>
                {settings.temperature.toFixed(1)}
            </Typography>
        </Box>
    );
}

/** One agent's model, and that model's thinking, temperature and context window. */
export function AgentFields ({id, hint, settings, change, modelList, disabled = false}: AgentFieldsProps) {
    const readOnly = useReadOnlyLayer();
    const {model} = settings;
    const modelMissing = useModelMissing(model);
    const modelMax = useModelContextLength(model, true);

    return (
        <>
            <Typography variant="caption" sx={HINT_SX}>{hint}</Typography>
            <Box sx={disabled ? DISABLED_SX : undefined}>
                <ModelSelect
                    id={id}
                    label="LLM Model"
                    value={model}
                    {...modelList}
                    missing={modelMissing && !disabled}
                    disabled={disabled}
                    onChange={value => change({model: value})}
                    sx={{mb: 2}}
                />
                <ThinkingSetting settings={settings} change={change} disabled={disabled} model={model} />
                <TemperatureSetting settings={settings} change={change} disabled={disabled} />
                <ContextWindowSetting
                    model={model}
                    enabled={settings.contextWindowEnabled ?? false}
                    value={settings.contextWindow}
                    modelMax={modelMax}
                    onChange={setting => change("enabled" in setting ? {contextWindowEnabled: setting.enabled} : {contextWindow: setting.value})}
                    readOnly={readOnly}
                    disabled={disabled}
                >
                    How much the model can read and write in one request. More takes more memory.
                    {modelMax ? ` This model: up to ${modelMax.toLocaleString()}.` : ""}
                </ContextWindowSetting>
            </Box>
        </>
    );
}
