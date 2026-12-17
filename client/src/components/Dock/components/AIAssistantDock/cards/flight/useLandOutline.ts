/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useEffect, useState} from "react";


/** The world's land as rings of [lng, lat, lng, lat, …]: Natural Earth's 1:50m land, made by scripts/build-land-outline.ts. */
export type LandOutline = {rings: number[][]};

let loaded: LandOutline | undefined;
let loading: Promise<LandOutline> | undefined;

/**
 * The land outline once it has loaded. It's a few hundred KB, and only a flight card draws it, so it loads the first
 * time one asks; until then the map shows the sea and the route alone.
 */
export function useLandOutline (): LandOutline | undefined {
    const [outline, setOutline] = useState(loaded);

    useEffect(() => {
        if (outline) return;

        let mounted = true;

        loading ??= import("./land.json").then(module => (loaded = module.default));
        loading.then(
            (land) => {
                if (mounted) setOutline(land);
            },
            // A chunk that failed to load is tried again by the next card that asks.
            () => {
                loading = undefined;
            },
        );

        return () => {
            mounted = false;
        };
    }, [outline]);

    return outline;
}
