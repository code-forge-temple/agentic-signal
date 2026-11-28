/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {followPersistedValue, getPersistedValue, useGlobalConfig} from "../stores/globalConfig";


/**
 * The origins (scheme, host and port) the user lets API Request nodes call although they're local (this computer or
 * its network), as a JSON array. Kept in this app only, never in a workflow: a workflow someone shares can't bring
 * a permission along. Nothing saved means none allowed.
 */
const ALLOWED_LOCAL_ORIGINS_KEY = "apiRequestAllowedLocalOrigins";

// Requests read the permissions from storage: the switches follow other tabs' changes too, so they show what applies.
followPersistedValue(ALLOWED_LOCAL_ORIGINS_KEY);

function parseOrigins (text: string | undefined): string[] {
    try {
        const origins: unknown = JSON.parse(text || "[]");

        return Array.isArray(origins) ? origins.filter((origin): origin is string => typeof origin === "string") : [];
    } catch {
        return [];
    }
}

/** The local origins allowed now, read from storage so another tab's change counts. */
export const savedAllowedLocalOrigins = (): string[] => parseOrigins(getPersistedValue(ALLOWED_LOCAL_ORIGINS_KEY));

/** Allows or stops calls to `origin` when it's local, for every API Request node, and remembers that in this app. */
export function setLocalOriginAllowed (origin: string, allowed: boolean): void {
    const others = savedAllowedLocalOrigins().filter(saved => saved !== origin);
    const next = allowed ? [...others, origin] : others;

    useGlobalConfig.getState().setGlobalData(ALLOWED_LOCAL_ORIGINS_KEY, next.length ? JSON.stringify(next) : "", true);
}

/** Whether calls to `origin` are allowed when it's local; the component re-renders when that changes. */
export const useLocalOriginAllowed = (origin: string | undefined): boolean =>
    useGlobalConfig(state => origin !== undefined && parseOrigins(state.globalData[ALLOWED_LOCAL_ORIGINS_KEY]).includes(origin));
