/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {StartMaximizedSwitch} from './StartMaximizedSwitch';

const {getStartMaximized, setStartMaximized, enqueueSnackbar} = vi.hoisted(() => ({
    getStartMaximized: vi.fn<() => Promise<boolean>>(),
    setStartMaximized: vi.fn<(value: boolean) => Promise<void>>(),
    enqueueSnackbar: vi.fn(),
}));

vi.mock('../../../../../../../services/windowSettings', () => ({getStartMaximized, setStartMaximized}));
vi.mock('notistack', () => ({useSnackbar: () => ({enqueueSnackbar})}));

async function renderLoaded (saved: boolean) {
    getStartMaximized.mockResolvedValue(saved);
    render(<StartMaximizedSwitch />);

    const toggle = screen.getByLabelText<HTMLInputElement>('Start maximized');

    await waitFor(() => expect(toggle.disabled).toBe(false));

    return toggle;
}


describe('StartMaximizedSwitch', () => {
    afterEach(() => {
        cleanup();
        vi.clearAllMocks();
    });

    it('is disabled until the saved value arrives, then shows it', async () => {
        let answer: (value: boolean) => void = () => {};

        getStartMaximized.mockReturnValue(new Promise((resolve) => {
            answer = resolve;
        }));
        render(<StartMaximizedSwitch />);

        const toggle = screen.getByLabelText<HTMLInputElement>('Start maximized');

        expect(toggle.disabled).toBe(true);

        answer(true);

        await waitFor(() => expect(toggle.checked).toBe(true));
        expect(toggle.disabled).toBe(false);
    });

    it('saves each change', async () => {
        setStartMaximized.mockResolvedValue();

        const toggle = await renderLoaded(false);

        fireEvent.click(toggle);

        expect(toggle.checked).toBe(true);
        expect(setStartMaximized).toHaveBeenCalledWith(true);
    });

    it('turns back and says so when saving fails', async () => {
        setStartMaximized.mockRejectedValue(new Error('disk full'));

        const toggle = await renderLoaded(false);

        fireEvent.click(toggle);

        await waitFor(() => expect(toggle.checked).toBe(false));
        expect(enqueueSnackbar).toHaveBeenCalledWith("Couldn't save Start maximized: disk full", {variant: "error"});
    });
});
