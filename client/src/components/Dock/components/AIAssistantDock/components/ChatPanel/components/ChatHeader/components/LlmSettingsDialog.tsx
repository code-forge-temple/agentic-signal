/************************************************************************
 *    Copyright (C) 2025 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useEffect, useState} from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Slider from '@mui/material/Slider';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import {BaseDialog} from '../../../../../../../../BaseDialog';
import {useLlmSettings} from '../../../../../hooks/useLlmSettings';
import {
    LlmSettingsDraft,
    TEMPERATURE_MAX,
    TEMPERATURE_MIN,
    fromDraft,
    getModelSettings,
    toDraft
} from '../../../../../utils/llmSettings';
import {contextWindowMax, isCloudModel} from '../../../../../../../../../services/llm/contextWindow';
import {useModelContextLength} from '../../../../../../../../../hooks/useModelContextLength';
import {ContextWindowSetting} from '../../../../../../../../ContextWindowSetting';
import {THINK_LEVELS} from '../../../../../../../../../services/llm/types';


type LlmSettingsDialogProps = {
    open: boolean;
    model: string;
    onClose: () => void;
};

const ROW_SX = {display: 'flex', alignItems: 'center', gap: 2, mb: 1, ml: 1.5};
const LABEL_SX = {minWidth: 150};
const CAPTION_SX = {ml: 1.5, mb: 2, color: 'rgba(255, 255, 255, 0.6)'};

export const LlmSettingsDialog = ({open, model, onClose}: LlmSettingsDialogProps) => {
    const {settingsMap, saveModelSettings} = useLlmSettings();
    const [draft, setDraft] = useState<LlmSettingsDraft>(() => toDraft({}));

    /*
     * Seeded from an effect rather than in the render body: getModelSettings/toDraft return a
     * fresh object every call, so using one as a dependency would reseed on every render and
     * snap the sliders back mid-drag. settingsMap is memoized by the hook, which is what makes
     * this safe.
     */
    useEffect(() => {
        if (!open) return;

        setDraft(toDraft(getModelSettings(settingsMap, model)));
    }, [open, model, settingsMap]);

    const modelMax = useModelContextLength(model, open);

    const handleSave = () => {
        saveModelSettings(model, fromDraft({
            ...draft,
            // Never stored for a cloud model: Ollama Cloud ignores num_ctx outright, so keeping
            // a value here would only mislead the gauge and the next person to open this dialog.
            contextWindowEnabled: isCloudModel(model) ? false : draft.contextWindowEnabled,
            contextWindow: Math.min(draft.contextWindow, contextWindowMax(modelMax, draft.contextWindow)),
        }));

        onClose();
    };

    return (
        <BaseDialog
            open={open}
            onClose={onClose}
            title={`Model Settings — ${model}`}
            maxWidth="sm"
            actions={
                <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button variant="contained" onClick={handleSave}>Save</Button>
                </>
            }
        >
            <Box sx={{display: 'flex', flexDirection: 'column', width: '100%'}}>
                <Box sx={ROW_SX}>
                    <FormControlLabel
                        control={
                            <Switch
                                size="small"
                                checked={draft.think}
                                onChange={e => setDraft(prev => ({...prev, think: e.target.checked}))}
                            />
                        }
                        label={<Typography variant="body2">Thinking</Typography>}
                        sx={LABEL_SX}
                    />
                    <Select
                        size="small"
                        disabled={!draft.think}
                        value={draft.thinkLevel}
                        onChange={e => setDraft(prev => ({...prev, thinkLevel: e.target.value as LlmSettingsDraft['thinkLevel']}))}
                        sx={{flex: 1}}
                    >
                        <MenuItem value="default">Model default</MenuItem>
                        {THINK_LEVELS.map(level => (
                            <MenuItem key={level} value={level}>{level}</MenuItem>
                        ))}
                    </Select>
                </Box>

                <Typography variant="caption" sx={CAPTION_SX}>
                    {/* eslint-disable-next-line max-len */}
                    {"A level tunes how long the reasoning trace runs. Not every model honours Off — some always reason and ignore the switch, and for those a level is the only control over the trace."}
                </Typography>

                <Box sx={ROW_SX}>
                    <FormControlLabel
                        control={
                            <Switch
                                size="small"
                                checked={draft.temperatureEnabled}
                                onChange={e => setDraft(prev => ({...prev, temperatureEnabled: e.target.checked}))}
                            />
                        }
                        label={<Typography variant="body2">Temperature</Typography>}
                        sx={LABEL_SX}
                    />
                    <Slider
                        size="small"
                        disabled={!draft.temperatureEnabled}
                        min={TEMPERATURE_MIN}
                        max={TEMPERATURE_MAX}
                        step={0.1}
                        value={draft.temperature}
                        onChange={(_, value) => setDraft(prev => ({...prev, temperature: value as number}))}
                        valueLabelDisplay="auto"
                        sx={{flex: 1}}
                    />
                    <Typography variant="body2" sx={{minWidth: 28, textAlign: 'right'}}>
                        {draft.temperature.toFixed(1)}
                    </Typography>
                </Box>

                <ContextWindowSetting
                    model={model}
                    enabled={draft.contextWindowEnabled}
                    value={draft.contextWindow}
                    modelMax={modelMax}
                    onChange={change => setDraft(prev => ({
                        ...prev,
                        ...("enabled" in change ? {contextWindowEnabled: change.enabled} : {contextWindow: change.value}),
                    }))}
                    labelSx={LABEL_SX}
                >
                    {modelMax ? `Model maximum: ${modelMax.toLocaleString()} tokens.` : 'Model maximum unknown.'}
                    {/* eslint-disable-next-line max-len */}
                    {" Left off, Ollama picks its own default from the server's free VRAM (4K below 24 GiB, 32K up to 48 GiB, 256K above). Changing this makes Ollama reload the model, so the next reply is slower."}
                </ContextWindowSetting>
            </Box>
        </BaseDialog>
    );
};
