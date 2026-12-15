/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// Desktop app only. The window reads Start maximized before the page loads, so the Rust side keeps it
// (src-tauri/src/utils/window_settings.rs), not localStorage.

export async function getStartMaximized (): Promise<boolean> {
    const {invoke} = await import('@tauri-apps/api/core');

    return invoke<boolean>('get_start_maximized');
}

export async function setStartMaximized (value: boolean): Promise<void> {
    const {invoke} = await import('@tauri-apps/api/core');

    await invoke('set_start_maximized', {value});
}
