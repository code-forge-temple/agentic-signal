/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {isTauri} from "../../../../utils";
import {clearPersistedGlobalData} from "../../../../stores/globalConfig";
import {VAULT_STORAGE_KEY} from "../../../../services/vault/vault";
import {UPDATE_NOTIFIED_KEY} from "../../../App/components/VersionTag";
import {clearSettings} from "../../../../context/settingsStorage";
import {setStartMaximized} from "../../../../services/windowSettings";


/**
 * Set just before Clear App Data reloads the page, so the Settings dialog comes back open: sessionStorage survives a
 * reload of the same tab, and ActionsDock consumes the flag as it mounts.
 */
export const REOPEN_SETTINGS_FLAG = "agentic-signal.reopenSettings";

/**
 * Removes every saved setting and the vault, then reloads, so every in-memory copy (settings, global store, API keys)
 * starts from empty. The desktop app keeps Start maximized outside the page, so it is reset first: the storage is then
 * cleared and the page reloaded with nothing in between that could save a value back.
 */
export async function clearAppData (): Promise<void> {
    // Failing to reset it mustn't stop the rest.
    if (isTauri()) await setStartMaximized(false).catch(() => {});

    clearPersistedGlobalData();
    clearSettings();
    localStorage.removeItem(UPDATE_NOTIFIED_KEY);
    // The vault is an entry of its own, apart from the global store's keys.
    localStorage.removeItem(VAULT_STORAGE_KEY);
    sessionStorage.setItem(REOPEN_SETTINGS_FLAG, "1");
    window.location.reload();
}
