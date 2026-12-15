/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {beforeEach, describe, expect, it, vi} from 'vitest';
import {clearAppData, REOPEN_SETTINGS_FLAG} from './clearAppData';
import {setStartMaximized} from '../../../../services/windowSettings';
import {VAULT_STORAGE_KEY} from '../../../../services/vault/vault';
import {UPDATE_NOTIFIED_KEY} from '../../../App/components/VersionTag';


const desktop = vi.hoisted(() => ({current: true}));

vi.mock('../../../../utils', async importOriginal => ({...await importOriginal<object>(), isTauri: () => desktop.current}));
vi.mock('../../../../services/windowSettings', () => ({setStartMaximized: vi.fn(async () => {})}));
// Only its key: the component needs a constant the build defines.
vi.mock('../../../App/components/VersionTag', () => ({UPDATE_NOTIFIED_KEY: 'agentic-signal.updateNotified'}));

const SAVED = {
    ollamaHost: 'http://192.168.0.11:11434',
    'agentic-signal.globalData.selectedModel': 'gemma4:e4b',
    [UPDATE_NOTIFIED_KEY]: '3.9.0',
    [VAULT_STORAGE_KEY]: '{"salt":"x"}',
};

const saved = () => Object.keys(SAVED).filter(key => localStorage.getItem(key) !== null);

beforeEach(() => {
    desktop.current = true;
    localStorage.clear();
    sessionStorage.clear();

    for (const [key, value] of Object.entries(SAVED)) localStorage.setItem(key, value);

    vi.mocked(setStartMaximized).mockReset().mockResolvedValue(undefined);
});

describe('clearAppData', () => {
    it('resets Start maximized while nothing is cleared yet, then clears everything with nothing in between', async () => {
        let savedWhileResetting: string[] = [];

        vi.mocked(setStartMaximized).mockImplementation(async () => {
            savedWhileResetting = saved();
        });

        await clearAppData();

        expect(setStartMaximized).toHaveBeenCalledWith(false);
        expect(savedWhileResetting).toEqual(Object.keys(SAVED));
        expect(saved()).toEqual([]);
        expect(sessionStorage.getItem(REOPEN_SETTINGS_FLAG)).toBe('1');
    });

    it('still clears everything when Start maximized can\'t be reset', async () => {
        vi.mocked(setStartMaximized).mockRejectedValue(new Error('no window.json'));

        await clearAppData();

        expect(saved()).toEqual([]);
    });

    it('resets no window setting in the browser, which has none', async () => {
        desktop.current = false;

        await clearAppData();

        expect(setStartMaximized).not.toHaveBeenCalled();
        expect(saved()).toEqual([]);
    });
});
