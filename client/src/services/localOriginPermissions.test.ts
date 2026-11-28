/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

// @vitest-environment jsdom

import {beforeEach, describe, expect, it} from "vitest";
import {act, renderHook} from "@testing-library/react";
import {savedAllowedLocalOrigins, setLocalOriginAllowed, useLocalOriginAllowed} from "./localOriginPermissions";
import {useGlobalConfig} from "../stores/globalConfig";


const STORAGE_KEY = "agentic-signal.globalData.apiRequestAllowedLocalOrigins";

beforeEach(() => {
    localStorage.clear();
    useGlobalConfig.setState({globalData: {}});
});

describe("localOriginPermissions", () => {
    it("allows none while nothing is saved", () => {
        expect(savedAllowedLocalOrigins()).toEqual([]);
    });

    it("saves each allowed origin once, and forgets one turned off", () => {
        setLocalOriginAllowed("http://localhost:11434", true);
        setLocalOriginAllowed("http://192.168.1.10:8000", true);
        setLocalOriginAllowed("http://localhost:11434", true);

        expect(savedAllowedLocalOrigins()).toEqual(["http://192.168.1.10:8000", "http://localhost:11434"]);

        setLocalOriginAllowed("http://192.168.1.10:8000", false);

        expect(savedAllowedLocalOrigins()).toEqual(["http://localhost:11434"]);
    });

    it("removes the saved entry once none is allowed", () => {
        setLocalOriginAllowed("http://localhost:11434", true);
        setLocalOriginAllowed("http://localhost:11434", false);

        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it("reads what another tab saved", () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(["http://nas.lan"]));

        setLocalOriginAllowed("http://localhost:3000", true);

        expect(savedAllowedLocalOrigins()).toEqual(["http://nas.lan", "http://localhost:3000"]);
    });

    it("takes a damaged entry as none allowed", () => {
        localStorage.setItem(STORAGE_KEY, "{not json");

        expect(savedAllowedLocalOrigins()).toEqual([]);
    });

    it("re-renders a switch when its origin is turned on or off", () => {
        const {result} = renderHook(() => useLocalOriginAllowed("http://localhost:11434"));

        expect(result.current).toBe(false);

        act(() => setLocalOriginAllowed("http://localhost:11434", true));

        expect(result.current).toBe(true);

        act(() => setLocalOriginAllowed("http://localhost:11434", false));

        expect(result.current).toBe(false);
    });

    it("follows another tab's change, so the switch shows what requests will get", () => {
        const {result} = renderHook(() => useLocalOriginAllowed("http://localhost:11434"));

        localStorage.setItem(STORAGE_KEY, JSON.stringify(["http://localhost:11434"]));
        act(() => {
            window.dispatchEvent(new StorageEvent("storage", {key: STORAGE_KEY, newValue: JSON.stringify(["http://localhost:11434"])}));
        });

        expect(result.current).toBe(true);
        expect(savedAllowedLocalOrigins()).toEqual(["http://localhost:11434"]);

        act(() => {
            window.dispatchEvent(new StorageEvent("storage", {key: STORAGE_KEY, newValue: null}));
        });

        expect(result.current).toBe(false);
    });

    it("never takes an undefined origin as allowed", () => {
        const {result} = renderHook(() => useLocalOriginAllowed(undefined));

        expect(result.current).toBe(false);
    });
});
