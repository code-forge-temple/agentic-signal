/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {RefObject, useCallback, useEffect, useRef, useState} from "react";
import {errorMessage} from "@shared/utils";
import {StructureData} from "./structureData";
import {loadedStructure, loadStructure, StructureFile, StructureLoad} from "./structureFiles";
import {createStructureView, load3Dmol, StructureView, SuspendedView} from "./structureView";


export type StructureLoading = StructureLoad | {state: "loading"};

/**
 * A structure's download: loading until its file comes, at once for one in memory. A `known` file, one a card already
 * holds, isn't downloaded again: the memory may have let it go.
 */
export function useStructureLoad (data: StructureData, known?: StructureFile): StructureLoading {
    const {source, id} = data;
    const [load, setLoad] = useState<StructureLoading>(() => (known ? {state: "loaded", file: known} : loadedStructure(data) ?? {state: "loading"}));

    useEffect(() => {
        if (known) return;

        let mounted = true;

        void loadStructure({source, id}).then((result) => {
            if (mounted) setLoad(result);
        });

        return () => {
            mounted = false;
        };
    }, [source, id, known]);

    return load;
}

// How each structure's card last left its view, for the card drawn again when the chat comes back from minimised.
const MAX_REMEMBERED = 32;
const remembered = new Map<string, SuspendedView>();

function remember (key: string, left: SuspendedView) {
    remembered.delete(key);
    remembered.set(key, left);

    const [oldest] = remembered.keys();

    if (remembered.size > MAX_REMEMBERED) remembered.delete(oldest);
}

type ViewSettings = {
    file: StructureFile;
    source: StructureData["source"];
    live: boolean;
    /** Where the view's state is remembered, if anywhere: a card's structure. */
    memoryKey?: string;
    /** The angle and zoom to start from, when nothing is remembered. */
    startView?: number[];
};

export type StructureViewState = {
    view: StructureView | undefined;
    /** Its last frame, from when it was last freed. */
    still: string | undefined;
    error: string | undefined;
    /** Its angle and zoom now, or as it was left. */
    currentView: () => number[] | undefined;
};

/**
 * The 3D view in `container`: drawn while `live`, and freed when not, leaving a still image of its last frame and
 * its angle, which it comes back to when live again.
 */
export function useStructureView (container: RefObject<HTMLElement | null>, settings: ViewSettings): StructureViewState {
    const {file, source, live, memoryKey, startView} = settings;
    const known = memoryKey === undefined ? undefined : remembered.get(memoryKey);
    const [still, setStill] = useState(known?.still);
    const left = useRef(known?.view ?? startView);
    const [view, setView] = useState<StructureView>();
    const [error, setError] = useState<string>();

    useEffect(() => {
        const element = container.current;

        if (!live || !element) return;

        let freed = false;
        let shown: StructureView | undefined;

        load3Dmol().then((lib) => {
            if (freed) return;

            shown = createStructureView(lib, element, {file, source, view: left.current});
            setView(shown);
            setError(undefined);
        }).catch((reason: unknown) => {
            if (!freed) setError(errorMessage(reason));
        });

        return () => {
            freed = true;

            if (!shown) return;

            const suspended = shown.suspend();

            left.current = suspended.view;

            if (memoryKey !== undefined) remember(memoryKey, suspended);

            setStill(suspended.still);
            setView(undefined);
        };
    }, [container, live, file, source, memoryKey]);

    const currentView = useCallback(() => view?.view() ?? left.current, [view]);

    return {view, still, error, currentView};
}
