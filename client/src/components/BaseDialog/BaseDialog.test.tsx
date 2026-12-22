/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import {StrictMode, useState} from 'react';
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

// A button that opens a dialog and a message box beside it. The dialog stays mounted while closed, as a node's do, or
// is mounted only while open, as the AI Buddy's cards do.
function OpenerAndDialog ({keepsDialog}: {keepsDialog: boolean}) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>Open large</button>
            <textarea aria-label="Message" />
            {(open || keepsDialog) && <BaseDialog open={open} onClose={() => setOpen(false)} title="Card">card</BaseDialog>}
        </>
    );
}

// As the vault's settings: a dialog opened from inside another, whose page is still usable.
function DialogInDialog () {
    const [open, setOpen] = useState(false);
    const [innerOpen, setInnerOpen] = useState(false);

    return (
        <>
            <button type="button" onClick={() => setOpen(true)}>Settings</button>
            <BaseDialog open={open} onClose={() => setOpen(false)} title="Settings">
                <button type="button" onClick={() => setInnerOpen(true)}>Change Password</button>
                <BaseDialog open={innerOpen} onClose={() => setInnerOpen(false)} title="Password">password</BaseDialog>
            </BaseDialog>
        </>
    );
}

// As the RAG node's collection list: an item closes the menu and opens a dialog at once.
function MenuAndDialog () {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const [open, setOpen] = useState(false);

    return (
        <>
            <button type="button" onClick={event => setAnchor(event.currentTarget)}>Collections</button>
            <Menu open={anchor !== null} anchorEl={anchor} onClose={() => setAnchor(null)}>
                <MenuItem onClick={() => { setAnchor(null); setOpen(true); }}>Delete</MenuItem>
            </Menu>
            <BaseDialog open={open} onClose={() => setOpen(false)} title="Delete the Collection">sure?</BaseDialog>
        </>
    );
}

function openFromButton (keepsDialog: boolean) {
    render(<StrictMode><OpenerAndDialog keepsDialog={keepsDialog} /></StrictMode>);

    const opener = screen.getByRole('button', {name: 'Open large'});

    opener.focus();
    fireEvent.click(opener);

    const focus = vi.spyOn(opener, 'focus');
    const closeButton = screen.getByText('Close', {selector: 'button'});

    return {opener, focus, closeButton};
}

describe('closing a dialog', () => {
    it.each([true, false])('gives focus back to what opened it, without scrolling to it (dialog kept mounted: %s)', (keepsDialog) => {
        const {opener, focus, closeButton} = openFromButton(keepsDialog);

        expect(document.activeElement).toBe(closeButton);
        fireEvent.click(closeButton);

        expect(document.activeElement).toBe(opener);
        expect(focus.mock.calls).toEqual([[{preventScroll: true}]]);
    });

    it('gives focus back to where the user went on working, not to what opened it', () => {
        const {focus, closeButton} = openFromButton(false);
        const message = screen.getByLabelText('Message');

        message.focus();
        // As a click on it does in a browser, before the click itself.
        closeButton.focus();
        fireEvent.click(closeButton);

        expect(document.activeElement).toBe(message);
        expect(focus).not.toHaveBeenCalled();
    });

    it('leaves focus outside the dialog where it is', () => {
        const {closeButton} = openFromButton(false);
        const message = screen.getByLabelText('Message');

        message.focus();

        const focusAgain = vi.spyOn(message, 'focus');

        fireEvent.click(closeButton);

        expect(document.activeElement).toBe(message);
        expect(focusAgain).not.toHaveBeenCalled();
    });

    it('gives focus back to the place before, when the last one can\'t take it', () => {
        const {opener, closeButton} = openFromButton(false);
        const message = screen.getByLabelText<HTMLTextAreaElement>('Message');

        message.focus();
        // As the chat's message box is while a reply comes in.
        message.disabled = true;
        closeButton.focus();
        fireEvent.click(closeButton);

        expect(document.activeElement).toBe(opener);
    });

    it.each([true, false])('passes over a dialog opened inside it, which closes with it (focus still in that one: %s)', (focusInside) => {
        render(<StrictMode><DialogInDialog /></StrictMode>);

        const opener = screen.getByRole('button', {name: 'Settings'});

        opener.focus();
        fireEvent.click(opener);

        const inner = screen.getByText('Change Password', {selector: 'button'});

        inner.focus();
        fireEvent.click(inner);

        const [closeSettings, closePassword] = screen.getAllByText('Close', {selector: 'button'});

        closePassword.focus();

        if (!focusInside) closeSettings.focus();

        fireEvent.click(closeSettings);

        expect(document.activeElement).toBe(opener);
    });

    it('gives focus back to the menu\'s button when it was opened from a menu item, gone by then', async () => {
        render(<MenuAndDialog />);

        const trigger = screen.getByRole('button', {name: 'Collections'});

        trigger.focus();
        fireEvent.click(trigger);

        const item = screen.getByRole('menuitem', {name: 'Delete'});

        item.focus();
        fireEvent.click(item);
        await waitFor(() => expect(item.isConnected).toBe(false));

        const closeButton = screen.getByText('Close', {selector: 'button'});

        closeButton.focus();
        fireEvent.click(closeButton);

        expect(document.activeElement).toBe(trigger);
    });
});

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
