/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {BaseDialog} from './BaseDialog';
import {WorkflowLayerContext} from '../../context/WorkflowLayerContext';
import {AI_LAYER_READ_ONLY_DIALOG_HINT} from '../../context/LayersContextBase';


afterEach(cleanup);

// A settings dialog with a text field, a switch and a select, on the AI Buddy layer or on one of the user's.
function renderSettings (isAiLayer: boolean) {
    const onToggle = vi.fn();

    render(
        <WorkflowLayerContext.Provider value={{isActive: true, layerId: 'layer', isAiLayer}}>
            <BaseDialog open onClose={() => {}} title="Settings">
                <TextField label="Prompt" defaultValue="hello" />
                <Switch slotProps={{input: {'aria-label': 'Thinking'}}} checked={false} onChange={onToggle} />
                <TextField select label="Model" value="a" onChange={() => {}}>
                    <MenuItem value="a">a</MenuItem>
                    <MenuItem value="b">b</MenuItem>
                </TextField>
            </BaseDialog>
        </WorkflowLayerContext.Provider>
    );

    fireEvent.click(screen.getByLabelText('Thinking'));
    fireEvent.mouseDown(screen.getByRole('combobox'));

    return {onToggle};
}

describe('BaseDialog', () => {
    it('names each open dialog after its own title', () => {
        render(
            <>
                <BaseDialog open onClose={() => {}} title="Settings">settings</BaseDialog>
                <BaseDialog open onClose={() => {}} title="Logs">logs</BaseDialog>
            </>
        );

        // hidden: MUI hides the earlier dialog from screen readers when another opens.
        expect(screen.getByRole('dialog', {name: 'Settings', hidden: true}).textContent).toContain('settings');
        expect(screen.getByRole('dialog', {name: 'Logs', hidden: true}).textContent).toContain('logs');
    });

    it('on the AI Buddy layer, lets its fields be read but not changed, and says why with a lock', () => {
        const {onToggle} = renderSettings(true);

        expect(screen.getByLabelText('Prompt')).toHaveProperty('readOnly', true);
        expect(onToggle).not.toHaveBeenCalled();
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.getByRole('img', {name: AI_LAYER_READ_ONLY_DIALOG_HINT})).toBeTruthy();
    });

    it('on the user\'s own layers, leaves its fields editable, with no lock', () => {
        const {onToggle} = renderSettings(false);

        expect(screen.getByLabelText('Prompt')).toHaveProperty('readOnly', false);
        expect(onToggle).toHaveBeenCalledOnce();
        expect(screen.getByRole('listbox')).toBeTruthy();
        expect(screen.queryByRole('img', {name: AI_LAYER_READ_ONLY_DIALOG_HINT})).toBeNull();
    });
});
