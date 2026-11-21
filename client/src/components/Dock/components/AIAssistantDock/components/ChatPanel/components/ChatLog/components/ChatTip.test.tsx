/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {ChatTip, TIP_HIDDEN_KEY} from './ChatTip';
import {useGlobalConfig} from '../../../../../../../../../stores/globalConfig';


const STORAGE_KEY = `agentic-signal.globalData.${TIP_HIDDEN_KEY}`;

beforeEach(() => {
    localStorage.clear();
    useGlobalConfig.setState({globalData: {}});
});

afterEach(() => {
    cleanup();
});

describe('ChatTip', () => {
    it('shows the tip, with the context window the AI Buddy needs', () => {
        render(<ChatTip minimumContext={32768} />);

        expect(screen.getByText(/context window of at least 32K tokens/)).toBeTruthy();
        expect(screen.queryByLabelText('Show the tip')).toBeNull();
    });

    it('closes with its ×, leaving an ⓘ that opens it again', () => {
        render(<ChatTip minimumContext={32768} />);

        fireEvent.click(screen.getByLabelText('Close the tip'));

        expect(screen.queryByText(/context window of at least/)).toBeNull();

        fireEvent.click(screen.getByLabelText('Show the tip'));

        expect(screen.getByText(/context window of at least 32K tokens/)).toBeTruthy();
    });

    it('leaves no tooltip open after a click switches it, either way', async () => {
        render(<ChatTip minimumContext={32768} />);

        fireEvent.mouseOver(screen.getByLabelText('Close the tip'));
        await screen.findByRole('tooltip');
        fireEvent.click(screen.getByLabelText('Close the tip'));

        expect(screen.queryByRole('tooltip')).toBeNull();

        fireEvent.mouseOver(screen.getByLabelText('Show the tip'));
        await screen.findByRole('tooltip');
        fireEvent.click(screen.getByLabelText('Show the tip'));

        expect(screen.queryByRole('tooltip')).toBeNull();
    });

    it('stays closed across restarts', () => {
        render(<ChatTip minimumContext={32768} />);
        fireEvent.click(screen.getByLabelText('Close the tip'));

        expect(localStorage.getItem(STORAGE_KEY)).toBe('true');

        fireEvent.click(screen.getByLabelText('Show the tip'));

        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });
});
